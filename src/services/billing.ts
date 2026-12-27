import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type { Plan } from "@/types/dashboard";
import { getAccess, getMemberSession, type MemberSession } from "./auth";

const errors = {
  anonymous: [401, "다시 로그인해 주세요."],
  consent: [403, "필수 항목에 동의해 주세요."],
  closed: [503, "지금은 새 구독을 시작할 수 없어요."],
  unconfigured: [503, "결제 연결이 준비되지 않아 유료 결제를 할 수 없어요."],
  unavailable: [503, "구독 상태를 확인하지 못했어요. 잠시 뒤 다시 시도해 주세요."],
  existing_subscription: [409, "기존 구독을 관리해 주세요."],
  invalid_signature: [403, "웹훅 서명을 확인하지 못했어요."],
  invalid_payload: [400, "웹훅 본문 형식이 올바르지 않아요."],
} as const;

export class BillingError extends Error {
  readonly status: number;

  constructor(readonly reason: keyof typeof errors) {
    const [status, message] = errors[reason];
    super(message);
    this.status = status;
  }
}

export type PolarWebhookEvent = { id: string; type: string };

const webhookPayload = z.object({ type: z.string().regex(/\S/), data: z.object({}) });

function webhookKeys(secret: string): Buffer[] {
  const legacyKey = Buffer.from(secret, "utf8");
  const encoded = secret.replace(/^whsec_/, "");
  const decoded = Buffer.from(encoded, "base64");
  // Buffer는 잘못된 문자도 무시하므로 패딩 유무를 허용하되 원래 인코딩과 대조한다.
  const canonical = decoded.toString("base64");
  if (decoded.length && (encoded === canonical || encoded === canonical.replace(/=+$/, ""))) {
    return [decoded, legacyKey];
  }
  return [legacyKey];
}

/** 서명과 형식을 확인한 웹훅의 id와 type만 돌려준다. 실패하면 BillingError를 던진다. */
export function verifyPolarWebhook(body: string, headers: Headers, now = Date.now()): PolarWebhookEvent {
  const secret = process.env.POLAR_WEBHOOK_SECRET?.trim();
  if (!secret) throw new BillingError("unconfigured");

  const id = headers.get("webhook-id");
  const timestamp = headers.get("webhook-timestamp");
  const signature = headers.get("webhook-signature");
  if (!id || !timestamp || !signature || !/^-?\d+$/.test(timestamp) ||
      Math.abs(now - Number(timestamp) * 1000) > 300_000) {
    throw new BillingError("invalid_signature");
  }

  const message = `${id}.${timestamp}.${body}`;
  const signatures = signature.split(/\s+/)
    .filter(entry => entry.startsWith("v1,"))
    .map(entry => Buffer.from(entry.slice(3)));
  const verified = webhookKeys(secret).some(key => {
    const expected = Buffer.from(createHmac("sha256", key).update(message).digest("base64"));
    return signatures.some(candidate => candidate.length === expected.length && timingSafeEqual(candidate, expected));
  });
  if (!verified) throw new BillingError("invalid_signature");

  try {
    const { type } = webhookPayload.parse(JSON.parse(body));
    return { id, type };
  } catch {
    throw new BillingError("invalid_payload");
  }
}

function configuration() {
  const token = process.env.POLAR_ACCESS_TOKEN?.trim();
  const product = process.env.POLAR_PRO_PRODUCT_ID?.trim();
  const server = process.env.POLAR_SERVER ?? "sandbox";
  if (!token || !product) throw new BillingError("unconfigured");
  if (server === "sandbox") {
    return { token, product, api: "https://sandbox-api.polar.sh/v1", site: "https://sandbox.polar.sh", sandbox: true };
  }
  if (server === "production" && process.env.VERCEL_ENV === "production") {
    return { token, product, api: "https://api.polar.sh/v1", site: "https://polar.sh", sandbox: false };
  }
  throw new BillingError("unconfigured");
}
type Config = ReturnType<typeof configuration>;

async function request(config: Config, path: string, init: RequestInit = {}): Promise<unknown> {
  try {
    const response = await fetch(config.api + path, {
      ...init,
      headers: { Authorization: "Bearer " + config.token, ...(init.body && { "Content-Type": "application/json" }) },
      cache: "no-store", redirect: "error", signal: init.signal ?? AbortSignal.timeout(5000),
    });
    if (response.ok) return await response.json();
  } catch {
    // 결제사 응답과 세션 주소에는 개인 정보나 인증 토큰이 들어갈 수 있다.
  }
  throw new BillingError("unavailable");
}

const timestamp = z.iso.datetime({ offset: true });
const subscriptionSchema = z.object({
  id: z.uuid(), customer: z.object({ external_id: z.string() }), product_id: z.string(),
  status: z.enum(["active", "trialing", "past_due", "paused", "trial_ended", "incomplete", "incomplete_expired", "canceled", "unpaid"]),
  ended_at: timestamp.nullable(), ends_at: timestamp.nullable(), current_period_end: timestamp,
  cancel_at_period_end: z.boolean().optional(),
});
type Subscription = z.infer<typeof subscriptionSchema>;
const subscriptionsPage = z.object({
  items: z.array(subscriptionSchema), pagination: z.object({ max_page: z.int().nonnegative() }),
});

// Polar 구독 목록은 페이지 단위다. 해지로 목록이 바뀌기 전에 대상 전체를 읽는다.
async function subscriptions(config: Config, userId: string) {
  const signal = AbortSignal.timeout(5000);
  const query = new URLSearchParams({ external_customer_id: userId, product_id: config.product, limit: "100" });
  const result: Subscription[] = [];
  for (let page = 1; ; page++) {
    query.set("page", String(page));
    const parsed = subscriptionsPage.safeParse(await request(config, "/subscriptions/?" + query, { signal }));
    if (!parsed.success) throw new BillingError("unavailable");
    for (const sub of parsed.data.items) {
      if (sub.customer.external_id !== userId) throw new BillingError("unavailable");
      if (sub.product_id === config.product) result.push(sub);
    }
    if (page >= parsed.data.pagination.max_page) return result;
  }
}

function hasOpenSubscription(sub: Subscription) {
  return !sub.ended_at && !["canceled", "unpaid", "incomplete_expired"].includes(sub.status);
}

function planDetails(items: Subscription[]): { plan: Plan; endsAt: string | null } {
  const now = Date.now();
  const active = items.filter(sub =>
    sub.status === "active" && !sub.ended_at && Date.parse(sub.current_period_end) > now &&
    (!sub.ends_at || Date.parse(sub.ends_at) > now),
  );
  // 여러 구독이 겹치면 한 구독의 해지일을 회원 전체의 종료일로 표시하지 않는다.
  const scheduled = active.length === 1 && active[0].cancel_at_period_end ? active[0] : null;
  return {
    plan: active.length ? "pro" : "free",
    endsAt: scheduled ? scheduled.ends_at ?? scheduled.current_period_end : null,
  };
}

export type BillingView =
  | { status: "verified"; plan: Plan; endsAt: string | null; canCheckout: boolean; canManage: boolean; sandbox: boolean }
  | { status: "unconfigured" | "unavailable"; plan: "free" };

export async function getBillingForRead(): Promise<BillingView | null> {
  const member = await getMemberSession();
  return member ? readMemberBilling(member) : null;
}

export async function readMemberBilling(member: MemberSession): Promise<BillingView> {
  try {
    const config = configuration();
    const items = await subscriptions(config, member.userId);
    return {
      status: "verified", ...planDetails(items), sandbox: config.sandbox,
      canCheckout: !items.some(hasOpenSubscription), canManage: items.length > 0,
    };
  } catch (error) {
    if (error instanceof BillingError && (error.reason === "unavailable" || error.reason === "unconfigured")) {
      return { status: error.reason, plan: "free" };
    }
    throw error;
  }
}

async function subscriptionForWrite() {
  const access = await getAccess();
  if (access.status !== "ready") throw new BillingError(access.status);
  const config = configuration();
  const items = await subscriptions(config, access.userId);
  return { config, items, userId: access.userId };
}

async function allowsTestPlan(origin?: string): Promise<boolean> {
  if (process.env.POLAR_ACCESS_TOKEN?.trim() || process.env.POLAR_PRO_PRODUCT_ID?.trim() ||
      (process.env.POLAR_SERVER ?? "sandbox") !== "sandbox") return false;
  const environment = process.env.VERCEL_ENV;
  if (environment === "preview") {
    const hosts = [process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL];
    if (!origin || !hosts.some(host => host && origin === "https://" + host)) return false;
    // 별칭별로 보호 예외가 있을 수 있다. 쿠키 없이 같은 주소를 조회해 배포 보호를 확인한다.
    try {
      const result = await fetch(origin + "/api/analyses", {
        method: "HEAD", credentials: "omit", redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(5000),
      });
      if (result.headers.get("server")?.toLowerCase() !== "vercel") return false;
      if (result.status === 401) return true;
      const login = URL.parse(result.headers.get("location") ?? "");
      return result.status === 302 && login?.origin === "https://vercel.com" && login.pathname === "/sso-api";
    } catch {
      return false;
    }
  }
  if ((environment && environment !== "development") || process.env.NODE_ENV === "production") return false;
  const db = URL.parse(process.env.SUPABASE_URL ?? "");
  return !!db && ["https:", "http:"].includes(db.protocol) && ["localhost", "127.0.0.1", "[::1]"].includes(db.hostname);
}

export async function requirePlanForWrite(origin?: string): Promise<Plan> {
  const access = await getAccess();
  if (access.status !== "ready") throw new BillingError(access.status);
  if (await allowsTestPlan(origin)) return "free";
  const config = configuration();
  return planDetails(await subscriptions(config, access.userId)).plan;
}

async function hostedSession(config: Config, path: string, body: object, field: "url" | "customer_portal_url") {
  const data = await request(config, path, { method: "POST", body: JSON.stringify(body) });
  const parsed = z.object({ [field]: z.url() }).safeParse(data);
  if (!parsed.success) throw new BillingError("unavailable");
  const url = new URL(parsed.data[field]);
  if (url.protocol !== "https:" || url.origin !== config.site || url.username || url.password) {
    throw new BillingError("unavailable");
  }
  return url.href;
}

export async function createCheckoutSession(origin: string) {
  const { config, items, userId } = await subscriptionForWrite();
  if (items.some(hasOpenSubscription)) throw new BillingError("existing_subscription");
  return hostedSession(config, "/checkouts/", {
    products: [config.product], external_customer_id: userId,
    success_url: origin + "/settings?billing=returned", return_url: origin + "/settings",
  }, "url");
}

export async function createPortalSession(origin: string) {
  const member = await getMemberSession();
  if (!member) throw new BillingError("anonymous");
  return hostedSession(configuration(), "/customer-sessions/", {
    external_customer_id: member.userId, return_url: origin + "/settings",
  }, "customer_portal_url");
}

/** 탈퇴 처리에서 계정 삭제 전에 await 한다. 일부만 해지된 경우 재시도 때 현재 목록을 다시 읽는다. */
export async function cancelSubscriptionsBeforeDeletion(session?: MemberSession): Promise<void> {
  const member = session ?? await getMemberSession();
  if (!member) throw new BillingError("anonymous");
  const config = configuration();
  const items = await subscriptions(config, member.userId);
  for (const sub of items.filter(hasOpenSubscription)) {
    const response = await request(config, "/subscriptions/" + sub.id, { method: "DELETE" });
    const revoked = subscriptionSchema.safeParse(response);
    if (!revoked.success || revoked.data.id !== sub.id || revoked.data.customer.external_id !== member.userId ||
        revoked.data.product_id !== config.product || hasOpenSubscription(revoked.data)) {
      throw new BillingError("unavailable");
    }
  }
}

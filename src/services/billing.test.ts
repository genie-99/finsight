import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  cancelSubscriptionsBeforeDeletion, createCheckoutSession, createPortalSession,
  getBillingForRead, requirePlanForWrite,
} from "./billing";

const auth = vi.hoisted(() => ({ getAccess: vi.fn(), getMemberSession: vi.fn() }));
vi.mock("./auth", () => auth);

const http = vi.fn<typeof fetch>();
const userId = "00000000-0000-4000-8000-000000000001";
const product = "00000000-0000-4000-8000-000000000002";
const app = "https://finsight.example";
const api = "https://sandbox-api.polar.sh/v1";
const checkout = "https://sandbox.polar.sh/checkout/fixture";
const portal = "https://sandbox.polar.sh/fixture/portal?customer_session_token=fixture";
const subscription = {
  id: "00000000-0000-4000-8000-000000000003", customer: { external_id: userId },
  product_id: product, status: "active", current_period_end: "2099-01-01T00:00:00Z",
  ended_at: null, ends_at: null, cancel_at_period_end: false,
};
function page(items: unknown[], maxPage = 1) {
  return Response.json({ items, pagination: { max_page: maxPage, total_count: items.length } });
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("fetch", http);
  vi.stubEnv("POLAR_ACCESS_TOKEN", "fixture-token");
  vi.stubEnv("POLAR_PRO_PRODUCT_ID", product);
  vi.stubEnv("POLAR_SERVER", "sandbox");
  vi.stubEnv("VERCEL_ENV", "preview");
  auth.getAccess.mockResolvedValue({ status: "ready", userId });
  auth.getMemberSession.mockResolvedValue({ userId });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

it.each([
  ["활성", {}, "pro"],
  ["기간 말 해지 예약", { cancel_at_period_end: true, ends_at: "2099-01-01T00:00:00Z" }, "pro"],
  ["다른 상품", { product_id: "other" }, "free"],
  ["해지 완료", { status: "canceled" }, "free"],
  ["미납", { status: "past_due" }, "free"],
  ["만료", { current_period_end: "2000-01-01T00:00:00Z" }, "free"],
  ["즉시 종료", { ended_at: "2000-01-01T00:00:00Z" }, "free"],
] as const)("%s 구독의 읽기와 쓰기 요금제를 매번 확인한다", async (_, fields, plan) => {
  http.mockImplementation(async () => page([{ ...subscription, ...fields }]));
  await expect(getBillingForRead()).resolves.toMatchObject({ plan, status: "verified" });
  await expect(requirePlanForWrite()).resolves.toBe(plan);
  expect(http).toHaveBeenCalledTimes(2);
  const [url, options] = http.mock.calls[0];
  expect(new URL(String(url)).origin).toBe("https://sandbox-api.polar.sh");
  expect(new URL(String(url)).pathname).toBe("/v1/subscriptions/");
  expect(new URL(String(url)).searchParams.get("external_customer_id")).toBe(userId);
  expect(new URL(String(url)).searchParams.get("product_id")).toBe(product);
  expect(options?.cache).toBe("no-store");
  expect(new Headers(options?.headers).get("authorization")).toBe("Bearer fixture-token");
});

it("기간 말 해지 회원은 종료 시각까지 프로이며 결제를 다시 시작할 수 없다", async () => {
  const scheduled = { ...subscription, cancel_at_period_end: true, ends_at: subscription.current_period_end };
  http.mockImplementation(async () => page([scheduled]));
  expect(await getBillingForRead()).toMatchObject({
    plan: "pro", canCheckout: false, canManage: true, endsAt: "2099-01-01T00:00:00Z",
  });
  await expect(createCheckoutSession(app)).rejects.toMatchObject({ reason: "existing_subscription" });
});

it("갱신 중인 구독이 있으면 다른 구독의 종료일을 회원의 종료일로 표시하지 않는다", async () => {
  const scheduled = { ...subscription, id: "00000000-0000-4000-8000-000000000004",
    cancel_at_period_end: true, ends_at: subscription.current_period_end };
  http.mockImplementation(async () => page([scheduled, subscription]));
  expect(await getBillingForRead()).toMatchObject({ plan: "pro", endsAt: null });
});

it("여러 페이지를 확인하고 조회 전체에 5초 제한을 둔다", async () => {
  const timeout = vi.spyOn(AbortSignal, "timeout");
  http.mockResolvedValueOnce(page([{ ...subscription, status: "canceled" }], 2))
    .mockResolvedValueOnce(page([subscription], 2));
  await expect(requirePlanForWrite()).resolves.toBe("pro");
  expect(new URL(String(http.mock.calls[1][0])).searchParams.get("page")).toBe("2");
  expect(timeout).toHaveBeenCalledWith(5000);
  expect(http.mock.calls[0][1]?.signal).toBe(http.mock.calls[1][1]?.signal);
});

it.each([
  ["통신 실패", () => Promise.reject(new TypeError("network"))],
  ["시간 초과", () => Promise.reject(new DOMException("timeout", "TimeoutError"))],
  ["인증 실패", async () => new Response(null, { status: 401 })],
  ["서버 오류", async () => new Response(null, { status: 500 })],
  ["잘못된 응답", async () => Response.json({})],
  ["다른 회원 응답", async () => page([{ ...subscription, customer: { external_id: "other" } }])],
] as const)("%s 때 무료로만 읽고 쓰기, 결제와 탈퇴 전 처리를 막는다", async (_, reply) => {
  http.mockImplementation(reply);
  await expect(getBillingForRead()).resolves.toMatchObject({ plan: "free", status: "unavailable" });
  for (const write of [requirePlanForWrite, () => createCheckoutSession(app), cancelSubscriptionsBeforeDeletion]) {
    await expect(write()).rejects.toMatchObject({ status: 503 });
  }
  expect(http.mock.calls.every(([, init]) => (init?.method ?? "GET") === "GET")).toBe(true);
});

it.each([
  ["POLAR_ACCESS_TOKEN", ""], ["POLAR_PRO_PRODUCT_ID", " "], ["POLAR_SERVER", "unknown"],
  ["POLAR_SERVER", "production"],
])("%s 설정이 없거나 미리보기에 운영 서버를 지정하면 실제 결제 없이 안내한다", async (key, value) => {
  vi.stubEnv(key, value);
  await expect(getBillingForRead()).resolves.toMatchObject({ plan: "free", status: "unconfigured" });
  for (const write of [requirePlanForWrite, () => createCheckoutSession(app), () => createPortalSession(app), cancelSubscriptionsBeforeDeletion]) {
    await expect(write()).rejects.toMatchObject({ reason: "unconfigured" });
  }
  expect(http).not.toHaveBeenCalled();
});

it.each([["closed", 503], ["anonymous", 401], ["consent", 403], ["unconfigured", 503]])(
  "%s 상태인 회원의 결제와 분석용 요금 확인은 외부 호출 전에 중단한다", async (status, code) => {
    auth.getAccess.mockResolvedValue({ status });
    for (const write of [() => createCheckoutSession(app), requirePlanForWrite]) {
      await expect(write()).rejects.toMatchObject({ status: code });
    }
    expect(http).not.toHaveBeenCalled();
  },
);

it("무료 회원의 결제 세션에 서버 상품과 회원 ID, 같은 사이트 복귀 주소만 보낸다", async () => {
  http.mockResolvedValueOnce(page([], 0)).mockResolvedValueOnce(Response.json({ url: checkout }, { status: 201 }));
  await expect(createCheckoutSession(app)).resolves.toBe(checkout);
  const [url, init] = http.mock.calls[1];
  expect(String(url)).toBe(api + "/checkouts/");
  expect(init?.method).toBe("POST");
  expect(JSON.parse(String(init?.body))).toEqual({
    external_customer_id: userId, products: [product],
    success_url: app + "/settings?billing=returned", return_url: app + "/settings",
  });
});

it.each(["active", "past_due", "trialing"])("기존 %s 구독이면 중복 결제를 시작하지 않는다", async status => {
  http.mockResolvedValueOnce(page([{ ...subscription, status }]));
  await expect(createCheckoutSession(app)).rejects.toMatchObject({ reason: "existing_subscription" });
  expect(http).toHaveBeenCalledTimes(1);
});

it("공개 중단 중에도 운영 회원은 본인 구독 관리 포털을 연다", async () => {
  auth.getAccess.mockResolvedValue({ status: "closed" });
  vi.stubEnv("POLAR_SERVER", "production");
  vi.stubEnv("VERCEL_ENV", "production");
  const url = "https://polar.sh/fixture/portal?customer_session_token=fixture";
  http.mockResolvedValueOnce(Response.json({ customer_portal_url: url }, { status: 201 }));
  await expect(createPortalSession(app)).resolves.toBe(url);
  const [endpoint, init] = http.mock.calls[0];
  expect(String(endpoint)).toBe("https://api.polar.sh/v1/customer-sessions/");
  expect(init?.method).toBe("POST");
  expect(JSON.parse(String(init?.body))).toEqual({ external_customer_id: userId, return_url: app + "/settings" });
});

it("인증 전에는 구독을 읽거나 포털을 열거나 해지하지 않는다", async () => {
  auth.getMemberSession.mockResolvedValue(null);
  await expect(getBillingForRead()).resolves.toBeNull();
  for (const operation of [() => createPortalSession(app), cancelSubscriptionsBeforeDeletion]) {
    await expect(operation()).rejects.toMatchObject({ status: 401 });
  }
  expect(http).not.toHaveBeenCalled();
});

it.each(["https://polar.sh/checkout/fixture", "https://unrelated.example/link", "blob:https://sandbox.polar.sh/fixture"])(
  "샌드박스 세션이 다른 주소를 주면 이동시키지 않는다 (%s)", async url => {
    http.mockResolvedValueOnce(page([])).mockResolvedValueOnce(Response.json({ url }))
      .mockResolvedValueOnce(Response.json({ customer_portal_url: url }));
    await expect(createCheckoutSession(app)).rejects.toMatchObject({ status: 503 });
    await expect(createPortalSession(app)).rejects.toMatchObject({ status: 503 });
  },
);

it("조회 장애 중에도 본인 포털 세션은 직접 열 수 있다", async () => {
  http.mockResolvedValueOnce(Response.json({ customer_portal_url: portal }));
  await expect(createPortalSession(app)).resolves.toBe(portal);
  expect(http).toHaveBeenCalledTimes(1);
});

it("탈퇴 전에는 모든 페이지의 본인 상품을 즉시 해지하고 실패하면 재시도 때 남은 건부터 처리한다", async () => {
  auth.getAccess.mockResolvedValue({ status: "consent" });
  const second = { ...subscription, id: "00000000-0000-4000-8000-000000000004", status: "past_due" };
  const canceled = { ...subscription, status: "canceled", ended_at: "2026-01-01T00:00:00Z" };
  http.mockResolvedValueOnce(page([{ ...subscription, cancel_at_period_end: true }], 2))
    .mockResolvedValueOnce(page([second, { ...subscription, product_id: "other" }], 2))
    .mockResolvedValueOnce(Response.json(canceled))
    .mockResolvedValueOnce(new Response(null, { status: 502 }));
  await expect(cancelSubscriptionsBeforeDeletion()).rejects.toMatchObject({ status: 503 });
  http.mockResolvedValueOnce(page([canceled, second]))
    .mockResolvedValueOnce(Response.json({ ...canceled, id: second.id }));
  await expect(cancelSubscriptionsBeforeDeletion()).resolves.toBeUndefined();
  const mutations = http.mock.calls.filter(([, init]) => init?.method === "DELETE");
  expect(mutations.map(([url]) => String(url))).toEqual([subscription, second, second].map(s => api + "/subscriptions/" + s.id));
});

it("해지 응답이 여전히 활성 상태면 탈퇴를 진행할 수 없다", async () => {
  http.mockResolvedValueOnce(page([subscription])).mockResolvedValueOnce(Response.json(subscription));
  await expect(cancelSubscriptionsBeforeDeletion()).rejects.toMatchObject({ status: 503 });
});

it("구독이 없는 회원의 탈퇴 전 확인은 외부 쓰기 없이 끝난다", async () => {
  http.mockResolvedValueOnce(page([], 0));
  await expect(cancelSubscriptionsBeforeDeletion()).resolves.toBeUndefined();
  expect(http).toHaveBeenCalledTimes(1);
});

it.each([
  ["http://127.0.0.1:54321", "free"],
  ["http://localhost:54321", "free"],
  ["http://[::1]:54321", "free"],
  ["https://localhost.example", null],
  ["https://development.example", null],
] as const)("결제 설정이 모두 비어 있을 때 로컬 Supabase만 무료 분석을 허용한다 (%s)", async (url, plan) => {
  vi.stubEnv("VERCEL_ENV", undefined);
  vi.stubEnv("SUPABASE_URL", url);
  vi.stubEnv("POLAR_ACCESS_TOKEN", "");
  vi.stubEnv("POLAR_PRO_PRODUCT_ID", "");
  if (plan) await expect(requirePlanForWrite()).resolves.toBe(plan);
  else await expect(requirePlanForWrite()).rejects.toMatchObject({ status: 503 });
  await expect(createCheckoutSession(app)).rejects.toMatchObject({ reason: "unconfigured" });
  await expect(createPortalSession(app)).rejects.toMatchObject({ reason: "unconfigured" });
  expect(http).not.toHaveBeenCalled();
});

it.each([
  ["production", "sandbox", "", "", 401, 503],
  ["preview", "sandbox", "", "", 401, 200],
  ["preview", "sandbox", "", "", 405, 503],
  ["preview", "production", "", "", 401, 503],
  ["preview", "sandbox", "fixture", "", 401, 503],
  ["preview", "sandbox", "", "fixture", 401, 503],
] as const)("미리보기 보호와 결제 설정을 확인한다 (%s, %s, %s, %s, %i)", async (env, server, token, productId, probe, status) => {
  vi.stubEnv("VERCEL_ENV", env);
  vi.stubEnv("VERCEL_URL", "fixture-preview.vercel.app");
  vi.stubEnv("POLAR_SERVER", server);
  vi.stubEnv("POLAR_ACCESS_TOKEN", token);
  vi.stubEnv("POLAR_PRO_PRODUCT_ID", productId);
  vi.stubEnv("SUPABASE_URL", "http://localhost:54321");
  http.mockResolvedValue(new Response(null, { status: probe, headers: { server: "Vercel" } }));
  const origin = "https://fixture-preview.vercel.app";
  const lookup = requirePlanForWrite(origin);
  if (status === 200) {
    await expect(lookup).resolves.toBe("free");
    const [url, init] = http.mock.calls[0];
    expect(String(url)).toBe(origin + "/api/analyses");
    expect(init?.method).toBe("HEAD");
    expect(new Headers(init?.headers).has("cookie")).toBe(false);
    await expect(requirePlanForWrite("https://other.example")).rejects.toMatchObject({ status: 503 });
  } else await expect(lookup).rejects.toMatchObject({ status: 503 });
});

it.each([
  ["https://vercel.com/sso-api?next=example", true],
  ["https://vercel.com/other", false],
  ["https://other.example/sso-api", false],
] as const)("보호된 배포에서 관찰한 Vercel SSO 이동만 무료 테스트 요금제를 허용한다 (%s)", async (location, allowed) => {
  vi.stubEnv("VERCEL_ENV", "preview");
  vi.stubEnv("VERCEL_URL", "fixture-preview.vercel.app");
  vi.stubEnv("POLAR_SERVER", "sandbox");
  vi.stubEnv("POLAR_ACCESS_TOKEN", "");
  vi.stubEnv("POLAR_PRO_PRODUCT_ID", "");
  http.mockResolvedValue(new Response(null, { status: 302, headers: { server: "Vercel", location } }));
  const lookup = requirePlanForWrite("https://fixture-preview.vercel.app");
  if (allowed) await expect(lookup).resolves.toBe("free");
  else await expect(lookup).rejects.toMatchObject({ status: 503 });
});

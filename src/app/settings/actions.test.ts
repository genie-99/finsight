import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { deleteSavedData, openCheckout, openPortal, withdrawAccount } from "./actions";
import { BillingError, createCheckoutSession, createPortalSession } from "@/services/billing";
import { createRequestClient } from "@/services/supabase";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";

vi.mock("next/headers", () => ({ headers: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/services/supabase", async original => ({
  ...await original<typeof import("@/services/supabase")>(), createRequestClient: vi.fn(),
}));
vi.mock("@/services/billing", async original => ({
  ...await original<typeof import("@/services/billing")>(), createCheckoutSession: vi.fn(), createPortalSession: vi.fn(),
}));

const origin = "https://finsight.example";
const goesTo = (path: string) => ({ digest: expect.stringContaining(";" + path + ";") });

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(headers).mockResolvedValue(new Headers({ origin, host: "finsight.example" }));
});

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

it.each([[openCheckout, createCheckoutSession], [openPortal, createPortalSession]] as const)(
  "회원과 상품은 폼에서 받지 않고 검증한 사이트 주소로 세션을 만들고 이동한다", async (action, create) => {
    const hosted = "https://sandbox.polar.sh/fixture";
    vi.mocked(create).mockResolvedValue(hosted);
    await expect(action()).rejects.toMatchObject(goesTo(hosted));
    expect(create).toHaveBeenCalledWith(origin);
  },
);

it("외부 Origin을 결제 복귀 주소로 등록할 수 없다", async () => {
  vi.mocked(headers).mockResolvedValue(new Headers({ origin: "https://elsewhere.example", host: "finsight.example" }));
  await expect(openCheckout()).rejects.toMatchObject(goesTo("/settings?billing=error"));
  expect(createCheckoutSession).not.toHaveBeenCalled();
});

const memberId = "00000000-0000-4000-8000-000000000001";
const product = "fixture-product";
const subscription = {
  id: "00000000-0000-4000-8000-000000000003", customer: { external_id: memberId },
  product_id: product, status: "active", current_period_end: "2099-01-01T00:00:00Z",
  ended_at: null, ends_at: null,
};

function signedIn() {
  vi.stubEnv("SERVICE_OPEN", "false");
  vi.stubEnv("SUPABASE_URL", "https://fixture.supabase.test");
  vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "fixture-public");
  vi.stubEnv("SUPABASE_SECRET_KEY", "fixture-admin");
  vi.stubEnv("POLAR_SERVER", "sandbox");
  vi.stubEnv("POLAR_ACCESS_TOKEN", "fixture-polar");
  vi.stubEnv("POLAR_PRO_PRODUCT_ID", product);
  const rpc = vi.fn().mockResolvedValue({ error: null });
  const signOut = vi.fn().mockResolvedValue({ error: null });
  const getUser = vi.fn().mockResolvedValue({ data: { user: { id: memberId } }, error: null });
  vi.mocked(createRequestClient).mockResolvedValue({ rpc, auth: { getUser, signOut } } as unknown as
    NonNullable<Awaited<ReturnType<typeof createRequestClient>>>);
  const http = vi.fn<typeof fetch>();
  vi.stubGlobal("fetch", http);
  return { rpc, signOut, http };
}

it("공개 중단 중에도 본인 세션의 전체 삭제 RPC만 실행하고 회원 화면을 갱신한다", async () => {
  const { rpc, http } = signedIn();
  vi.stubEnv("SUPABASE_SECRET_KEY", "");
  await expect(deleteSavedData()).rejects.toMatchObject(goesTo("/settings?account=data-deleted"));
  expect(rpc).toHaveBeenCalledExactlyOnceWith("delete_analysis_data");
  expect(http).not.toHaveBeenCalled();
  expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
});

it("DB 삭제 실패 시 삭제 완료로 이동하지 않는다", async () => {
  const { rpc } = signedIn();
  rpc.mockResolvedValue({ error: { code: "fixture-error" } });
  await expect(deleteSavedData()).rejects.toMatchObject(goesTo("/settings?account=data-error"));
});

it("세션이 만료되면 삭제와 탈퇴 모두 로그인으로 이동한다", async () => {
  const { http } = signedIn();
  vi.mocked(createRequestClient).mockResolvedValue(null);
  await expect(deleteSavedData()).rejects.toMatchObject(goesTo("/login"));
  await expect(withdrawAccount()).rejects.toMatchObject(goesTo("/login"));
  expect(http).not.toHaveBeenCalled();
});

function currentSubscriptions() {
  return Response.json({ items: [subscription], pagination: { max_page: 1 } });
}
function revoked() {
  return Response.json({ ...subscription, status: "canceled", ended_at: "2026-01-01T00:00:00Z" });
}

it("공개 중단 중에 Polar 즉시 해지를 확인한 다음 본인만 영구 삭제하고 로그아웃한다", async () => {
  const { http, signOut } = signedIn();
  http.mockResolvedValueOnce(currentSubscriptions()).mockResolvedValueOnce(revoked())
    .mockResolvedValueOnce(Response.json({}));
  await expect(withdrawAccount()).rejects.toMatchObject(goesTo("/"));
  const calls = http.mock.calls.map(([url, init]) => ({
    url: String(url), method: init?.method ?? "GET", headers: new Headers(init?.headers),
  }));
  expect(new URL(calls[0].url).searchParams.get("external_customer_id")).toBe(memberId);
  expect(calls.slice(1).map(({ url, method }) => [url, method])).toEqual([
    ["https://sandbox-api.polar.sh/v1/subscriptions/" + subscription.id, "DELETE"],
    ["https://fixture.supabase.test/auth/v1/admin/users/" + memberId, "DELETE"],
  ]);
  expect(calls.map(call => call.headers.get("apikey"))).toEqual([null, null, "fixture-admin"]);
  expect(signOut).toHaveBeenCalledExactlyOnceWith({ scope: "local" });
});

it.each(["목록 조회", "즉시 해지"])("Polar %s 실패 시 계정과 세션을 보존한다", async stage => {
  const { http, signOut } = signedIn();
  if (stage === "즉시 해지") http.mockResolvedValueOnce(currentSubscriptions());
  http.mockResolvedValueOnce(new Response(null, { status: 503 }));
  await expect(withdrawAccount()).rejects.toMatchObject(goesTo("/settings?account=cancel-error"));
  expect(http.mock.calls.every(([url]) => new URL(String(url)).hostname === "sandbox-api.polar.sh")).toBe(true);
  expect(signOut).not.toHaveBeenCalled();
});

it("탈퇴용 키가 없으면 구독을 해지하기 전에 실패를 알린다", async () => {
  const { http } = signedIn();
  vi.stubEnv("SUPABASE_SECRET_KEY", "");
  await expect(withdrawAccount()).rejects.toMatchObject(goesTo("/settings?account=withdraw-error"));
  expect(http).not.toHaveBeenCalled();
});

it("계정 삭제 실패 시 세션을 보존해 탈퇴를 다시 시도할 수 있다", async () => {
  const { http, signOut } = signedIn();
  http.mockResolvedValueOnce(currentSubscriptions()).mockResolvedValueOnce(revoked())
    .mockResolvedValueOnce(new Response(null, { status: 500 }));
  await expect(withdrawAccount()).rejects.toMatchObject(goesTo("/settings?account=withdraw-error"));
  expect(signOut).not.toHaveBeenCalled();
});

it.each([
  ["anonymous", "/login"], ["consent", "/consent"], ["unavailable", "/settings?billing=error"],
  ["closed", "/settings"], ["unconfigured", "/settings?billing=unconfigured"],
] as const)("결제 오류 %s에 해당하는 화면으로 안내한다", async (reason, path) => {
  vi.mocked(createCheckoutSession).mockRejectedValue(new BillingError(reason));
  await expect(openCheckout()).rejects.toMatchObject(goesTo(path));
});

it("카드 연결은 정기 전송을 선택하지 않았거나 서비스가 닫혀 있으면 저장하지 않는다", async () => {
  const { connectVirtualCard } = await import("./actions");
  const { rpc } = signedIn();
  vi.stubEnv("CARD_SYNC_PROVIDER", "virtual");
  const form = new FormData();
  await expect(connectVirtualCard(form)).rejects.toMatchObject(goesTo("/settings?card=consent"));
  form.set("recurring", "on");
  await expect(connectVirtualCard(form)).rejects.toMatchObject(goesTo("/settings?card=unavailable"));
  expect(rpc).not.toHaveBeenCalled();
});

it("카드 연결 해제는 공개 중단 중에도 로그인한 본인의 연결 번호만 DB에서 대조한다", async () => {
  const { disconnectCard } = await import("./actions");
  const { rpc } = signedIn();
  rpc.mockResolvedValue({ data: true, error: null });
  const id = crypto.randomUUID();
  const form = new FormData();
  form.set("connection", id);
  form.set("user_id", "untrusted");
  await expect(disconnectCard(form)).rejects.toMatchObject(goesTo("/settings?card=disconnected"));
  expect(rpc).toHaveBeenCalledWith("disconnect_card", { p_id: id });
});

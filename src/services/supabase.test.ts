import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createRequestClient, hasSupabaseConfig, registrationsDisabled } from "./supabase";

const stores = vi.hoisted(() => ({ getCookies: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: stores.getCookies }));

beforeEach(() => {
  vi.stubEnv("SUPABASE_URL", "https://fixture.supabase.test");
  vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "synthetic-public-key");
  stores.getCookies.mockResolvedValue({ getAll: () => [], set: vi.fn() });
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.clearAllMocks(); });

it("공개키나 URL이 없으면 mock으로 돌아가며 쿠키를 읽지 않는다", async () => {
  vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "");
  expect(hasSupabaseConfig()).toBe(false);
  expect(await createRequestClient()).toBe(null);
  expect(stores.getCookies).not.toHaveBeenCalled();
});

it("요청마다 별도 서버 클라이언트를 만들고 OAuth 검증값은 HttpOnly 쿠키에 기록한다", async () => {
  const set = vi.fn();
  stores.getCookies.mockResolvedValue({ getAll: () => [], set });
  const client = await createRequestClient("write");
  expect(client).toBeTruthy();
  expect(await createRequestClient()).not.toBe(client);
  const result = await client!.auth.signInWithOAuth({
    provider: "google", options: { skipBrowserRedirect: true, redirectTo: "https://finsight.example/auth/callback" },
  });
  expect(new URL(result.data.url!).host).toBe("fixture.supabase.test");
  expect(set).toHaveBeenCalledWith(expect.stringContaining("code-verifier"), expect.any(String),
    expect.objectContaining({ httpOnly: true, sameSite: "lax" }));
});

it("인증 서버에서 신규 가입 차단을 확인하며 설정 조회 실패 시 OAuth를 열지 않는다", async () => {
  const fetcher = vi.fn();
  vi.stubGlobal("fetch", fetcher);
  fetcher.mockResolvedValueOnce(Response.json({ disable_signup: true }));
  expect(await registrationsDisabled()).toBe(true);
  expect(fetcher).toHaveBeenCalledWith("https://fixture.supabase.test/auth/v1/settings",
    expect.objectContaining({ cache: "no-store", headers: { apikey: "synthetic-public-key" } }));
  for (const response of [Response.json({ disable_signup: false }), Response.json({}), new Response(null, { status: 503 })]) {
    fetcher.mockResolvedValueOnce(response);
    expect(await registrationsDisabled()).toBe(false);
  }
  fetcher.mockRejectedValueOnce(new TypeError("network"));
  expect(await registrationsDisabled()).toBe(false);
});

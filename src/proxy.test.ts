import { NextRequest } from "next/server";
import { afterEach, expect, it, vi } from "vitest";
import { config, proxy } from "./proxy";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";

const ssr = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock("@supabase/ssr", () => ({ createServerClient: ssr.create }));
afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });

it("키가 없을 때는 공개 요청을 그대로 보낸다", async () => {
  vi.stubEnv("SUPABASE_URL", "");
  const response = await proxy(new NextRequest("https://finsight.example/dashboard"));
  expect(response.headers.get("x-middleware-next")).toBe("1");
  expect(ssr.create).not.toHaveBeenCalled();
});

it.each(["/", "/sample", "/settings", "/privacy", "/terms", "/upload"])("%s에 매번 새 스크립트 nonce를 렌더러와 브라우저에 전달한다", async path => {
  vi.stubEnv("SUPABASE_URL", "");
  expect(unstable_doesMiddlewareMatch({ config, url: path })).toBe(true);
  const request = () => new NextRequest("https://fixture.test" + path);
  const first = await proxy(request());
  const policy = first.headers.get("content-security-policy");
  expect(policy).toContain("worker-src 'self'");
  expect(policy).toMatch(/script-src [^;]*'nonce-[A-Za-z0-9+/=_-]+'/);
  expect(policy).not.toMatch(/script-src [^;]*'unsafe-inline'/);
  expect(first.headers.get("x-middleware-request-content-security-policy")).toBe(policy);
  expect((await proxy(request())).headers.get("content-security-policy")).not.toBe(policy);
});
it("갱신된 세션 쿠키를 요청과 응답에 모두 붙이고 SDK의 캐시 금지 헤더를 전달한다", async () => {
  vi.stubEnv("SUPABASE_URL", "https://fixture.supabase.test");
  vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "synthetic-public-key");
  ssr.create.mockImplementation((_url, _key, { cookies }) => ({
    auth: { getClaims: async () => cookies.setAll(
      [{ name: "session", value: "new", options: { path: "/", httpOnly: true } }],
      { "Cache-Control": "private, no-store", Pragma: "no-cache", Expires: "0" },
    ) },
  }));
  const request = new NextRequest("https://finsight.example/upload", { headers: { cookie: "session=old" } });
  const response = await proxy(request);
  expect(request.cookies.get("session")?.value).toBe("new");
  expect(response.cookies.get("session")).toMatchObject({ value: "new", httpOnly: true });
  expect(response.headers.get("x-middleware-request-cookie")).toContain("session=new");
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(response.headers.get("pragma")).toBe("no-cache");
  expect(response.headers.get("expires")).toBe("0");
});

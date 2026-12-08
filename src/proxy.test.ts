import { NextRequest } from "next/server";
import { afterEach, expect, it, vi } from "vitest";
import { proxy } from "./proxy";

const ssr = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock("@supabase/ssr", () => ({ createServerClient: ssr.create }));
afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });

it("키가 없을 때는 공개 요청을 그대로 보낸다", async () => {
  vi.stubEnv("SUPABASE_URL", "");
  const response = await proxy(new NextRequest("https://finsight.example/dashboard"));
  expect(response.headers.get("x-middleware-next")).toBe("1");
  expect(ssr.create).not.toHaveBeenCalled();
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

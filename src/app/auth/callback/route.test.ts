import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GET } from "./route";
const fakes = vi.hoisted(() => ({ request: vi.fn(), exchange: vi.fn() }));
vi.mock("@/services/supabase", () => ({ createRequestClient: fakes.request }));

beforeEach(() => {
  vi.resetAllMocks();
  fakes.request.mockResolvedValue({ auth: { exchangeCodeForSession: fakes.exchange } });
  fakes.exchange.mockResolvedValue({ data: { session: {} }, error: null });
});
afterEach(() => vi.unstubAllEnvs());

it.each([["true", "/dashboard"], ["false", "/settings"]])("공개 %s 상태의 콜백은 지정된 내부 경로만 허용한다", async (open, path) => {
  vi.stubEnv("SERVICE_OPEN", open);
  const response = await GET(new Request("https://finsight.example/auth/callback?code=example&next=https://unrelated.example"));
  expect(fakes.exchange).toHaveBeenCalledWith("example");
  expect(response.headers.get("location")).toBe(path);
  expect(response.headers.get("cache-control")).toContain("no-store");
});
it("취소, 누락된 코드, 검증 실패는 내부 로그인 화면으로 돌아간다", async () => {
  vi.stubEnv("SERVICE_OPEN", "true");
  for (const query of ["error=access_denied&code=ignore", ""]) {
    const response = await GET(new Request("https://finsight.example/auth/callback?" + query));
    expect(response.headers.get("location")).toBe("/login?error=auth");
  }
  expect(fakes.exchange).not.toHaveBeenCalled();
  fakes.exchange.mockResolvedValue({ data: { session: null }, error: { message: "invalid" } });
  const response = await GET(new Request("https://finsight.example/auth/callback?code=invalid"));
  expect(response.headers.get("location")).toBe("/login?error=auth");
});

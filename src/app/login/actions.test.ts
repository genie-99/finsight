import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { signIn, signOut } from "./actions";

const fakes = vi.hoisted(() => ({
  oauth: vi.fn(), signOut: vi.fn(), request: vi.fn(), headers: vi.fn(), registrationsDisabled: vi.fn(),
}));
vi.mock("@/services/supabase", () => ({ createRequestClient: fakes.request, registrationsDisabled: fakes.registrationsDisabled }));
vi.mock("next/headers", () => ({ headers: fakes.headers }));

beforeEach(() => {
  vi.stubEnv("SERVICE_OPEN", "true");
  vi.resetAllMocks();
  fakes.request.mockResolvedValue({ auth: { signInWithOAuth: fakes.oauth, signOut: fakes.signOut } });
  fakes.headers.mockResolvedValue(new Headers({ origin: "https://finsight.example", host: "finsight.example" }));
  fakes.oauth.mockResolvedValue({ data: { url: "https://fixture.supabase.test/auth/v1/authorize" }, error: null });
});
afterEach(() => vi.unstubAllEnvs());
const goesTo = (path: string) => ({ digest: expect.stringContaining(`;${path};`) });

it.each(["google", "kakao"])("인증 제공자 %s와 현재 사이트의 콜백으로 PKCE 로그인을 시작한다", async (provider) => {
  await expect(signIn(provider)).rejects.toMatchObject(goesTo("https://fixture.supabase.test/auth/v1/authorize"));
  expect(fakes.oauth).toHaveBeenCalledWith({ provider, options: {
    redirectTo: "https://finsight.example/auth/callback", skipBrowserRedirect: true,
  } });
});

it("요청에서 받은 임의의 제공자나 호스트와 다른 Origin은 거절한다", async () => {
  await expect(signIn("email")).rejects.toMatchObject(goesTo("/login?error=auth"));
  fakes.headers.mockResolvedValue(new Headers({ origin: "https://unrelated.example", host: "finsight.example" }));
  await expect(signIn("google")).rejects.toMatchObject(goesTo("/login?error=auth"));
  expect(fakes.oauth).not.toHaveBeenCalled();
});

it("비공개 때는 인증 서버의 가입 차단을 확인한 경우에만 기존 회원 로그인이 가능하다", async () => {
  vi.stubEnv("SERVICE_OPEN", "false");
  fakes.registrationsDisabled.mockResolvedValue(false);
  await expect(signIn("kakao")).rejects.toMatchObject(goesTo("/login?error=closed"));
  expect(fakes.oauth).not.toHaveBeenCalled();
  fakes.registrationsDisabled.mockResolvedValue(true);
  await expect(signIn("kakao")).rejects.toMatchObject(goesTo("https://fixture.supabase.test/auth/v1/authorize"));
});

it("비공개 중에도 현재 브라우저의 인증 세션을 종료한다", async () => {
  vi.stubEnv("SERVICE_OPEN", "false");
  fakes.signOut.mockResolvedValue({ error: null });
  await expect(signOut()).rejects.toMatchObject(goesTo("/"));
  expect(fakes.signOut).toHaveBeenCalledWith({ scope: "local" });
});

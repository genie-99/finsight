import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import Consent from "./page";
import { getAccess } from "@/services/auth";

vi.mock("@/services/auth", () => ({ getAccess: vi.fn() }));

afterEach(() => vi.unstubAllEnvs());

it("공개 전 가입 동의 주소는 샘플로 돌려보낸다", async () => {
  vi.stubEnv("SERVICE_OPEN", "false");
  vi.mocked(getAccess).mockResolvedValue({ status: "closed" });
  await expect(Consent({ searchParams: Promise.resolve({}) })).rejects.toMatchObject({ digest: expect.stringContaining(";/sample;") });
});

it("키가 없고 공개되면 mock 가입 동의를 표시한다", async () => {
  vi.stubEnv("SERVICE_OPEN", "true");
  vi.mocked(getAccess).mockResolvedValue({ status: "unconfigured" });
  expect(renderToStaticMarkup(await Consent({ searchParams: Promise.resolve({}) }))).toContain("모두 동의해요");
});

it("실제 세션 없이 직접 접근하면 로그인으로 이동한다", async () => {
  vi.mocked(getAccess).mockResolvedValue({ status: "anonymous" });
  await expect(Consent({ searchParams: Promise.resolve({}) })).rejects.toMatchObject({ digest: expect.stringContaining(";/login;") });
});

it("실제 동의에는 저장 액션과 오류 안내, 로그아웃과 계정 설정 경로가 있다", async () => {
  vi.mocked(getAccess).mockResolvedValue({ status: "consent" });
  const html = renderToStaticMarkup(await Consent({ searchParams: Promise.resolve({ error: "agreements" }) }));
  expect(html).toContain("다시 확인");
  expect(html).toContain("로그아웃");
  expect(html).toContain('href="/settings"');
  expect(html).not.toContain('action="/upload"');
});

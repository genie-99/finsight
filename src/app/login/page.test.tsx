import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import Login from "./page";

afterEach(() => vi.unstubAllEnvs());

it.each([
  ["true", "/consent"],
  ["false", "/settings"],
])("Supabase 미연결 상태에서 공개 설정 %s에 맞게 두 mock 로그인 방법을 연결한다", async (open, destination) => {
  vi.stubEnv("SERVICE_OPEN", open);
  vi.stubEnv("SUPABASE_URL", "");
  const html = renderToStaticMarkup(await Login({ searchParams: Promise.resolve({}) }));
  for (const provider of ["Google로 계속하기", "카카오로 계속하기"]) {
    expect(html).toMatch(new RegExp(`<a[^>]*href="${destination}"[^>]*>${provider}</a>`));
  }
  expect(html).toContain("전에 쓰던 방법으로 로그인해 주세요.");
  expect(html).toContain("카카오톡에서 열었다면 카카오로 로그인하거나 Chrome, Safari에서 열어주세요.");
  expect(html).not.toContain("<input");
});

it("Supabase가 연결되면 두 실제 로그인 버튼과 재시도 안내를 보여준다", async () => {
  vi.stubEnv("SUPABASE_URL", "https://fixture.supabase.test");
  vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "synthetic-public-key");
  const html = renderToStaticMarkup(await Login({ searchParams: Promise.resolve({ error: "auth" }) }));
  expect(html).toMatch(/<button[^>]*>Google로 계속하기<\/button>/);
  expect(html).toMatch(/<button[^>]*>카카오로 계속하기<\/button>/);
  expect(html).toContain("다시 시도");
});

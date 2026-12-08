import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import Login from "./page";

afterEach(() => vi.unstubAllEnvs());

it.each([
  ["true", "/consent"],
  ["false", "/settings"],
])("공개 설정 %s에 맞게 두 로그인 방법을 연결한다", (open, destination) => {
  vi.stubEnv("SERVICE_OPEN", open);
  const html = renderToStaticMarkup(<Login />);
  for (const provider of ["Google로 계속하기", "카카오로 계속하기"]) {
    expect(html).toMatch(new RegExp(`<a[^>]*href="${destination}"[^>]*>${provider}</a>`));
  }
  expect(html).toContain("전에 쓰던 방법으로 로그인해 주세요.");
  expect(html).toContain("카카오톡에서 열었다면 카카오로 로그인하거나 Chrome, Safari에서 열어주세요.");
  expect(html).not.toContain("<input");
});

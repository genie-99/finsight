import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import Settings from "./page";

afterEach(() => vi.unstubAllEnvs());

async function settings(plan?: string | string[]) {
  return renderToStaticMarkup(await Settings({ searchParams: Promise.resolve({ plan }) }));
}

it("공개를 멈춰도 설정에 들어가며 관리 동작은 미리보기에서 비활성화된다", async () => {
  vi.stubEnv("SERVICE_OPEN", "false");
  const html = await settings("pro");
  expect(html).toContain("지금은 구독 취소, 데이터 삭제, 탈퇴만 할 수 있어요.");
  for (const heading of ["계정", "요금제", "이번 달 사용", "데이터", "탈퇴"]) {
    expect(html).toMatch(new RegExp(`<h2[^>]*>${heading}</h2>`));
  }
  expect(html).toContain("sample@example.com");
  for (const button of ["구독 취소", "데이터 삭제", "탈퇴하기"]) {
    expect(html).toMatch(new RegExp(`<button[^>]*disabled[^>]*>${button}</button>`));
  }
  expect(html).toContain("미리보기에서는 동작하지 않아요.");
  expect(html).toContain("구독은 따로 취소해야 하고, 이번 달 사용 횟수는 돌아오지 않아요.");
});

it("공개된 무료 설정에서는 프로 미리보기를 열 수 있고 프로 설정에서 요약 한도를 본다", async () => {
  vi.stubEnv("SERVICE_OPEN", "true");
  const free = await settings("unknown");
  expect(free).toContain("무료");
  expect(free).toContain('href="/settings?plan=pro"');
  expect(free).not.toContain("지금은 구독 취소");
  expect(free).not.toContain("요약 시도");
  const pro = await settings("pro");
  expect(pro).toContain("6,900원");
  expect(pro).toContain("요약 시도");
  expect(pro).toContain('href="/dashboard?plan=pro"');
  expect(pro).toContain('href="/upload?plan=pro"');
  const repeated = await settings(["pro", "pro"]);
  expect(repeated).toContain('href="/dashboard"');
  expect(repeated).not.toContain("요약 시도");
});

it("공개를 멈춘 무료 설정에서는 프로 시작 링크를 숨긴다", async () => {
  vi.stubEnv("SERVICE_OPEN", "false");
  expect(await settings()).not.toContain('href="/settings?plan=pro"');
});

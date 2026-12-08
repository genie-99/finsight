import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import DashboardPage from "./page";

afterEach(() => vi.unstubAllEnvs());
it("공개 전에는 샘플로 보내고 열린 경우에만 요금제별 대시보드를 보여준다", async () => {
  vi.stubEnv("SERVICE_OPEN", "false");
  const searchParams = Promise.resolve({});
  await expect(async () => DashboardPage({ searchParams })).rejects.toMatchObject({
    digest: expect.stringContaining("/sample;307"),
  });
  vi.stubEnv("SERVICE_OPEN", "true");
  const html = renderToStaticMarkup(await DashboardPage({ searchParams }));
  expect(html).toContain("프로 시작하기");
  expect(html).toContain('href="/dashboard?plan=pro"');
  expect(html).not.toMatch(/Adobe|넷플릭스|하늘약국/);
});
it("문자열로 지정한 프로만 열고 중복된 쿼리 값은 기본값을 사용한다", async () => {
  vi.stubEnv("SERVICE_OPEN", "true");
  const pro = renderToStaticMarkup(
    await DashboardPage({ searchParams: Promise.resolve({ plan: "pro", month: ["a", "b"] }) }),
  );
  expect(pro).toContain("Adobe");
  expect(pro).toContain("명세서 올리기");
  expect(pro).toMatch(/href="\/upload\?plan=pro"[^>]*>명세서 올리기<\/a>/);
  expect(pro).toContain('href="/settings?plan=pro"');
  expect(pro).toContain("2026년 11월 순지출");
  const repeated = renderToStaticMarkup(
    await DashboardPage({ searchParams: Promise.resolve({ plan: ["pro", "free"] }) }),
  );
  expect(repeated).not.toContain("Adobe");
  expect(repeated).toContain('href="/upload"');
});

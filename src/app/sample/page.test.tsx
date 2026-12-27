import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import SamplePage from "./page";

afterEach(() => vi.unstubAllEnvs());

it("무료 체험의 월 링크는 샘플 경로에 남고 프로 체험으로 바꿀 수 있다", async () => {
  vi.stubEnv("SERVICE_OPEN", "true");
  const html = renderToStaticMarkup(await SamplePage({ searchParams: Promise.resolve({ plan: "free" }) }));
  expect(html).toContain("샘플이에요");
  expect(html).toContain("호텔스닷컴");
  expect(html).not.toMatch(/Adobe|넷플릭스|하늘약국/);
  expect(html).toContain('href="/sample?plan=free&amp;month=2026-10"');
  expect(html).toContain('href="/sample?plan=pro"');
  const pro = renderToStaticMarkup(await SamplePage({ searchParams: Promise.resolve({ plan: "pro" }) }));
  expect(pro).toContain("Adobe");
  expect(pro).toContain('href="/upload?plan=pro"');
  expect(pro).toContain('href="/settings?plan=pro"');
});

it("공개 전에는 같은 샘플로 되돌아오는 시작 버튼을 준비 상태로 표시한다", async () => {
  vi.stubEnv("SERVICE_OPEN", "false");
  const html = renderToStaticMarkup(
    await SamplePage({ searchParams: Promise.resolve({ month: "2026-07" }) }),
  );
  expect(html).toContain("출시 준비 중");
  expect(html).not.toMatch(/href="\/dashboard"[^>]*>시작하기</);
  expect(html).toContain("2026년 7월 순지출");
});

it("공개 샘플은 프로 대시보드이며 달을 고르고 시작하기로 이동할 수 있다", async () => {
  vi.stubEnv("SERVICE_OPEN", "true");
  const html = renderToStaticMarkup(
    await SamplePage({ searchParams: Promise.resolve({ month: "2026-07" }) }),
  );
  expect(html).toContain("샘플이에요. 지어낸 데이터로 만들었어요.");
  expect(html).toContain("2026년 7월 순지출");
  expect(html).toContain("Adobe");
  expect(html).toContain('href="/sample?month=2026-09"');
  expect(html).toContain('href="/dashboard"');
  const other = renderToStaticMarkup(
    await SamplePage({ searchParams: Promise.resolve({ month: ["a", "b"] }) }),
  );
  expect(other).toContain("2026년 11월 순지출");
});

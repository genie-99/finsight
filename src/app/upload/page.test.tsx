import { createClient } from "@supabase/supabase-js";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import Upload from "./page";
import * as auth from "@/services/auth";
import * as billing from "@/services/billing";
import * as data from "@/services/data";

function member(plan: "free" | "pro" = "free", uploadUsed = 0) {
  vi.spyOn(auth, "getMemberPageAccess").mockResolvedValue({
    status: "ready", userId: "fixture-member", client: createClient("https://synthetic.invalid", "fixture-key"),
  });
  vi.spyOn(billing, "requirePlanForWrite").mockResolvedValue(plan);
  vi.spyOn(data, "readMemberTransactions").mockResolvedValue([]);
  vi.spyOn(data, "readMonthlyUsage").mockResolvedValue({ uploadUsed, insightUsed: 0 });
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

it.each([["", "로컬 규칙"], ["synthetic-test-only", "Claude"]] as const)(
  "동의를 마친 회원에게 현재 분류 방식 %s을 표시한다", async (key, label) => {
    member("pro", 2);
    vi.stubEnv("ANTHROPIC_API_KEY", key);
    vi.stubEnv("VERCEL_ENV", undefined);
    const html = renderToStaticMarkup(await Upload({ searchParams: Promise.resolve({ plan: "free" }) }));
    expect(html).toContain(label);
    expect(html).toContain('type="file"');
    expect(html).toContain("이번 달 업로드 3회 남음");
    expect(html).not.toContain("예시 파일");
  },
);

it("공개 전 요청은 업로드 영역을 렌더링하기 전에 샘플로 보낸다", async () => {
  vi.stubEnv("SERVICE_OPEN", "false");
  await expect(async () => Upload({ searchParams: Promise.resolve({ plan: "pro" }) })).rejects.toMatchObject({
    digest: expect.stringContaining(";/sample;"),
  });
});

it("공개된 미리보기에서 예시 명세서를 고를 수 있다", async () => {
  vi.stubEnv("SERVICE_OPEN", "true");
  const html = renderToStaticMarkup(await Upload({ searchParams: Promise.resolve({}) }));
  expect(html).toContain("명세서 올리기");
  expect(html).toContain("열 직접 선택");
  expect(html).not.toContain('type="file"');
});

it.each([
  ["pro", "/dashboard?plan=pro", 4],
  [["pro", "pro"], "/dashboard", 1],
  ["unknown", "/dashboard", 1],
] as const)("업로드 화면이 %s 요금제의 메뉴와 남은 횟수를 표시한다", async (plan, dashboard, count) => {
  vi.stubEnv("SERVICE_OPEN", "true");
  const query = { plan: typeof plan === "string" ? plan : [...plan] };
  const html = renderToStaticMarkup(await Upload({ searchParams: Promise.resolve(query) }));
  expect(html).toContain('href="' + dashboard + '"');
  expect(html).toContain("이번 달 업로드 " + count + "회 남음");
  expect(html).not.toContain("Adobe");
});

it("무료 회원이 주소로 프로를 골라도 남은 횟수가 없으면 파일을 받지 않고 초기화 날짜를 알린다", async () => {
  member("free", 1);
  vi.setSystemTime(new Date("2026-12-31T15:00:00Z"));
  const html = renderToStaticMarkup(await Upload({ searchParams: Promise.resolve({ plan: "pro" }) }));
  expect(html).toContain("2027년 2월 1일");
  expect(html).toContain("프로");
  expect(html).not.toMatch(/type="file"(?![^>]*disabled)|plan=pro/);
});

it("구독 확인 실패는 재시도를 안내하고 파일 입력을 열지 않는다", async () => {
  member();
  vi.mocked(billing.requirePlanForWrite).mockRejectedValue(new billing.BillingError("unavailable"));
  const html = renderToStaticMarkup(await Upload({ searchParams: Promise.resolve({}) }));
  expect(html).toContain("구독 상태를 확인하지 못했어요");
  expect(html).not.toContain('type="file"');
});

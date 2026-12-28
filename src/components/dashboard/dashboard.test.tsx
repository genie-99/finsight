import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { sampleDashboard } from "@/lib/sample-dashboard";
import type { DashboardView } from "@/types/dashboard";
import { Dashboard } from "./dashboard";

function render(view: DashboardView, plan?: "free" | "pro") {
  return renderToStaticMarkup(
    plan
      ? <Dashboard view={view} basePath="/sample" query={{ plan }} upgradeHref="/sample?plan=pro" />
      : <Dashboard view={view} basePath="/dashboard" upgradeHref="/settings" />,
  );
}

it("선택한 달과 비교, 집계, 남은 횟수, 초기화 날짜를 알려준다", () => {
  const html = render(sampleDashboard("free"));
  for (const text of [
    "2026년 11월 순지출",
    "1,234,300원",
    "10월보다 436,900원 적어요.",
    "결제 1,284,300원",
    "환불 −50,000원",
    "142건",
    "이번 달 2회 남음",
    "2027년 1월 1일",
    'aria-current="page"',
    "7월–9월 · 프로",
    "확인할 결제 4건.",
    "나머지 3건은 프로에서 볼 수 있어요.",
    "호텔스닷컴",
  ])
    expect(html).toContain(text);
  expect(html).not.toMatch(/Adobe|넷플릭스|티빙|하늘약국|AI가 작성했어요/);
  expect(render(sampleDashboard("free", "2026-10"))).not.toContain("9월보다");
});

it("달을 바꿔도 주소의 다른 설정을 유지하며 요약의 출처와 날짜를 알린다", () => {
  const view = sampleDashboard("pro");
  const html = render(view, "pro");
  const links = [...html.matchAll(/href="([^"]+)"/g)].map(
    (match) => new URL(match[1].replaceAll("&amp;", "&"), "http://test"),
  );
  expect(
    links.some(
      (url) =>
        url.pathname === "/sample" &&
        url.searchParams.get("month") === "2026-09" &&
        url.searchParams.get("plan") === "pro",
    ),
  ).toBe(true);
  expect(html).toContain("확인할 결제 5건.");
  expect(html).toContain("AI가 작성했어요");
  expect(html).toContain("2026년 12월 1일");
  expect(render(sampleDashboard("pro", "2026-07"), "pro")).toMatch(
    /<button[^>]*disabled[^>]*>요약 만들기<\/button>/,
  );
});

it("잠긴 내용의 버튼은 회원에게 구독 설정을, 샘플에서는 프로 체험을 연다", () => {
  const view = sampleDashboard("free");
  expect(render(view)).toMatch(/href="\/settings"[^>]*>프로 시작하기<\/a>/);
  const sample = render(view, "free");
  expect(sample).toMatch(/href="\/sample\?plan=pro"[^>]*>프로 샘플 보기<\/a>/);
  expect(sample).not.toContain("프로 시작하기");
});

it("일부 기간 비교와 탐지 0건을 그대로 보여준다", () => {
  const html = render({
    ...sampleDashboard("free"),
    comparison: { previousMonth: "2026-10", diffKrw: 1200, untilDay: 8 },
    detection: { count: 0, findings: null, revealed: null },
  });
  expect(html).toContain("지난달 8일까지보다 1,200원 많아요.");
  expect(html).toContain("확인할 결제 0건.");
  expect(html).not.toContain("나머지");
});

it("지출 차이가 없을 때는 비교 기간에 맞는 문장으로 알린다", () => {
  const free = sampleDashboard("free");
  expect(render({ ...free, comparison: { previousMonth: "2026-10", diffKrw: 0, untilDay: null } })).toContain(
    "10월과 같아요.",
  );
  expect(render({ ...free, comparison: { previousMonth: "2026-10", diffKrw: 0, untilDay: 8 } })).toContain(
    "지난달 8일까지와 같아요.",
  );
});


it("회원 대시보드에서만 남은 월 요약 횟수를 사용해 생성하거나 다시 만든다", () => {
  const saved = sampleDashboard("pro");
  expect(render(saved)).toContain("요약 다시 만들기");
  expect(render(saved, "pro")).not.toContain("요약 다시 만들기");
  expect(render({ ...saved, insight: null })).toMatch(/<button(?![^>]*disabled)[^>]*>요약 만들기<\/button>/);
});

it("달력을 보여주고 한 종류만 올린 회원에게 다른 명세서를 권한다", () => {
  const view = sampleDashboard("free");
  const only = (account: boolean) => ({ ...view, calendar: view.calendar.filter(row => row.source.startsWith("계좌 · ") === account) });
  expect(render(view)).toContain("날짜별 지출");
  expect(render(view)).not.toMatch(/통장 파일도|카드 파일도/);
  expect(render(only(false))).toContain("통장 파일도");
  expect(render(only(true))).toContain("카드 파일도");
  expect(render(only(false), "free")).not.toContain("통장 파일도");
});

import { describe, expect, it } from "vitest";
import type { Insight } from "@/types/dashboard";
import type { ClassifiedTransaction } from "@/types/transaction";
import { buildDashboardView } from "./dashboard-view";

function pair(date: string, name: string, amount: number): ClassifiedTransaction[] {
  const payment: ClassifiedTransaction = {
    occurredOn: date, merchant: name, amountKrw: amount, source: "테스트용 별칭", category: "쇼핑", subscriptionKind: null,
  };
  return [payment, { ...payment }];
}

const rows = [
  ...pair("2026-10-30", "잠긴가게", 99_999),
  ...pair("2026-11-01", "비공개가게", 20_000),
  ...pair("2026-12-01", "공개가게", 20_000),
];
const insight: Insight = { month: "2026-11", createdOn: "2026-12-01", summary: "프로 전용 요약", tips: [] };
const now = new Date("2026-12-01T01:00:00Z");

describe("요금제별 대시보드", () => {
  it("무료에 두 달의 추이와 금액·최신 날짜 순 1건만 보내고 달을 바꿔도 동일한 결과를 준다", () => {
    for (const month of ["2026-11", "잘못된 달", "2026-10", "2026-12"]) {
      const view = buildDashboardView(rows, { plan: "free", month, insights: [insight], uploadUsed: 4, insightUsed: 5, now });
      expect(view).toMatchObject({
        plan: "free", month: month === "2026-11" ? month : "2026-12",
        months: ["2026-11", "2026-12"], lockedMonths: ["2026-10"],
        trend: [{ month: "2026-11", totalKrw: 40_000 }, { month: "2026-12", totalKrw: 40_000 }],
        detection: { count: 2, revealed: { merchant: "공개가게", amountKrw: 20_000 }, findings: null },
        insight: null, insightQuota: null, uploadQuota: { used: 4, limit: 2 }, resetsOn: "2027-01-01",
      });
      if (month === "2026-11") expect(view?.comparison).toBeNull();
      // 볼 수 있는 달의 본인 거래는 달력에 나오지만, 탐지 상세와 잠긴 달은 보내지 않는다.
      for (const hidden of ["잠긴가게", "프로 전용 요약", "99999"]) expect(JSON.stringify(view)).not.toContain(hidden);
      expect(JSON.stringify(view?.detection)).not.toContain("비공개가게");
      expect(view?.calendar.every(row => row.occurredOn.startsWith(view.month))).toBe(true);
      expect(view?.calendar.reduce((sum, row) => sum + row.amountKrw, 0)).toBe(view?.net.totalKrw);
    }
  });

  it("무료 창 안에 없는 달은 잠그고 이전 달 데이터가 없으면 비교를 생략한다", () => {
    const sparse = [...pair("2026-10-30", "숨긴곳", 90_000), ...pair("2026-12-01", "공개한곳", 5000)];
    expect(buildDashboardView(sparse, { plan: "free", month: "2026-10", now })).toMatchObject({
      month: "2026-12", months: ["2026-12"], lockedMonths: ["2026-10"], comparison: null,
      detection: { count: 0, findings: null, revealed: null },
    });
    expect(buildDashboardView([], { plan: "pro", now })).toBeNull();
  });

  it("프로는 저장된 월별 요약과 실제 사용 횟수를 조회하고, 다른 달에 요약이 없으면 빈 값이다", () => {
    const options = { plan: "pro" as const, insights: [insight], insightUsed: 2, uploadUsed: 1, now };
    const november = buildDashboardView(rows, { ...options, month: "2026-11" });
    expect(november).toMatchObject({
      month: "2026-11", months: ["2026-10", "2026-11", "2026-12"], insight,
      uploadQuota: { used: 1, limit: 5 }, insightQuota: { used: 2, limit: 5 },
      detection: { count: 5, findings: [
        expect.objectContaining({ reason: "duplicate_charge", merchant: "잠긴가게" }),
        expect.objectContaining({ reason: "unusually_large", merchant: "잠긴가게" }),
        expect.objectContaining({ reason: "unusually_large", merchant: "잠긴가게" }),
        expect.objectContaining({ merchant: "공개가게" }),
        expect.objectContaining({ merchant: "비공개가게" }),
      ] },
    });
    expect(buildDashboardView(rows, options)?.insight).toBeNull();
  });

  it("한국의 연말 자정에 비교 기준일과 초기화 예정일을 바꾼다", () => {
    const dates = [
      ...pair("2026-12-01", "예시", 300), ...pair("2026-12-31", "예시", 500), ...pair("2027-01-01", "예시", 1000),
    ];
    expect(buildDashboardView(dates, { plan: "pro", now: new Date("2026-12-31T14:59:59Z"), month: "2026-12" })?.resetsOn).toBe("2027-01-01");
    expect(buildDashboardView(dates, { plan: "pro", now: new Date("2026-12-31T15:00:00Z") })).toMatchObject({
      resetsOn: "2027-02-01", comparison: { previousMonth: "2026-12", untilDay: 1, diffKrw: 1400 },
    });
  });

  it("같은 날짜·금액이면 입력 순서가 뒤바뀌어도 같은 건을 공개한다", () => {
    const tied = [...pair("2026-12-02", "가게 가", 12_000), ...pair("2026-12-02", "가게 나", 12_000)];
    const first = buildDashboardView(tied, { plan: "free", now });
    expect(first?.detection.count).toBe(2);
    expect(buildDashboardView(tied.reverse(), { plan: "free", now })?.detection).toEqual(first?.detection);
  });
});

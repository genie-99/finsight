import { describe, expect, it } from "vitest";
import type { Category, ClassifiedTransaction } from "@/types/transaction";
import { compareMonth, monthlyTrend, summarizeMonth } from "./stats";

function entry(occurredOn: string, amountKrw: number, category: Category = "식비"): ClassifiedTransaction {
  return { occurredOn, amountKrw, category, merchant: "달빛가게", source: "가상카드", subscriptionKind: null };
}

describe("월별 카드 지출", () => {
  const rows = [
    entry("2026-12-04", -50_000, "쇼핑"),
    entry("2026-11-30", 50_000, "쇼핑"),
    entry("2026-11-20", 30_000),
    entry("2026-11-25", 0),
    entry("2026-12-06", 10_000),
  ];

  it("결제월의 부분 취소 순액·0원 거래와 다음 달의 별도 환불을 각각 집계한다", () => {
    expect(summarizeMonth(rows, "2026-11")).toEqual({
      net: { paidKrw: 80_000, refundedKrw: 0, totalKrw: 80_000, count: 3 },
      categories: [
        { category: "쇼핑", totalKrw: 50_000, share: 0.625 },
        { category: "식비", totalKrw: 30_000, share: 0.375 },
      ],
    });
    expect(summarizeMonth(rows, "2026-12")).toEqual({
      net: { paidKrw: 10_000, refundedKrw: -50_000, totalKrw: -40_000, count: 2 },
      categories: [
        { category: "식비", totalKrw: 10_000, share: null },
        { category: "쇼핑", totalKrw: -50_000, share: null },
      ],
    });
    expect(monthlyTrend(rows)).toEqual([
      { month: "2026-11", totalKrw: 80_000 },
      { month: "2026-12", totalKrw: -40_000 },
    ]);
  });

  it("합계가 0원인 달에는 비율을 계산하지 않고, 금액이 같은 카테고리 순서를 유지한다", () => {
    const same = [entry("2026-12-01", 3000, "쇼핑"), entry("2026-12-01", 3000), entry("2026-12-01", -6000, "교통")];
    expect(summarizeMonth(same, "2026-12").categories).toEqual([
      { category: "식비", totalKrw: 3000, share: null },
      { category: "쇼핑", totalKrw: 3000, share: null },
      { category: "교통", totalKrw: -6000, share: null },
    ]);
    expect(summarizeMonth([...same].reverse(), "2026-12")).toEqual(summarizeMonth(same, "2026-12"));
  });

  it("한국 날짜로 정한 기준일까지 양쪽 달을 맞추고 짧은 지난달은 말일까지만 비교한다", () => {
    const current = [
      entry("2024-02-01", 1000), entry("2024-02-29", 6000),
      entry("2024-03-01", 4000), entry("2024-03-12", -600), entry("2024-03-31", 90),
    ];
    expect(compareMonth(current, "2024-03", "2024-03-01")).toEqual({ previousMonth: "2024-02", diffKrw: 3000, untilDay: 1 });
    expect(compareMonth(current, "2024-03", "2024-03-30")).toEqual({ previousMonth: "2024-02", diffKrw: -3600, untilDay: 29 });
    expect(compareMonth(current, "2024-03", "2024-04-01")).toEqual({ previousMonth: "2024-02", diffKrw: -3510, untilDay: null });
  });

  it("직전 달에 파일이 없을 때 두 달 전 기록으로 비교하지 않는다", () => {
    expect(compareMonth([entry("2025-11-30", 5000), entry("2026-01-01", 8500)], "2026-01", "2026-02-01")).toBeNull();
  });
});

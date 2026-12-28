import { describe, expect, it } from "vitest";
import { SAMPLE_MONTHS, sampleDashboard } from "./sample-dashboard";

const totals = [1_182_400, 1_441_700, 1_153_900, 1_671_200, 1_234_300];
const months = ["2026-07", "2026-08", "2026-09", "2026-10", "2026-11"];

describe("지어낸 월별 명세서", () => {
  it("매달 순지출, 결제·환불, 카테고리 합과 추이가 서로 일치한다", () => {
    expect(SAMPLE_MONTHS).toEqual(months);
    for (const [index, month] of months.entries()) {
      const { net, categories, trend } = sampleDashboard("pro", month);
      expect(net.totalKrw).toBe(totals[index]);
      expect(net.paidKrw + net.refundedKrw).toBe(net.totalKrw);
      expect(net.refundedKrw).toBeLessThanOrEqual(0);
      expect(categories.reduce((sum, row) => sum + row.totalKrw, 0)).toBe(totals[index]);
      expect(categories.reduce((sum, row) => sum + (row.share ?? 0), 0)).toBeCloseTo(1, 3);
      expect(categories.map((row) => row.totalKrw)).toEqual(
        categories.map((row) => row.totalKrw).sort((a, b) => b - a),
      );
      expect(trend[index]).toEqual({ month, totalKrw: totals[index] });
    }
    expect(sampleDashboard("pro").net).toEqual({
      totalKrw: 1_234_300,
      paidKrw: 1_284_300,
      refundedKrw: -50_000,
      count: 142,
    });
    const travel = sampleDashboard("pro", "2026-10").categories.find((row) => row.category === "여행");
    expect(travel?.totalKrw).toBeGreaterThanOrEqual(412_000);
  });
  it("달력의 거래가 순지출, 건수, 카테고리, 탐지와 일치한다", () => {
    for (const month of months) {
      const view = sampleDashboard("pro", month);
      const { calendar, net } = view;
      const sum = (rows: typeof calendar) => rows.reduce((total, row) => total + row.amountKrw, 0);
      expect(calendar).toHaveLength(net.count);
      expect(sum(calendar)).toBe(net.totalKrw);
      expect(sum(calendar.filter((row) => row.amountKrw < 0))).toBe(net.refundedKrw);
      for (const { category, totalKrw } of view.categories) {
        expect(sum(calendar.filter((row) => row.category === category))).toBe(totalKrw);
      }
      expect(calendar.every((row) => row.occurredOn.startsWith(month) && row.amountKrw !== 0)).toBe(true);
      expect(new Set(calendar.map((row) => row.source)).size).toBe(2);
      for (const finding of view.detection.findings.filter((row) => row.occurredOn.startsWith(month))) {
        const names = finding.reason === "duplicate_kind" ? finding.merchants : [finding.merchant];
        const matched = calendar.filter((row) => names.includes(row.merchant));
        const count = finding.reason === "duplicate_charge" ? finding.count : 1;
        expect(sum(matched)).toBe(finding.amountKrw * count);
        expect(matched.some((row) => row.occurredOn === finding.occurredOn)).toBe(true);
      }
    }
    expect(sampleDashboard("pro")).toEqual(sampleDashboard("pro"));
  });
  it("두 달만 공개하고 선택한 달에 관계없이 최근 두 달의 최대 금액 탐지 하나를 보낸다", () => {
    for (const month of months.slice(-2)) {
      const view = sampleDashboard("free", month);
      expect(view.months).toEqual(months.slice(-2));
      expect(view.lockedMonths).toEqual(months.slice(0, 3));
      expect(view.trend.map((row) => row.month)).toEqual(months.slice(-2));
      expect(view.detection).toMatchObject({
        count: 4,
        revealed: { merchant: "호텔스닷컴", amountKrw: 412_000 },
        findings: null,
      });
      expect(view.insight).toBeNull();
      expect(view.insightQuota).toBeNull();
      for (const secret of [
        ...totals.slice(0, 3).map(String),
      ]) {
        expect(JSON.stringify(view)).not.toContain(secret);
      }
      expect(JSON.stringify(view.detection)).not.toMatch(/Adobe|넷플릭스|티빙|하루서점|하늘약국/);
      expect(view.calendar.every((row) => row.occurredOn.startsWith(month))).toBe(true);
    }
    expect(sampleDashboard("free", "2026-10").comparison).toBeNull();
  });
  it("프로에게 전체 기간의 탐지와 선택한 달의 요약만 제공한다", () => {
    const view = sampleDashboard("pro");
    expect(view.months).toEqual(months);
    expect(view.detection.count).toBe(5);
    expect(view.detection.findings).toHaveLength(5);
    expect(view.detection.findings).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          reason: "unusually_large",
          occurredOn: "2026-10-14",
          merchant: "호텔스닷컴",
          amountKrw: 412000,
          medianKrw: 45000,
        }),
        expect.objectContaining({
          reason: "price_increase",
          occurredOn: "2026-11-21",
          merchant: "Adobe",
          amountKrw: 37400,
          previousKrw: 18700,
        }),
        expect.objectContaining({
          reason: "duplicate_kind",
          occurredOn: "2026-11-09",
          merchants: ["넷플릭스", "티빙"],
          amountKrw: 30900,
        }),
        expect.objectContaining({
          reason: "duplicate_charge",
          occurredOn: "2026-08-16",
          merchant: "하루서점",
          amountKrw: 24000,
          count: 2,
        }),
        expect.objectContaining({
          reason: "duplicate_charge",
          occurredOn: "2026-11-27",
          merchant: "하늘약국",
          amountKrw: 18500,
          count: 2,
        }),
      ]),
    );
    expect(view.insight?.month).toBe("2026-11");
    expect(view.insight?.summary).not.toMatch(/\d/);
    for (const tip of view.insight!.tips) {
      expect(view.detection.findings.some((row) => row.id === tip.targetId)).toBe(true);
      expect(tip.title + tip.body).not.toMatch(/\d/);
    }
    for (const month of months.slice(0, -1)) expect(sampleDashboard("pro", month).insight).toBeNull();
  });
  it("없는 달, 잘못된 달, 무료의 잠긴 달은 최신 달로 돌아간다", () => {
    for (const month of ["잘못된 달", "2099-01", ...months.slice(0, 3)]) {
      expect(sampleDashboard("free", month).month).toBe("2026-11");
    }
    expect(sampleDashboard("pro", "2026-12").month).toBe("2026-11");
    expect(sampleDashboard("pro", "2026-07").comparison).toBeNull();
    expect(sampleDashboard("free").comparison).toEqual({
      previousMonth: "2026-10",
      diffKrw: -436_900,
      untilDay: null,
    });
  });
});

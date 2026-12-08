// 11월 명세서 미리보기용으로 지어낸 날짜별 집계와 열 미리보기다.
const dailyTotals = [
  { date: "2026-10-28", count: 2, paid: 18_000, refunded: 0 },
  { date: "2026-11-01", count: 2, paid: 11_300, refunded: 0 },
  { date: "2026-11-02", count: 1, paid: 15_000, refunded: 0 },
  { date: "2026-11-03", count: 1, paid: 6_000, refunded: 0 },
  { date: "2026-11-09", count: 32, paid: 283_000, refunded: 0 },
  { date: "2026-11-16", count: 36, paid: 332_000, refunded: 0 },
  { date: "2026-11-21", count: 32, paid: 285_000, refunded: 0 },
  { date: "2026-11-27", count: 30, paid: 272_000, refunded: 0 },
  { date: "2026-11-30", count: 8, paid: 80_000, refunded: -50_000 },
];

export const exampleRows = [
  { date: "2026-11-01", merchant: "물결문구", amount: 4_200 },
  { date: "2026-11-01", merchant: "봄날찻집", amount: 7_100 },
  { date: "2026-11-02", merchant: "달숲식당", amount: 15_000 },
  { date: "2026-11-03", merchant: "나무꽃가게", amount: 6_000 },
];

export function summarizeSamplePeriod(from: string, to: string) {
  const result = { count: 0, paid: 0, refunded: 0, excludedCount: 0, excludedAmount: 0 };
  for (const day of dailyTotals) {
    if (day.date < from || day.date > to) {
      result.excludedCount += day.count;
      result.excludedAmount += day.paid + day.refunded;
    } else {
      result.count += day.count;
      result.paid += day.paid;
      result.refunded += day.refunded;
    }
  }
  return result;
}

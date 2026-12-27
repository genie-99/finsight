import type { DashboardView } from "@/types/dashboard";
import { CATEGORIES, type Category, type ClassifiedTransaction } from "@/types/transaction";

type Rows = readonly ClassifiedTransaction[];

export function shiftMonth(month: string, offset: number): string {
  const date = new Date(`${month}-01T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + offset);
  return date.toISOString().slice(0, 7);
}

export function monthlyTrend(rows: Rows): DashboardView["trend"] {
  const totals = new Map<string, number>();
  for (const { occurredOn, amountKrw } of rows) {
    const month = occurredOn.slice(0, 7);
    totals.set(month, (totals.get(month) ?? 0) + amountKrw);
  }
  return [...totals.keys()].sort().map(month => ({ month, totalKrw: totals.get(month)! }));
}

export function summarizeMonth(rows: Rows, month: string): Pick<DashboardView, "net" | "categories"> {
  const net = { totalKrw: 0, paidKrw: 0, refundedKrw: 0, count: 0 };
  const totals = new Map<Category, number>();
  for (const { occurredOn, amountKrw, category } of rows) {
    if (occurredOn.slice(0, 7) !== month) continue;
    net.totalKrw += amountKrw;
    net.paidKrw += Math.max(0, amountKrw);
    net.refundedKrw += Math.min(0, amountKrw);
    net.count += 1;
    totals.set(category, (totals.get(category) ?? 0) + amountKrw);
  }
  const categories = CATEGORIES.filter(category => totals.has(category)).map(category => {
    const totalKrw = totals.get(category)!;
    return { category, totalKrw, share: net.totalKrw > 0 ? totalKrw / net.totalKrw : null };
  });
  categories.sort((a, b) => b.totalKrw - a.totalKrw);
  return { net, categories };
}

export function compareMonth(rows: Rows, month: string, today: string): DashboardView["comparison"] {
  const previousMonth = shiftMonth(month, -1);
  const day = today.slice(0, 7) === month ? Number(today.slice(8)) : null;
  const previousLastDay = new Date(Date.parse(`${month}-01T00:00:00Z`) - 86_400_000).getUTCDate();
  const untilDay = day === null ? null : Math.min(day, previousLastDay);
  let hasPrevious = false;
  let diffKrw = 0;
  for (const { occurredOn, amountKrw } of rows) {
    const rowMonth = occurredOn.slice(0, 7);
    const rowDay = Number(occurredOn.slice(8));
    if (rowMonth === previousMonth) {
      hasPrevious = true;
      if (untilDay === null || rowDay <= untilDay) diffKrw -= amountKrw;
    } else if (rowMonth === month && (day === null || rowDay <= day)) {
      diffKrw += amountKrw;
    }
  }
  return hasPrevious ? { previousMonth, diffKrw, untilDay } : null;
}

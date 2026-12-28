import type { DashboardView, Insight, Plan } from "@/types/dashboard";
import type { ClassifiedTransaction } from "@/types/transaction";
import { monthEntries } from "./calendar";
import { detectFindings } from "./detection";
import { UPLOAD_LIMITS } from "./plans";
import { compareMonth, monthlyTrend, shiftMonth, summarizeMonth } from "./stats";

interface DashboardOptions {
  plan: Plan;
  month?: string;
  now?: Date;
  uploadUsed?: number;
  insightUsed?: number;
  insights?: readonly Insight[];
}

const koreanDate = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit",
});

export function buildDashboardView(
  transactions: readonly ClassifiedTransaction[],
  { plan, month: requestedMonth, now = new Date(), uploadUsed = 0, insightUsed = 0, insights = [] }: DashboardOptions,
): DashboardView | null {
  const allMonths = monthlyTrend(transactions);
  if (!allMonths.length) return null;
  const latest = allMonths[allMonths.length - 1].month;
  const oldestVisible = plan === "free" ? shiftMonth(latest, -1) : allMonths[0].month;
  const trend = allMonths.filter(row => row.month >= oldestVisible);
  const months = trend.map(row => row.month);
  const month = requestedMonth && months.includes(requestedMonth) ? requestedMonth : latest;
  const today = koreanDate.format(now);
  const findings = detectFindings(transactions);
  const base = {
    month, months, trend,
    ...summarizeMonth(transactions, month),
    comparison: shiftMonth(month, -1) >= oldestVisible ? compareMonth(transactions, month, today) : null,
    calendar: monthEntries(transactions, month),
    uploadQuota: { used: uploadUsed, limit: UPLOAD_LIMITS[plan] },
    resetsOn: `${shiftMonth(today.slice(0, 7), 1)}-01`,
  };

  if (plan === "free") {
    const recent = findings.filter(finding => finding.occurredOn.slice(0, 7) >= oldestVisible);
    return {
      ...base, plan, lockedMonths: allMonths.filter(row => row.month < oldestVisible).map(row => row.month),
      detection: { count: recent.length, revealed: recent[0] ?? null, findings: null },
      insight: null, insightQuota: null,
    };
  }
  return {
    ...base, plan, detection: { count: findings.length, findings },
    insightQuota: { used: insightUsed, limit: 5 },
    insight: insights.find(item => item.month === month) ?? null,
  };
}

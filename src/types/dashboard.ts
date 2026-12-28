import type { Category, ClassifiedTransaction, SubscriptionKind } from "./transaction";

export type Plan = "free" | "pro";

interface FindingBase {
  id: string;
  occurredOn: string;
  amountKrw: number;
}

export type Finding = FindingBase &
  (
    | { reason: "duplicate_kind"; kind: SubscriptionKind; merchants: string[] }
    | { reason: "price_increase"; merchant: string; previousKrw: number }
    | { reason: "duplicate_charge"; merchant: string; count: number }
    | { reason: "unusually_large"; merchant: string; category: Category; medianKrw: number }
  );

export interface InsightTip {
  targetId: string;
  title: string;
  body: string;
  amountKrw: number;
}
export interface Insight {
  month: string;
  createdOn: string;
  summary: string;
  tips: InsightTip[];
}
export interface Quota {
  used: number;
  limit: number;
}

export type CalendarEntry = Omit<ClassifiedTransaction, "subscriptionKind">;

interface DashboardViewBase {
  month: string;
  months: string[];
  net: { totalKrw: number; paidKrw: number; refundedKrw: number; count: number };
  comparison: { previousMonth: string; diffKrw: number; untilDay: number | null } | null;
  categories: { category: Category; totalKrw: number; share: number | null }[];
  trend: { month: string; totalKrw: number }[];
  /** 고른 달의 거래 */
  calendar: CalendarEntry[];
  uploadQuota: Quota;
  resetsOn: string;
}

export interface FreeDashboardView extends DashboardViewBase {
  plan: "free";
  lockedMonths: string[];
  detection: { count: number; revealed: Finding | null; findings: null };
  insight: null;
  insightQuota: null;
}
export interface ProDashboardView extends DashboardViewBase {
  plan: "pro";
  detection: { count: number; findings: Finding[] };
  insight: Insight | null;
  insightQuota: Quota;
}
export type DashboardView = FreeDashboardView | ProDashboardView;

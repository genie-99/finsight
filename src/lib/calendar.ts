import type { CalendarEntry, Finding } from "@/types/dashboard";
import type { ClassifiedTransaction } from "@/types/transaction";
import { ACCOUNT_SOURCE_PREFIX } from "./statement/account";

export interface CalendarDay {
  date: string;
  day: number;
  paidKrw: number;
  refundedKrw: number;
  count: number;
}

export function monthEntries(rows: readonly ClassifiedTransaction[], month: string): CalendarEntry[] {
  return rows
    .filter(row => row.occurredOn.slice(0, 7) === month)
    .map(({ occurredOn, merchant, category, source, amountKrw }) => ({ occurredOn, merchant, category, source, amountKrw }))
    .sort((a, b) => (a.occurredOn < b.occurredOn ? -1 : a.occurredOn > b.occurredOn ? 1 : 0));
}

/** 일요일부터 시작하는 주. 그 달이 아닌 칸은 null이다. */
export function calendarWeeks(month: string, entries: readonly CalendarEntry[]): (CalendarDay | null)[][] {
  const [year, number] = month.split("-").map(Number);
  const length = new Date(Date.UTC(year, number, 0)).getUTCDate();
  const days = Array.from({ length }, (_, index): CalendarDay => ({
    date: `${month}-${String(index + 1).padStart(2, "0")}`, day: index + 1, paidKrw: 0, refundedKrw: 0, count: 0,
  }));
  for (const { occurredOn, amountKrw } of entries) {
    const cell = days[Number(occurredOn.slice(8)) - 1];
    if (amountKrw > 0) cell.paidKrw += amountKrw;
    else cell.refundedKrw += amountKrw;
    cell.count++;
  }
  const cells = [...Array<null>(new Date(Date.UTC(year, number - 1, 1)).getUTCDay()).fill(null), ...days];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, week) => cells.slice(week * 7, week * 7 + 7));
}

export function sourcesOf(entries: readonly { source: string }[]): string[] {
  return [...new Set(entries.map(entry => entry.source))].sort();
}

export const isAccountSource = (source: string) => source.startsWith(ACCOUNT_SOURCE_PREFIX);

export function sourceLabel(source: string): string {
  if (!isAccountSource(source)) return source;
  const alias = source.slice(ACCOUNT_SOURCE_PREFIX.length);
  return /통장|계좌/.test(alias) ? alias : `${alias} 통장`;
}

/** 카드·계좌를 골라 보면 그 안에 있는 가맹점의 탐지만 남긴다. */
export function dayFindings(findings: readonly Finding[], date: string, entries: readonly CalendarEntry[]): Finding[] {
  const merchants = new Set(entries.filter(entry => entry.occurredOn === date).map(entry => entry.merchant));
  return findings.filter(finding => finding.occurredOn === date &&
    (finding.reason === "duplicate_kind" ? finding.merchants : [finding.merchant]).some(name => merchants.has(name)));
}

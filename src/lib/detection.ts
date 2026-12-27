import type { Finding } from "@/types/dashboard";
import type { ClassifiedTransaction, SubscriptionKind } from "@/types/transaction";
import { isOpaqueAccountLabel } from "./statement/account";

type Row = ClassifiedTransaction;

function orderText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function groupBy<T, K>(rows: readonly T[], keyOf: (row: T) => K): Map<K, T[]> {
  const groups = new Map<K, T[]>();
  for (const row of rows) {
    const key = keyOf(row);
    const group = groups.get(key);
    if (group) group.push(row);
    else groups.set(key, [row]);
  }
  return groups;
}

// 별도 환불은 같은 카드·가맹점·금액의 앞선 승인 한 건만 상계한다.
// 원래 부호와 이용일은 월별 순지출 계산에 그대로 쓰인다.
function settledCharges(rows: readonly Row[]): Row[] {
  const sorted = [...rows].sort((a, b) =>
    orderText(a.occurredOn, b.occurredOn)
    || b.amountKrw - a.amountKrw
    || orderText(a.category, b.category)
    || orderText(a.subscriptionKind ?? "", b.subscriptionKind ?? ""),
  );
  const unmatched = new Map<string, number[]>();
  const reversed = new Set<number>();
  for (const [index, row] of sorted.entries()) {
    if (row.amountKrw === 0) continue;
    const key = JSON.stringify([row.source, row.merchant, Math.abs(row.amountKrw)]);
    const approvals = unmatched.get(key);
    if (row.amountKrw > 0) {
      if (approvals) approvals.push(index);
      else unmatched.set(key, [index]);
    } else {
      const matched = approvals?.pop();
      if (matched !== undefined) reversed.add(matched);
    }
  }
  return sorted.filter((row, index) => row.amountKrw > 0 && !reversed.has(index));
}

function duplicateCharges(charges: readonly Row[]): Finding[] {
  const eligible = charges.filter(row => row.amountKrw >= 10_000 && row.category !== "교통");
  const groups = groupBy(eligible, row => JSON.stringify(["duplicate_charge", row.occurredOn, row.merchant, row.amountKrw]));
  const findings: Finding[] = [];
  for (const [id, group] of groups) {
    if (group.length < 2) continue;
    const { occurredOn, merchant, amountKrw } = group[0];
    findings.push({ id, reason: "duplicate_charge", occurredOn, merchant, amountKrw, count: group.length });
  }
  return findings;
}

function unusuallyLargeCharges(charges: readonly Row[]): Finding[] {
  const findings: Finding[] = [];
  for (const [category, group] of groupBy(charges, row => row.category)) {
    if (category === "주거·통신" || group.length < 6) continue;
    group.sort((a, b) => a.amountKrw - b.amountKrw);
    const otherCount = group.length - 1;
    const repeated = new Map<string, number>();
    for (const [index, { amountKrw, occurredOn, merchant }] of group.entries()) {
      if (amountKrw < 50_000) continue;
      // 이 결제를 제외한 정렬 순서에서 가운데 두 값을 읽는다.
      const otherAt = (position: number) => group[position < index ? position : position + 1].amountKrw;
      const medianKrw = (otherAt(Math.floor((otherCount - 1) / 2)) + otherAt(Math.floor(otherCount / 2))) / 2;
      if (amountKrw <= 3 * medianKrw) continue;
      const key = JSON.stringify(["unusually_large", occurredOn, merchant, category, amountKrw]);
      const ordinal = (repeated.get(key) ?? 0) + 1;
      repeated.set(key, ordinal);
      findings.push({ id: `${key}#${ordinal}`, reason: "unusually_large", occurredOn, amountKrw, merchant, category, medianKrw });
    }
  }
  return findings;
}

function subscriptionFindings(charges: readonly Row[], latestDate: string): Finding[] {
  const findings: Finding[] = [];
  const active: Row[] = [];
  const latestDay = Date.parse(latestDate);
  const histories = groupBy(charges.filter(row => row.subscriptionKind !== null), row => row.merchant);
  for (const [merchant, history] of histories) {
    const latest = history[history.length - 1];
    if (latestDay - Date.parse(latest.occurredOn) > 45 * 86_400_000) continue;
    active.push(latest);
    const previous = history.findLast(row => row.occurredOn < latest.occurredOn);
    if (previous && latest.amountKrw * 10 > previous.amountKrw * 11) {
      findings.push({
        id: JSON.stringify(["price_increase", latest.occurredOn, merchant]), reason: "price_increase",
        occurredOn: latest.occurredOn, merchant, amountKrw: latest.amountKrw, previousKrw: previous.amountKrw,
      });
    }
  }

  for (const [kind, group] of groupBy(active, row => row.subscriptionKind as SubscriptionKind)) {
    if (kind === "기타" || group.length < 2) continue;
    const occurredOn = group.reduce((latest, row) => row.occurredOn > latest ? row.occurredOn : latest, "");
    findings.push({
      id: JSON.stringify(["duplicate_kind", occurredOn, kind]), reason: "duplicate_kind", kind, occurredOn,
      merchants: group.map(row => row.merchant).sort(),
      amountKrw: group.reduce((sum, row) => sum + row.amountKrw, 0),
    });
  }
  return findings;
}

export function detectFindings(rows: readonly Row[]): Finding[] {
  // 가린 이름은 서로 다른 거래처를 뜻할 수 있어 비교할 수 없다.
  const charges = settledCharges(rows.filter(row => !isOpaqueAccountLabel(row.merchant)));
  const latestDate = rows.reduce((latest, row) => row.occurredOn > latest ? row.occurredOn : latest, "");
  const findings = [
    ...duplicateCharges(charges),
    ...unusuallyLargeCharges(charges),
    ...subscriptionFindings(charges, latestDate),
  ];
  return findings.sort((a, b) => b.amountKrw - a.amountKrw || orderText(b.occurredOn, a.occurredOn) || orderText(a.id, b.id));
}

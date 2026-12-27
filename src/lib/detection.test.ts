import { describe, expect, it } from "vitest";
import type { ClassifiedTransaction } from "@/types/transaction";
import { detectFindings } from "./detection";

function charge(occurredOn: string, merchant: string, amountKrw: number, fields: Partial<ClassifiedTransaction> = {}): ClassifiedTransaction {
  return { occurredOn, merchant, amountKrw, source: "지어낸 카드", category: "쇼핑", subscriptionKind: null, ...fields };
}

describe("이상 거래", () => {
  it("1만 원 이상 중복 결제 중 정확히 상계된 승인만 제외하고 카드가 다른 환불은 연결하지 않는다", () => {
    const paid = charge("2026-11-30", "그림가게", 10_000);
    const reversed = charge("2026-12-01", "그림가게", -10_000);
    const rows = [paid, paid, paid, reversed, { ...reversed, source: "다른 카드" }];
    expect(detectFindings(rows)).toEqual([
      expect.objectContaining({ reason: "duplicate_charge", merchant: "그림가게", amountKrw: 10_000, count: 2, occurredOn: "2026-11-30" }),
    ]);
    expect(detectFindings([paid, paid, reversed])).toEqual([]);
    expect(detectFindings([paid, { ...paid, occurredOn: "2026-12-01" }])).toEqual([]);
    const earlierRefund = { ...reversed, occurredOn: "2026-11-29" };
    expect(detectFindings([paid, earlierRefund, paid])).toHaveLength(1);
  });

  it("음수·0원·1만원 미만·교통은 중복 결제로 표시하지 않는다", () => {
    for (const row of [charge("2026-01-01", "예시집", 9999), charge("2026-01-01", "예시집", 0), charge("2026-01-01", "예시집", -20_000), charge("2026-01-01", "예시버스", 15_000, { category: "교통" })]) {
      expect(detectFindings([row, row])).toEqual([]);
    }
  });

  it("날짜와 금액이 겹치고 분류가 다른 날의 상계도 입력 순서에 영향을 받지 않는다", () => {
    const ordinary = charge("2026-11-30", "별빛가게", 10_000);
    const transit = { ...ordinary, category: "교통" as const };
    const differentCard = { ...ordinary, source: "다른 카드" };
    const refund = { ...ordinary, amountKrw: -10_000 };
    const rows = [ordinary, transit, differentCard, refund];
    expect(detectFindings([...rows].reverse())).toEqual(detectFindings(rows));
  });

  it("비교할 다른 승인 5건 이상과 5만원 하한을 적용하고, 짝수 개 비교값의 중앙값을 구한다", () => {
    const amounts = [4000, 8000, 10_000, 12_000, 15_000, 20_000, 50_000];
    const rows = amounts.map((amount, index) => charge(`2026-11-0${index + 1}`, "보기가게", amount));
    expect(detectFindings(rows)).toEqual([
      expect.objectContaining({ reason: "unusually_large", merchant: "보기가게", medianKrw: 11_000, amountKrw: 50_000 }),
    ]);
    expect(detectFindings(rows.slice(2))).toEqual([]);
    expect(detectFindings(rows.map((row) => row.amountKrw === 50_000 ? { ...row, amountKrw: 49_999 } : row))).toEqual([]);
    expect(detectFindings(rows.map(row => ({ ...row, category: "주거·통신" })))).toEqual([]);
    expect(detectFindings([...rows, { ...rows[6], occurredOn: "2026-12-01", amountKrw: -50_000 }])).toEqual([]);
  });

  it("중앙값 3배와 정확히 같은 금액은 제외하고 초과하는 경우에만 표시한다", () => {
    const baseline = [1, 2, 3, 4, 5].map(day => charge(`2026-11-0${day}`, "달가게", 20_000));
    expect(detectFindings([...baseline, charge("2026-11-06", "해가게", 60_000)])).toEqual([]);
    expect(detectFindings([...baseline, charge("2026-11-06", "해가게", 60_001)])).toHaveLength(1);
  });
});

describe("구독 누수", () => {
  const videoA = charge("2026-10-01", "달영상", 10_000, { subscriptionKind: "영상" });
  const videoB = charge("2026-11-15", "별영상", 9000, { subscriptionKind: "영상" });

  it("최신 거래일에서 45일째까지 결제한 다른 가맹점을 종류별로 묶고, 기타 종류는 제외한다", () => {
    const rows = [videoA, videoB, { ...videoA, occurredOn: "2026-09-01" },
      { ...videoA, merchant: "옛영상", occurredOn: "2026-09-30" }, { ...videoB, merchant: "가상멤버", subscriptionKind: "기타" as const },
      { ...videoB, merchant: "상상멤버", subscriptionKind: "기타" as const }];
    expect(detectFindings(rows)).toEqual([expect.objectContaining({
      reason: "duplicate_kind", merchants: ["달영상", "별영상"], amountKrw: 19_000, occurredOn: "2026-11-15",
    })]);
    expect(detectFindings([...rows, charge("2026-11-16", "가상가게", 0)])).toEqual([]);
  });

  it("직전 구독 결제보다 정확히 10% 오른 금액은 제외하고, 만료·취소 거래도 제외한다", () => {
    const change = { ...videoA, occurredOn: "2026-11-01", amountKrw: 11_001 };
    expect(detectFindings([videoA, { ...change, amountKrw: 11_000 }])).toEqual([]);
    expect(detectFindings([videoA, change])).toEqual([
      expect.objectContaining({ reason: "price_increase", amountKrw: 11_001, previousKrw: 10_000 }),
    ]);
    expect(detectFindings([videoA, change, { ...change, amountKrw: -11_001 }])).toEqual([]);
    expect(detectFindings([videoA, change, charge("2026-12-17", "가상가게", 0)])).toEqual([]);
  });
});

it("이름을 가린 이체와 현금 인출은 탐지와 중앙값 비교에서 뺀다", () => {
  const transfer = charge("2026-11-01", "계좌이체", 500_000, { category: "기타", subscriptionKind: "영상" });
  const cash = { ...transfer, merchant: "현금 인출" };
  const small = Array.from({ length: 6 }, (_, i) => charge("2026-11-0" + (i + 2), "예시가게" + i, 5_000, { category: "기타" }));
  expect(detectFindings([transfer, transfer, cash, cash, ...small])).toEqual([]);
  const large = charge("2026-11-09", "예시공방", 60_000, { category: "기타" });
  expect(detectFindings([...Array(10).fill(transfer), ...small, large])).toEqual([
    expect.objectContaining({ reason: "unusually_large", merchant: "예시공방", medianKrw: 5_000 }),
  ]);
  const shop = { ...transfer, merchant: "예시가구", subscriptionKind: null };
  expect(detectFindings([shop, shop])).toEqual([expect.objectContaining({ reason: "duplicate_charge" })]);
});

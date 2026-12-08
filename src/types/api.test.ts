import { describe, expect, it } from "vitest";
import { analysisRequestSchema, insightRequestSchema } from "./api";

const transaction = { occurredOn: "2026-11-01", merchant: "가상 가맹점", amountKrw: 0 };
const input = {
  source: "  예시 카드  ",
  period: { from: "2026-11-01", to: "2026-11-30" },
  unreadRowCount: 0,
  transactions: [transaction],
};

describe("분석 요청", () => {
  it("양 끝 날짜를 포함하고, 별칭 앞뒤의 공백을 뺀다", () => {
    const transactions = [transaction, { ...transaction, occurredOn: "2026-11-30" }];
    expect(analysisRequestSchema.parse({ ...input, transactions })).toEqual({
      ...input,
      source: "예시 카드",
      transactions,
    });
  });
  it.each([
    { source: " " },
    { source: "가".repeat(31) },
    { unreadRowCount: -1 },
    { unreadRowCount: 1.5 },
    { period: { from: "2026-12-01", to: "2026-11-01" } },
    { period: { from: "2026-11-00", to: "2026-12-31" } },
    { transactions: [{ ...transaction, occurredOn: "2026-10-31" }] },
    { transactions: [{ ...transaction, occurredOn: "2026-12-01" }] },
    { period: { ...input.period, extra: true } },
    { userId: "예시" },
    { transactions: [{ ...transaction, cardholder: "예시" }] },
    { transactions: [] },
  ])("허용되지 않은 요청을 거절한다 (%j)", (override) => {
    expect(analysisRequestSchema.safeParse({ ...input, ...override }).success).toBe(false);
  });
  it("5000건까지 허용하고 5001건을 거절한다", () => {
    const transactions = Array(5000).fill(transaction);
    expect(analysisRequestSchema.safeParse({ ...input, transactions }).success).toBe(true);
    expect(
      analysisRequestSchema.safeParse({ ...input, transactions: [...transactions, transaction] }).success,
    ).toBe(false);
  });
});

it("요약 요청은 유효한 연월 하나만 받는다", () => {
  expect(insightRequestSchema.parse({ month: "2026-11" })).toEqual({ month: "2026-11" });
  for (const month of ["2026-00", "2026-13", "2026-1", "2026-11-01"]) {
    expect(insightRequestSchema.safeParse({ month }).success).toBe(false);
  }
  expect(insightRequestSchema.safeParse({ month: "2026-11", userId: "예시" }).success).toBe(false);
});

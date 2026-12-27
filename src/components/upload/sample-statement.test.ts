import { expect, it } from "vitest";
import { summarizeSamplePeriod } from "./sample-statement";

it("확인한 기간 안의 결제와 환불을 나누고 제외한 거래를 센다", () => {
  expect(summarizeSamplePeriod("2026-11-01", "2026-11-30")).toEqual({
    count: 142,
    paid: 1_284_300,
    refunded: -50_000,
    excludedCount: 2,
    excludedAmount: 18_000,
  });
});

it("바꾼 기간 양 끝 날짜를 포함하고 이전 거래와 환불을 제외 내역에 반영한다", () => {
  expect(summarizeSamplePeriod("2026-11-01", "2026-11-02")).toEqual({
    count: 3,
    paid: 26_300,
    refunded: 0,
    excludedCount: 141,
    excludedAmount: 1_226_000,
  });
});

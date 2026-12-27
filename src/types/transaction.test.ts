import { describe, expect, it } from "vitest";
import { transactionSchema } from "./transaction";

const example = { occurredOn: "2024-02-29", merchant: "  지어낸 가게  ", amountKrw: 1200 };

describe("거래 항목", () => {
  it.each([-1200, 0, 1200])("원 단위 금액 %i와 윤년 날짜를 받고 가맹점 공백을 정리한다", (amountKrw) => {
    expect(transactionSchema.parse({ ...example, amountKrw })).toEqual({
      occurredOn: "2024-02-29",
      merchant: "지어낸 가게",
      amountKrw,
    });
  });
  it.each([
    { occurredOn: "2025-02-29" },
    { occurredOn: "2024-04-31" },
    { occurredOn: "2024-2-29" },
    { merchant: "  " },
    { merchant: "가".repeat(101) },
    { amountKrw: 1.25 },
    { holder: "예시" },
    { cardNumber: "가상 번호" },
  ])("잘못된 필드와 추가 개인정보를 거절한다 (%j)", (fields) => {
    expect(transactionSchema.safeParse({ ...example, ...fields }).success).toBe(false);
  });
});

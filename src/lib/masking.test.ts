import { describe, expect, it } from "vitest";
import { maskSensitiveNumbers, sanitizeTransaction } from "@/lib/masking";

// 번호는 모두 발급될 수 없는 값이다 (0으로 시작하는 카드, 010-0000, 00월 00일생).
const SENSITIVE: Record<string, string[]> = {
  카드번호: [
    "0000-1111-2222-3333",
    "0000 1111 2222 3333",
    "0000111122223333",
    "0000-111111-22222",
    "0000 - 1111 - 2222 - 3333",
    "００００－１１１１－２２２２－３３３３",
  ],
  "일부 가려진 카드번호": [
    "0000-****-****-3333",
    "0000-11**-****-3333",
    "0000 **** **** 3333",
    "000011******3333",
    "0000-XXXX-XXXX-3333",
    "0000xxxxxxxx3333",
    "0000-●●●●-●●●●-3333",
    "****-****-****-3333",
    "****3333",
  ],
  계좌번호: [
    "000-111-222222",
    "000000-11-222222",
    "0000-11-2222222",
    "000-1111-2222-33",
    "000 111 222222",
    "000000 11 222222",
    "000111222222",
    "0001112222",
    "000-***-222222",
  ],
  전화번호: [
    "010-0000-1234",
    "010 0000 1234",
    "010.0000.1234",
    "01000001234",
    "010-****-1234",
    "02-000-1234",
    "02 000 1234",
    "02)000-1234",
    "031-000-1234",
    "1500-0000",
    "000-1234",
  ],
  주민등록번호: [
    "000000-1234567",
    "000000 1234567",
    "0000001234567",
    "000000-1******",
    "000000-1",
  ],
};

describe("maskSensitiveNumbers", () => {
  for (const [label, numbers] of Object.entries(SENSITIVE)) {
    it.each(numbers)(`${label}를 가린다: %s`, (number) => {
      expect(maskSensitiveNumbers(number)).toBe("****");
      expect(maskSensitiveNumbers(`가상상점 ${number}`)).toBe("가상상점 ****");
      expect(maskSensitiveNumbers(`가상상점${number}입금`)).toBe("가상상점****입금");
    });
  }

  it.each([
    "GS25",
    "CU 강남2호점",
    "11번가",
    "이마트24 시청1호점",
    "세븐일레븐 7-11",
    "카페 1004",
    "통신요금 2026-01",
    "통신요금 202601",
    "가상카드 3333",
    "PAYPAL *FAKESHOP",
    "MAXX 123456",
    "****",
    "",
  ])("상호에 든 짧은 숫자는 남긴다: %s", (text) => {
    expect(maskSensitiveNumbers(text)).toBe(text);
  });

  it("번호 앞뒤에 붙은 상호의 숫자는 남긴다", () => {
    expect(maskSensitiveNumbers("GS25 010-0000-1234")).toBe("GS25 ****");
    expect(maskSensitiveNumbers("이마트24 0000-****-****-3333")).toBe("이마트24 ****");
    expect(maskSensitiveNumbers("010-0000-1234 2호점")).toBe("**** 2호점");
  });

  it("한 문장에 있는 여러 번호를 모두 가린다", () => {
    expect(maskSensitiveNumbers("연락처 010-0000-1234 계좌 000-111-222222")).toBe(
      "연락처 **** 계좌 ****",
    );
  });

  it("두 번 적용해도 결과가 같다", () => {
    for (const text of [
      ...Object.values(SENSITIVE).flat(),
      "123 02-000-1234",
      "900 12-345678 25",
      "0000-1111-2222-3333 25호점",
      "010-0000-1234, 000-111-222222",
    ]) {
      const once = maskSensitiveNumbers(text);
      expect(maskSensitiveNumbers(once), text).toBe(once);
    }
  });
});

it("보낼 거래에는 가린 가맹점과 날짜·금액만 남긴다", () => {
  const row = { occurredOn: "2026-03-01", merchant: "가상상점 0000-0000-0000-0000", amountKrw: 200, 이용자명: "가상이" };
  expect(sanitizeTransaction(row)).toEqual({ occurredOn: "2026-03-01", merchant: "가상상점 ****", amountKrw: 200 });
});

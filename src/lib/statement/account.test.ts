import { describe, expect, it } from "vitest";
import {
  ACCOUNT_SOURCE_PREFIX, CARD_BILL_LABEL, CASH_LABEL, TRANSFER_LABEL,
  cardIssuer, describeRefund, describeWithdrawal, isOpaqueAccountLabel, type AccountText,
} from "./account";

function entry(type: string, description = "", counterpart = ""): AccountText {
  return { type, description, counterpart };
}

describe("describeWithdrawal", () => {
  it.each([
    ["인터넷이체", "가상인", "가상인"],
    ["자동이체", "월세", "가상인"],
    ["자동이체", "가상인 월세", ""],
    ["자동이체", "가상가게", ""],
    ["모바일송금", "Zzuno Qqexa", "Zzuno Qqexa"],
    ["자동이체", "Zzuno Qqexa", ""],
    ["이체", "가상통신(가상인)", "가상인"],
    ["이체", "체크카드 결제 가상인", "가상인"],
    ["", "체크카드 가상인", ""],
    ["", "가상보험", ""],
    ["", "", ""],
    ["체크카드", "  ", ""],
    ["CMS", "가 상 인", ""],
    ["지로", "가상상대", ""],
    ["펌뱅킹", "가상인 000-111-222222", ""],
    ["펌뱅킹", "가상인 월세", ""],
    ["CMS", "Zzuno Qqexa", ""],
    ["자동이체", "가상통신 (가상인)", "가상인"],
    ["자동이체", "가상통신(가상인)", ""],
    ["자동이체", "가상통신 가상인", ""],
    ["자동이체", "가상인(관리비)", ""],
    ["자동이체", "가상보험 가 상 인", "가상인"],
  ])("상대가 노출될 수 있는 거래를 가린다 (%s, %s)", (type, description, counterpart) => {
    const result = describeWithdrawal(entry(type, description, counterpart), []);
    expect(result).toStrictEqual({ merchant: "계좌이체", excluded: null });
    expect(JSON.stringify(result)).not.toMatch(/가상인|Zzuno|000-111/);
  });

  it.each([
    ["카드대금", "", ""],
    ["자동이체", "카드 결제 대금", ""],
    ["", "신용카드 이용대금", ""],
    ["자동출금", "삼성카드 결제", ""],
    ["자동이체", "삼성카드 12월 결제대금", ""],
    ["결제대금", "", "ＫＢ국민 카드"],
    ["자동이체", "납부", "신한카드"],
    ["카드대금", "", "가상주"],
  ])("카드 대금은 본인 이체보다 먼저 제외한다 (%s, %s, %s)", (type, description, counterpart) => {
    expect(describeWithdrawal(entry(type, description, counterpart), ["가상주"]))
      .toStrictEqual({ merchant: "카드 대금", excluded: "card_bill" });
  });

  it.each([
    ["카드결제", "가상상점"],
    ["자동이체", "신한카드"],
    ["체크카드", "가상상점"],
    ["직불카드 결제", "가상상점"],
    ["체크카드 결제", "신한카드 가상상점"],
    ["체크카드", "체크카드 결제대금"],
  ])("가맹점 결제나 카드사 이름만으로 대금을 제외하지 않는다 (%s, %s)", (type, description) => {
    expect(describeWithdrawal(entry(type, description), []).excluded).toBeNull();
  });

  it("상대 이름과 예금주 중 하나가 공백과 문자 폭을 제외하고 같아야 본인 이체다", () => {
    const holders = ["", "가상주", "예시 Ｑ"] as const;
    const own = describeWithdrawal(entry("이체", "생활비", " 예 시Q "), holders);
    expect(own).toStrictEqual({ merchant: "계좌이체", excluded: "own_transfer" });
    expect(JSON.stringify(own)).not.toMatch(/예|생활비|가상주/);
    for (const other of ["가상주가게", "가상", "  "]) {
      expect(describeWithdrawal(entry("이체", "가상주", other), holders))
        .toStrictEqual({ merchant: "계좌이체", excluded: null });
    }
  });

  it("체크카드 상호에 예금주 이름이 있으면 가리되 본인 이체로 보지 않는다", () => {
    for (const name of ["가 상주", "가상카페(가상주)"]) {
      expect(describeWithdrawal(entry("체크카드", name), ["가상주"]))
        .toStrictEqual({ merchant: "계좌이체", excluded: null });
    }
  });

  it.each(["ＡＴＭ", "atm 출금", "CD 현금인출", "현금 인출"])("%s은 지점 정보를 남기지 않는다", (type) => {
    expect(describeWithdrawal(entry(type, "가상지점"), []))
      .toStrictEqual({ merchant: "현금 인출", excluded: null });
  });

  it.each([
    ["체크 카드 결제", " 가상카페 ", "", "가상카페"],
    ["체크카드", "빵집", "", "빵집"],
    ["직불카드", "가상상회", "", "가상상회"],
    ["체크카드", "체크카드", "가상상회", "가상상회"],
    ["공과금", "가상전기", "", "가상전기"],
    ["지로", "가상도시가스", "", "가상도시가스"],
    ["ＣＭＳ 출금", "가상교육센터", "", "가상교육센터"],
    ["펌뱅킹", "가상아파트관리비", "", "가상아파트관리비"],
    ["자동이체", "가상보험", "", "가상보험"],
    ["자동 이체", "", "가상통신", "가상통신"],
    ["자동이체", "주식회사 가상", "", "주식회사 가상"],
    ["자동이체", "가상보험(주)", "", "가상보험(주)"],
    ["자동이체", "㈜가상", "", "(주)가상"],
    ["체크카드", "가상점 000-111-222222 / 010-0000-1234", "", "가상점 **** / ****"],
  ])("결제가 확인되면 안전한 상호만 남긴다 (%s, %s)", (type, description, counterpart, merchant) => {
    expect(describeWithdrawal(entry(type, description, counterpart), []))
      .toStrictEqual({ merchant, excluded: null });
  });

  it("긴 번호를 가린 뒤 표시 이름이 100자를 넘으면 가린다", () => {
    const name = "가".repeat(96);
    expect(describeWithdrawal(entry("체크카드", name + "000-111-222222"), []).merchant)
      .toBe(name + "****");
    expect(describeWithdrawal(entry("체크카드", name + "가000-111-222222"), []).merchant)
      .toBe("계좌이체");
  });

  it.each([
    ["대출이자", "", "대출 이자"],
    ["출금", "이체 수수료", "이체 수수료"],
    ["세금", "", "세금"],
    ["이체", "가상인 대출이자", "계좌이체"],
    ["이체", "수수료 가상인", "계좌이체"],
    ["ATM이체", "가상인", "계좌이체"],
  ])("은행의 정해진 표현만 표시한다 (%s, %s)", (type, description, merchant) => {
    expect(describeWithdrawal(entry(type, description), [])).toStrictEqual({ merchant, excluded: null });
  });
});

describe("describeRefund", () => {
  it.each([
    ["체크 카드 취소", "가상카페", "", "가상카페"],
    ["체크카드 결제취소", "빵집", "", "빵집"],
    ["직불카드 환불", "", "가상점", "가상점"],
    ["체크카드", "취소 가상점", "", "가상점"],
    ["체크카드", "가상점 환불", "", "가상점"],
    ["체크카드", "가상점 (취소)", "", "가상점"],
    ["체크카드", "（환불） 가상점", "", "가상점"],
    ["체크카드", "가상점 승인 취소", "", "가상점"],
    ["체크카드", "결제 취소 가상상회", "", "가상상회"],
    ["체크카드 부분취소", "가상점 ０１０－００００－１２３４", "", "가상점 ****"],
    ["체크카드취소", "", "", "계좌이체"],
    ["체크카드환불", "가".repeat(101), "", "계좌이체"],
  ])("취소·환불이 분명한 %s 입금에서 표시 이름만 돌려준다 (%s)", (type, description, counterpart, name) => {
    expect(describeRefund(entry(type, description, counterpart))).toBe(name);
  });

  it.each([
    ["급여", "가상직장"],
    ["", "체크카드 취소 가상인"],
    ["타행입금", "체크카드 환불 가상인"],
    ["이체취소", "가상인"],
    ["카드환불", "가상점"],
    ["체크카드", "가상점"],
    ["체크카드", "취소예정"],
    ["체크카드", "취소 예정"],
    ["체크카드", "환불 불가"],
    ["체크카드", "미취소"],
    ["체크카드", "캐시백"],
  ])("일반 입금과 불명확한 취소는 무시한다 (%s, %s)", (type, description) => {
    expect(describeRefund(entry(type, description))).toBeNull();
  });
});

it("이체와 현금 인출은 AI 분류·탐지에서 빼고 이름 일부가 같은 상호는 유지한다", () => {
  expect([TRANSFER_LABEL, CASH_LABEL, "현금 인출기점", "가상계좌이체센터"].map(isOpaqueAccountLabel))
    .toEqual([true, true, false, false]);
  expect(CARD_BILL_LABEL).toBe("카드 대금");
  expect(ACCOUNT_SOURCE_PREFIX + "생활비").toBe("계좌 · 생활비");
});

it.each([
  ["자동이체", "신한카드 결제대금", "", "신한카드"],
  ["자동이체", "납부", "ＫＢ국민 카드", "KB국민카드"],
  ["자동이체", "신한카드", "", "신한카드"],
  ["CMS", "비씨카드(주)", "", "BC카드"],
  ["카드대금", "", "가상주", null],
  ["체크카드", "신한카드", "", null],
  ["체크카드 결제", "신한카드 가상상점", "", null],
  ["이체", "가상인", "신한카드 가상인", null],
  ["체크카드", "가상서점", "", null],
])("카드사로 나간 돈이면 카드사 이름만 알려준다 (%s, %s, %s)", (type, description, counterpart, issuer) => {
  expect(cardIssuer(entry(type, description, counterpart))).toBe(issuer);
});

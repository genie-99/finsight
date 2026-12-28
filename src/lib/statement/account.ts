import { maskSensitiveNumbers } from "../masking";
import { normalize } from "./columns";

export const TRANSFER_LABEL = "계좌이체";
export const CASH_LABEL = "현금 인출";
export const CARD_BILL_LABEL = "카드 대금";
export const ACCOUNT_SOURCE_PREFIX = "계좌 · ";

export type AccountExclusion = "card_bill" | "own_transfer";
export interface AccountText {
  type: string;
  description: string;
  counterpart: string;
}

/** AI 분류와 탐지에서 빼는 이름 */
export function isOpaqueAccountLabel(merchant: string): boolean {
  return merchant === TRANSFER_LABEL || merchant === CASH_LABEL;
}

const compact = (value: string) => normalize(value).replace(/\s/g, "");
const ISSUER = /(?:신한|삼성|현대|(?:KB)?국민|KB|우리|하나|롯데|비씨|BC|(?:NH)?농협|NH|씨티)카드/i;
const DEBIT = /^(?:체크|직불)카드(?:결제|승인|이용|사용|출금)?$/;
const CASH = /^(?:(?:ATM|CD)기?(?:현금)?(?:출금|인출)?|현금(?:출금|인출))$/i;
const PAYMENT = /^(?:공과금|지로|CMS|펌뱅킹)(?:자동)?(?:이체|납부|출금|결제)?$/i;
const AUTOMATIC = /^자동(?:이체|납부|출금)$/;
const COMPANY = /보험|통신|전기|전력|가스|관리비|수도요금|주식회사|\(주\)/;
const BANK_LABELS = new Map([
  ["대출이자", "대출 이자"], ["이자", "이자"],
  ["이체수수료", "이체 수수료"], ["수수료", "수수료"],
  ["세금", "세금"], ["국세", "국세"], ["지방세", "지방세"],
]);

function isCardBill(fields: string[]): boolean {
  if (fields.some((value) => /체크카드|직불카드|가맹점/.test(value))) return false;
  if (fields.some((value) => /카드(?:결제|이용|청구|사용)?대금/.test(value))) return true;
  return fields.some((value) => ISSUER.test(value)) && fields.some((value) =>
    /(?:결제|이용|청구|사용)대금/.test(value) || /^(?:자동)?(?:결제|납부|청구|대금)$/.test(value.replace(ISSUER, "")),
  );
}

const ISSUER_NAMES: [RegExp, string][] = [
  [/신한/, "신한카드"], [/삼성/, "삼성카드"], [/현대/, "현대카드"], [/국민|KB/i, "KB국민카드"], [/우리/, "우리카드"],
  [/하나/, "하나카드"], [/롯데/, "롯데카드"], [/비씨|BC/i, "BC카드"], [/농협|NH/i, "NH농협카드"], [/씨티/, "씨티카드"],
];

export function issuerIn(text: string): string | null {
  return ISSUER_NAMES.find(([pattern]) => pattern.test(text))?.[1] ?? null;
}

/** 카드사로 나간 출금이면 미리 정한 카드사 이름만 돌려준다. 원문은 돌려주지 않는다. */
export function cardIssuer({ type, description, counterpart }: AccountText): string | null {
  const fields = [type, description, counterpart].map(compact);
  if (DEBIT.test(fields[0])) return null;
  const bill = isCardBill(fields);
  for (const field of fields) {
    const match = ISSUER.exec(field)?.[0];
    if (match && (bill || field.replace(/\(주\)|주식회사/g, "") === match)) return issuerIn(match);
  }
  return null;
}

// 은행에 따라 내용에 거래 방식만 쓰고 상대 열에 가맹점을 적는다.
function paymentName({ type, description, counterpart }: AccountText): string {
  const key = compact(description);
  const methodOnly = !key || key === compact(type) || DEBIT.test(key) || PAYMENT.test(key) || AUTOMATIC.test(key);
  const name = normalize(methodOnly ? counterpart : description).replace(/\s+/g, " ");
  const other = compact(counterpart);
  if (other && other !== key && key.includes(other)) return TRANSFER_LABEL;
  const masked = maskSensitiveNumbers(name);
  return masked && masked.length <= 100 ? masked : TRANSFER_LABEL;
}

function ambiguousPayee(merchant: string, automatic: boolean): boolean {
  const key = compact(merchant).replace(/\*/g, "");
  // 상대 열이 없어도 월세 메모나 괄호 안의 이름, 업체명 뒤에 덧붙인 이름을 내보내지 않는다.
  if (/월세|[()[\]]/.test(key.replaceAll("(주)", ""))) return true;
  if (!COMPANY.test(key)) {
    return automatic || /^[가-힣]{2,4}$/.test(key) || /^\p{Script=Latin}+(?: \p{Script=Latin}+)+$/u.test(merchant);
  }
  const suffix = / ([가-힣]{2,4})$/.exec(merchant)?.[1];
  return !!suffix && !COMPANY.test(suffix) && !/^(?:주식회사|\(주\))/.test(key);
}

function withdrawalName(text: AccountText, type: string, holders: readonly string[]): string {
  const debit = DEBIT.test(type);
  const automatic = AUTOMATIC.test(type);
  if (!debit && !automatic && !PAYMENT.test(type)) {
    return BANK_LABELS.get(type) ?? BANK_LABELS.get(compact(text.description)) ?? TRANSFER_LABEL;
  }

  const merchant = paymentName(text);
  const key = compact(merchant);
  // 상호에 예금주 이름이 섞이면 표시만 가린다. 본인 이체 제외에는 정확한 일치가 필요하다.
  if (holders.some((holder) => key.includes(holder))) return TRANSFER_LABEL;
  if (!debit && ambiguousPayee(merchant, automatic)) return TRANSFER_LABEL;
  return merchant;
}

/** 출금 한 건의 표시 이름과 제외 이유만 반환한다. */
export function describeWithdrawal(
  text: AccountText, holders: readonly string[],
): { merchant: string; excluded: AccountExclusion | null } {
  const type = compact(text.type);
  const counterpart = compact(text.counterpart);
  if (isCardBill([type, compact(text.description), counterpart])) {
    return { merchant: CARD_BILL_LABEL, excluded: "card_bill" };
  }
  const names = holders.map(compact).filter(Boolean);
  if (names.includes(counterpart)) return { merchant: TRANSFER_LABEL, excluded: "own_transfer" };
  if (CASH.test(type)) return { merchant: CASH_LABEL, excluded: null };
  return { merchant: withdrawalName(text, type, names), excluded: null };
}

const DEBIT_REFUND = /^(?:체크|직불)카드(?:결제|승인)?(?:부분|전액)?(?:취소|환불)(?:입금)?$/;
const REFUND_STATUS = /(?:(?:결제|승인) ?)?(?:(?:부분|전액) ?)?(?:취소|환불)/.source;
const REFUND_PREFIX = new RegExp("^(?:(?:체크|직불) ?카드 ?)?" + REFUND_STATUS + "(?: |$)");
const REFUND_SUFFIX = new RegExp(" " + REFUND_STATUS + "$");
const REFUND_PARENS = /^\((?:취소|환불)\)|\((?:취소|환불)\)$/;

/** 체크카드 취소·환불이 분명한 입금만 지출에서 차감한다. */
export function describeRefund(text: AccountText): string | null {
  const type = compact(text.type);
  const description = normalize(text.description).replace(/\s+/g, " ");
  const merchant = description.replace(REFUND_PARENS, "").replace(REFUND_PREFIX, "").replace(REFUND_SUFFIX, "");
  // 메모의 취소 문구는 거래 방식으로 체크카드임이 확인된 경우에만 해석한다.
  if (!DEBIT_REFUND.test(type)) {
    if (!DEBIT.test(type) || merchant === description) return null;
    if (/(?:예정|불가|실패|요청|대기|처리중)/.test(compact(description))) return null;
  }
  return paymentName({ ...text, description: merchant });
}

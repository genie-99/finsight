import { maskSensitiveNumbers } from "../masking";
import { transactionSchema, type Transaction } from "../../types/transaction";
import { BILLING, isKrwHeader, normalize, type Header, type SheetRow, type StatementMapping } from "./columns";
import { LIMIT_MESSAGE } from "./read";

export type CancellationMode = "changed" | "separate";
export type StatementPeriod = { from: string; to: string };
export interface StatementPreview {
  transactions: Transaction[];
  errors: { row: number; reason: string }[];
  needsCancellationMode: boolean;
  billingAmountOnly: boolean;
  suggestedPeriod: StatementPeriod | null;
}

const DATE = /^(\d{4})\s*([./-])\s*(\d{1,2})\s*\2\s*(\d{1,2})\.?\s*(?:\([월화수목금토일]\))?(?:[T\s]+(?:오전|오후|AM|PM)?\s*(?:[01]?\d|2[0-3]):[0-5]\d(?::[0-5]\d)?)?$/i;
const COMPACT_DATE = /^(\d{4})()(\d{2})(\d{2})(?:\s*(?:[01]\d|2[0-3])[0-5]\d(?:[0-5]\d)?)?$/;

export function parseDate(value: string, excel1904?: boolean): string | null {
  const text = normalize(value);
  const match = DATE.exec(text) ?? COMPACT_DATE.exec(text);
  if (match) {
    const iso = `${match[1]}-${match[3].padStart(2, "0")}-${match[4].padStart(2, "0")}`;
    return transactionSchema.shape.occurredOn.safeParse(iso).success ? iso : null;
  }
  // 시리얼 날짜는 엑셀 안에서만 해석한다. 1900년 체계의 60은 존재하지 않는 2월 29일이다.
  if (excel1904 === undefined || !/^\d{1,7}(?:\.\d+)?$/.test(text)) return null;
  const days = Math.floor(Number(text));
  if (days > 2_958_465 || (!excel1904 && (days === 0 || days === 60))) return null;
  const epoch = excel1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, days < 60 ? 31 : 30);
  const date = new Date(epoch + days * 86400000).toISOString().split("T")[0];
  return transactionSchema.shape.occurredOn.safeParse(date).success ? date : null;
}

function parseAmount(value: string): number | null {
  const text = normalize(value).replace(/−/g, "-");
  const parentheses = /^\((.+)\)$/.exec(text);
  // 통화 기호와 단위는 가장자리에만 허용한다. 값 한가운데의 '원'이나 잘못 찍은 쉼표는 오류다.
  const match = /^([+-]?)\s*(?:₩|\\|KRW)?\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.0+)?\s*(?:원|KRW)?$/i.exec(parentheses?.[1] ?? text);
  if (!match || (parentheses && match[1])) return null;
  const amount = Number(match[2].replaceAll(",", ""));
  if (!Number.isSafeInteger(amount)) return null;
  return parentheses || match[1] === "-" ? -amount : amount;
}

const blank = (value: string) => !value || value === "-";
const cell = (cells: string[], index: number | null) => index === null ? "" : cells[index] ?? "";
const TOTAL = /^(?:(?:총|일|월|일별|월별|이용|승인)?(?:합계|소계|총계|누계)(?:금액|액)?|계)$/;
const isTotal = (value: string) => TOTAL.test(normalize(value).replace(/[\s[\]()*:<>]/g, ""));

export function declaredPeriod(rows: SheetRow[], headerRow: number): StatementPeriod | null {
  for (const row of rows) {
    if (row.number >= headerRow) break;
    const text = row.cells.join(" ");
    if (!/(이용|명세서|조회|대상|사용|승인|거래)\s*기간/.test(text)) continue;
    const dates = text.match(/\d{4}(?:[-./]\d{1,2}[-./]\d{1,2}|\d{4})/g) ?? [];
    const [from, to] = dates.map((date) => parseDate(date));
    if (from && to && from <= to) return { from, to };
  }
  return null;
}

const ambiguous = Symbol("ambiguous");
const BAD_AMOUNT = "원화 이용금액을 확인해 주세요.";
const BAD_REFUND = "취소금액을 확인해 주세요.";
const BAD_DATE = "거래 날짜를 확인해 주세요.";

function readAmount(amountText: string, refundText: string, status: string, hasRefundDate: boolean,
  cancelFlag: boolean, mode?: CancellationMode) {
  const amount = parseAmount(amountText);
  const refund = blank(refundText) ? 0 : parseAmount(refundText);
  if (refund === null) return BAD_REFUND;
  const refundSize = Math.abs(refund);
  const partial = /부분(승인)?(취소|환불)|partialrefund/i.test(status);
  const canceled = partial || /^(?:(?:승인|전액|전체|매출)?(?:취소|환불)(?:완료|전표|매출)?|Y|O|○|refund|cancelled|canceled)$/i.test(status) ||
    (cancelFlag && status === "1");
  if (cancelFlag && !canceled && !/^(?:N|X|0|-|정상|승인|미취소|취소아님|해당없음)?$/i.test(status)) return BAD_REFUND;
  if (amount === null) {
    if (blank(amountText) && refundSize) return { amountKrw: -refundSize, slip: true };
    return BAD_AMOUNT;
  }
  // 음수 전표와 승인금액 없이 취소액만 기록한 전표에는 별도의 승인이 있다.
  if (amount < 0) return { amountKrw: -(refundSize || Math.abs(amount)), slip: true };
  if (amount === 0 && refundSize) return { amountKrw: -refundSize, slip: true };
  if (partial && !refundSize) return BAD_REFUND;
  if (!canceled && !refundSize && !hasRefundDate) {
    return amount ? { amountKrw: amount, slip: false } : BAD_AMOUNT;
  }
  if (amount === 0 && !refundSize) return { amountKrw: 0, slip: false };
  if (!mode) return ambiguous;
  if (mode === "separate") return { amountKrw: -(refundSize || amount), slip: true };
  if (refundSize > amount) return BAD_REFUND;
  return { amountKrw: refundSize ? amount - refundSize : 0, slip: false };
}

interface InputRow extends SheetRow {
  extraCells: boolean;
  total: boolean;
}

function sanitizeCell(text: string, names: string[]) {
  let value = text;
  for (const name of names) value = value.replaceAll(name, "****");
  return value;
}

/** 사용자 확인 동안에도 원본 행, 이름·카드번호 열, 파일명, 시트명을 보관하지 않는다. */
export function prepareRows(rows: SheetRow[], header: Header) {
  const selected = header.selectable.map((column) => column.index);
  const controls = [header.status, header.refundDate, header.refund, header.currency];
  const retained = [...selected, ...controls.filter((i): i is number => i !== null)];
  const body: InputRow[] = [];
  const knownNames = new Set<string>();
  for (const row of rows) {
    if (row.number < header.row.number) {
      const match = row.cells.join(" ").match(/(?:회원명|성명|이용자명|고객명|카드명의자)\s*[:：]?\s*([가-힣]{2,5})(?:\s|$)/);
      if (match) knownNames.add(match[1]);
    } else if (row.number > header.row.number) {
      for (const i of header.names) {
        const name = normalize(row.cells[i] ?? "");
        if (name.length > 1) knownNames.add(name);
      }
    }
  }
  const names = [...knownNames].sort((a, b) => b.length - a.length);
  for (const row of rows) {
    if (row.number <= header.row.number) continue;
    const cells: string[] = [];
    for (const i of retained) cells[i] = sanitizeCell(normalize(row.cells[i] ?? ""), names);
    body.push({
      number: row.number, cells, numeric: row.numeric, invalid: row.invalid,
      ambiguousLayout: row.ambiguousLayout,
      extraCells: row.cells.slice(header.row.cells.length).some(Boolean),
      total: row.cells.some(isTotal),
    });
  }
  return { body, declared: declaredPeriod(rows, header.row.number) };
}

export function previewRows(
  prepared: ReturnType<typeof prepareRows>, header: Header, mapping: StatementMapping,
  excel1904?: boolean, mode?: CancellationMode,
): StatementPreview {
  const chosen = [mapping.date, mapping.merchant, mapping.amount];
  const valid = new Set(header.selectable.map((col) => col.index));
  if (new Set(chosen).size !== 3 || chosen.some((i) => i === null || !valid.has(i))) {
    throw new Error("날짜, 가맹점, 원화 이용금액에 서로 다른 열을 선택해 주세요.");
  }

  const result: StatementPreview = {
    transactions: [], errors: [], needsCancellationMode: false, suggestedPeriod: null,
    billingAmountOnly: BILLING.test(normalize(cell(header.row.cells, mapping.amount)).replace(/\s|\([^)]*\)/g, "")),
  };
  const won = isKrwHeader(cell(header.row.cells, mapping.amount));
  const cancelFlag = /취소\s*(여부|구분|유무|상태)/.test(cell(header.row.cells, header.status));
  let candidates = 0;
  let inferred: StatementPeriod | null = null;
  for (const row of prepared.body) {
    const value = (i: number | null) => cell(row.cells, i);
    const dateText = value(mapping.date);
    const merchantText = value(mapping.merchant);
    const isHeader = chosen.every((i) => value(i) === normalize(cell(header.row.cells, i)));
    if (isHeader || isTotal(dateText) || isTotal(merchantText) || (!dateText && row.total)) continue;
    if (++candidates > 5000) throw new Error(LIMIT_MESSAGE);
    if (row.ambiguousLayout) {
      result.errors.push({ row: row.number, reason: "PDF에서 글자가 걸쳐 있는 열을 확인해 주세요." });
      continue;
    }
    const refundDate = value(header.refundDate);
    const hasRefundDate = !blank(refundDate);
    const amount = readAmount(value(mapping.amount), value(header.refund), value(header.status).replace(/\s/g, ""), hasRefundDate, cancelFlag, mode);
    const dateIndex = typeof amount === "object" && amount.slip && hasRefundDate ? header.refundDate : mapping.date;
    const date = parseDate(value(dateIndex), dateIndex !== null && row.numeric?.has(dateIndex) ? excel1904 : undefined);
    if (date) {
      if (!inferred) inferred = { from: date, to: date };
      if (date < inferred.from) inferred.from = date;
      if (date > inferred.to) inferred.to = date;
    }
    const error = (reason: string) => result.errors.push({ row: row.number, reason });
    const currency = value(header.currency);
    if (row.extraCells) error("열 개수가 맞지 않아요. 금액의 쉼표와 구분자를 확인해 주세요.");
    else if (row.invalid && [...chosen, header.refundDate, header.refund, header.status, header.currency].some((i) => i !== null && row.invalid!.has(i))) error("원본 엑셀 셀의 오류를 확인해 주세요.");
    else if (!won && !blank(currency) && !/^(KRW|원|원화|대한민국원|₩)$/i.test(currency)) error(BAD_AMOUNT);
    else if (!date) error(BAD_DATE);
    else if (!merchantText || merchantText.length > 200) error("가맹점 이름을 확인해 주세요.");
    else if (typeof amount === "string") error(amount);
    else if (amount === ambiguous) result.needsCancellationMode = true;
    else {
      const merchant = maskSensitiveNumbers(merchantText);
      if (!transactionSchema.shape.merchant.safeParse(merchant).success) error("가맹점 이름을 확인해 주세요.");
      else result.transactions.push({ occurredOn: date, merchant, amountKrw: amount.amountKrw });
    }
  }
  result.suggestedPeriod = prepared.declared ?? inferred;
  return result;
}

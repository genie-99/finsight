import { maskSensitiveNumbers } from "../masking";
import { transactionSchema, type Transaction } from "../../types/transaction";
import {
  cardIssuer, describeRefund, describeWithdrawal, TRANSFER_LABEL, type AccountExclusion, type AccountText,
} from "./account";
import { BILLING, isKrwHeader, normalize, type AccountColumns, type Header, type SheetRow, type StatementMapping } from "./columns";
import { LIMIT_MESSAGE } from "./read";

export type CancellationMode = "changed" | "separate";
export type StatementPeriod = { from: string; to: string };
export interface StatementPreview {
  transactions: Transaction[];
  errors: { row: number; reason: string }[];
  needsCancellationMode: boolean;
  billingAmountOnly: boolean;
  suggestedPeriod: StatementPeriod | null;
  /** 카드 파일이면 null이다. transactions에는 기본으로 포함하는 거래만 담는다. */
  account: {
    entries: { row: number; transaction: Transaction; excluded: AccountExclusion | null; issuer?: string }[];
    depositCount: number;
  } | null;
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
    transactions: [], errors: [], needsCancellationMode: false, suggestedPeriod: null, account: null,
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

const HOLDER = /(?:예금주|계좌주|명의인|성명|고객명|회원명)(?:명)?\s*[:：]?\s*([가-힣]{2,5}|[a-z]+(?: [a-z]+){0,3})(?=[\s,(]|$)/gi;
const CARRIED = /^(?:(?:전월|전일|전기|차기)?이월(?:금액|잔액|금)?|(?:기초|전일|전월|최종)잔액)$/;
const UNKNOWN_DIRECTION = "입금과 출금을 구분할 수 없어요.";

function accountHolders(rows: SheetRow[], headerRow: number): string[] {
  const names = new Set<string>();
  for (const row of rows) {
    if (row.number >= headerRow) break;
    for (const match of row.cells.map(normalize).join(" ").matchAll(HOLDER)) {
      const name = match[1].replace(/(?:고객)?님$/, "");
      if (name.length > 1) names.add(name);
    }
  }
  return [...names];
}

/** 출금은 양수, 입금은 음수다. 방향을 알 수 없거나 값이 잘못되면 이유를 돌려준다. */
function accountAmount(cells: string[], columns: AccountColumns, signedFile: boolean): number | string {
  const read = (index: number | null) => {
    const text = normalize(cell(cells, index));
    return blank(text) ? 0 : parseAmount(text);
  };
  if (columns.signed === null) {
    const withdrawal = read(columns.withdrawal);
    const deposit = read(columns.deposit);
    if (withdrawal === null || deposit === null || withdrawal < 0 || deposit < 0) return "입출금액을 확인해 주세요.";
    if (withdrawal && deposit) return UNKNOWN_DIRECTION;
    return withdrawal || -deposit;
  }
  const amount = read(columns.signed);
  if (amount === null) return "거래금액을 확인해 주세요.";
  if (!amount) return 0;
  const words = [columns.direction, columns.type].map((i) => normalize(cell(cells, i)).replace(/\s/g, ""));
  // 취소나 정정은 원래 방향의 반대일 수 있어 이름만으로 정하지 않는다.
  const word = words.find((value) => /^(?:출금|입금|지급|인출)/.test(value) && !/취소|정정/.test(value));
  const outgoing = word === undefined ? null : !word.startsWith("입금");
  if (signedFile) {
    if (outgoing !== null && outgoing !== amount < 0) return UNKNOWN_DIRECTION;
    return -amount;
  }
  if (outgoing === null) return UNKNOWN_DIRECTION;
  return outgoing ? amount : -amount;
}

/** 원문 이름·거래 방식·잔액은 이 함수 안에서만 쓰고, 가린 거래만 돌려준다. */
export function readAccountRows(
  rows: SheetRow[], header: Header, columns: AccountColumns, excel1904?: boolean,
): StatementPreview {
  const holders = accountHolders(rows, header.row.number);
  const dateIndex = header.mapping.date;
  const amounts = [columns.withdrawal, columns.deposit, columns.signed];
  const used = [dateIndex, columns.type, columns.description, columns.counterpart, columns.direction, ...amounts, header.currency]
    .filter((i): i is number => i !== null);
  const body = rows.filter((row) => row.number > header.row.number);
  const signedFile = columns.signed !== null && body.some((row) => {
    const text = normalize(cell(row.cells, columns.signed));
    return text.startsWith("+") || (parseAmount(text) ?? 0) < 0;
  });

  const account: NonNullable<StatementPreview["account"]> = { entries: [], depositCount: 0 };
  const errors: StatementPreview["errors"] = [];
  let inferred: StatementPeriod | null = null;
  let candidates = 0;
  let directed = 0;
  for (const row of body) {
    const value = (i: number | null) => normalize(cell(row.cells, i));
    const error = (reason: string) => errors.push({ row: row.number, reason });
    if (row.ambiguousLayout) {
      if (++candidates > 5000) throw new Error(LIMIT_MESSAGE);
      directed++;
      error("PDF에서 글자가 걸쳐 있는 열을 확인해 주세요.");
      continue;
    }
    if (used.every((i) => value(i) === normalize(cell(header.row.cells, i)))) continue;
    const dateText = value(dateIndex);
    const labels = [dateText, value(columns.type), value(columns.description)];
    if (labels.some((text) => isTotal(text) || CARRIED.test(text.replace(/\s/g, ""))) ||
        (!dateText && row.cells.some((text) => text && isTotal(text)))) continue;
    // 표 아래의 안내문과 다음 줄로 넘어간 내용에는 금액이 없다.
    if (amounts.every((i) => blank(value(i)))) continue;

    const amount = accountAmount(row.cells, columns, signedFile);
    if (amount === 0) continue;
    if (++candidates > 5000) throw new Error(LIMIT_MESSAGE);
    if (amount !== UNKNOWN_DIRECTION) directed++;
    const date = parseDate(dateText, dateIndex !== null && row.numeric?.has(dateIndex) ? excel1904 : undefined);
    if (date) {
      if (!inferred) inferred = { from: date, to: date };
      if (date < inferred.from) inferred.from = date;
      if (date > inferred.to) inferred.to = date;
    }
    if (row.cells.slice(header.row.cells.length).some(Boolean)) {
      error("열 개수가 맞지 않아요. 금액의 쉼표와 구분자를 확인해 주세요.");
      continue;
    }
    if (row.invalid && used.some((i) => row.invalid!.has(i))) {
      error("원본 엑셀 셀의 오류를 확인해 주세요.");
      continue;
    }
    if (typeof amount === "string") {
      error(amount);
      continue;
    }
    const text: AccountText = {
      type: value(columns.type), description: value(columns.description), counterpart: value(columns.counterpart),
    };
    let result: ReturnType<typeof describeWithdrawal>;
    if (amount > 0) result = describeWithdrawal(text, holders);
    else {
      const refund = describeRefund(text);
      if (refund === null) {
        account.depositCount++;
        continue;
      }
      // 환불 가맹점에도 체크카드 결제와 같은 예금주 이름 규칙을 적용한다.
      result = refund === TRANSFER_LABEL ? { merchant: refund, excluded: null }
        : describeWithdrawal({ type: "체크카드", description: refund, counterpart: "" }, holders);
    }
    const currency = value(header.currency);
    if (!blank(currency) && !/^(KRW|원|원화|대한민국원|₩)$/i.test(currency)) error("원화 거래금액을 확인해 주세요.");
    else if (!date) error(BAD_DATE);
    else {
      // 카드사 이름은 확인 화면의 안내에만 쓴다. 거래에는 넣지 않는다.
      const issuer = amount > 0 ? cardIssuer(text) : null;
      account.entries.push({
        row: row.number, excluded: result.excluded, ...(issuer && { issuer }),
        transaction: { occurredOn: date, merchant: result.merchant, amountKrw: amount },
      });
    }
  }
  if (candidates && !directed) {
    throw new Error("입금과 출금을 구분할 수 없어요. 입금액과 출금액이 따로 표시된 명세서를 올려주세요.");
  }
  return {
    transactions: account.entries.filter((entry) => !entry.excluded).map((entry) => entry.transaction),
    errors, needsCancellationMode: false, billingAmountOnly: false,
    suggestedPeriod: declaredPeriod(rows, header.row.number) ?? inferred, account,
  };
}

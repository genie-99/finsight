export interface StatementMapping {
  date: number | null;
  merchant: number | null;
  amount: number | null;
}

export interface SheetRow {
  number: number;
  cells: string[];
  numeric?: Set<number>;
  invalid?: Set<number>;
  ambiguousLayout?: boolean;
}

export const HEADER_SEARCH_ROWS = 50;
export const normalize = (text: string) => text.normalize("NFKC").trim();
const compact = (text: string) => normalize(text).replace(/\s/g, "");
const headerKey = (text: string) => compact(text).replace(/\([^)]*\)/g, "");

const DATE = [
  /^(이용|사용|승인|거래|매출|구매)(일|일자|일시|날짜|년월일)$/,
  /^(날짜|일자|일시|transactiondate|date)$/i,
];
const MERCHANT = [
  /^(이용|사용|국내)?가맹점(명|이름)?$/,
  /^(이용|사용|결제)(하신)?(곳|처|장소)$/,
  /^(상호명?|이용내역|사용내용|merchant(name)?)$/i,
];
export const BILLING = /^(이번달|당월|원화)?(청구|결제예정|결제)(금액|액)$/;
const AMOUNT = [
  /^(원화|국내|해외)?(이용|승인|매출|거래|사용)(원화)?(금액|액)(원화|KRW)?$/i,
  /^(원화)?(금액|amount(krw)?)$/i,
  BILLING,
];
const ACCOUNT = /잔액|^(입금|출금|인출|찾으신|맡기신|지급)(액|금액)?$|입[·/출]?출금|입금[·/ㆍ]?출금|^(withdrawal|deposit|balance)$/i;
const PERSON = /고객|회원|이용자|사용자|소유자|소지자|명의|성명|^(이름|성함|영문명|한글명|name)$|cardholder|customer|fullname|username|holdername/i;
const PRIVATE = /번호|카드명|본인가족|계좌|주소|연락처|전화|휴대폰|생년|이메일|메일|주민|소득공제|비밀번호|식별|메모|비고|개인|수취인|보낸분|받는분|명의|card|account|phone|mobile|email|address|memo|password|ssn/i;
const FOREIGN = /외화|현지|달러|USD|EUR|JPY|CNY|GBP|HKD|AUD|CAD|\$|€|¥/i;
const STATUS = [/취소(상태|여부|구분|유무)$/, /상태$/, /^승인구분$/, /^(거래|이용|매출|매입)?(구분|유형|종류)$/];
const REFUND = [/^(부분)?(취소|환불)(원화)?(금액|액)$/];
const REFUND_DATE = [/^(취소|환불)(일|일시|일자|날짜)$/];
const CURRENCY = [/^(거래|이용|현지|사용|결제)?통화(코드|명)?$|^currency(code)?$/i];
export const isKrwHeader = (label: string) => /원화|KRW|[（(]원[）)]/i.test(compact(label));

function matchIndex(keys: string[], patterns: RegExp[]): number | null {
  for (const pattern of patterns) {
    const index = keys.findIndex((key) => pattern.test(key));
    if (index !== -1) return index;
  }
  return null;
}

function foreignAmount(label: string) {
  return FOREIGN.test(label) || (/해외/.test(label) && !/원화|KRW|\(원\)/i.test(label));
}

function inspectHeader(row: SheetRow) {
  const labels = row.cells.map(compact);
  const keys = labels.map((text) => foreignAmount(text) ? "" : headerKey(text));
  const wonKeys = keys.map((key, index) => isKrwHeader(labels[index]) ? key : "");
  const spending = AMOUNT.slice(0, -1);
  const mapping: StatementMapping = {
    date: matchIndex(keys, DATE),
    merchant: matchIndex(keys, MERCHANT),
    amount: matchIndex(wonKeys, spending) ?? matchIndex(keys, AMOUNT),
  };
  const status = matchIndex(keys, STATUS);
  const refund = matchIndex(keys, REFUND);
  const refundDate = matchIndex(keys, REFUND_DATE);
  const currency = matchIndex(labels.map(headerKey), CURRENCY);
  const names = labels.flatMap((label, index) => PERSON.test(headerKey(label)) ? [index] : []);
  const selectable = labels.flatMap((label, index) => {
    if (!label || label.length > 80 || names.includes(index) || PRIVATE.test(label) ||
        foreignAmount(label) || [status, refund, refundDate, currency].includes(index)) return [];
    return [{ index, label: normalize(row.cells[index]) }];
  });
  const account = keys.some((key) => ACCOUNT.test(key));
  const matches = Object.values(mapping).filter((value) => value !== null).length;
  return { row, mapping, selectable, names, status, refund, refundDate, currency, account, matches };
}

export type Header = ReturnType<typeof inspectHeader>;

export function findHeader(rows: SheetRow[]): Header | null {
  let best: Header | null = null;
  for (const [index, row] of rows.slice(0, HEADER_SEARCH_ROWS).entries()) {
    const values = row.cells.filter(Boolean);
    // 값만 있는 첫 거래나 한두 칸짜리 안내 문장을 제목으로 내보내지 않는다.
    if (values.length < 2 || values.some((value) => /\d{3,}|^[-+₩\d,.]+$/.test(value))) continue;
    const candidate = inspectHeader(row);
    if (candidate.account || candidate.matches === 3) return candidate;
    if (values.length < 3) continue;
    const next = rows.slice(index + 1).find((row) => row.cells.some(Boolean));
    if (!candidate.matches && (!next || !next.cells.some((value) => /\d/.test(value)))) continue;
    if (!best || candidate.matches > best.matches) best = candidate;
  }
  return best;
}

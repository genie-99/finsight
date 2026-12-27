import { analysisRequestSchema, type AnalysisRequest } from "../../types/api";
import { maskSensitiveNumbers } from "../masking";
import { ACCOUNT_SOURCE_PREFIX } from "./account";
import { readTable } from "./read";
import { prepareRows, previewRows, readAccountRows, type CancellationMode, type StatementPeriod, type StatementPreview } from "./rows";
import type { StatementMapping } from "./columns";

export { MAX_FILE_BYTES } from "./read";
export { ACCOUNT_SOURCE_PREFIX } from "./account";
export type { AccountExclusion } from "./account";
export type { StatementMapping } from "./columns";
export type { CancellationMode, StatementPeriod, StatementPreview } from "./rows";

export interface StatementFile {
  kind: "card" | "account";
  /** 계좌는 자동으로 찾은 열만 쓰므로 비어 있다. */
  columns: { index: number; label: string }[];
  mapping: StatementMapping;
  preview(mapping: StatementMapping, mode?: CancellationMode): StatementPreview;
}

export async function readStatement(bytes: Uint8Array, filename: string, password?: string): Promise<StatementFile> {
  const { rows, header, excel1904 } = await readTable(bytes, filename, password);
  if (header.account) {
    // 원문을 붙잡지 않도록 가린 결과를 먼저 만들고, 어떤 열을 넘겨받아도 같은 결과를 쓴다.
    const preview = readAccountRows(rows, header, header.account, excel1904);
    return { kind: "account", columns: [], mapping: { date: null, merchant: null, amount: null }, preview: () => preview };
  }
  const prepared = prepareRows(rows, header);
  return {
    kind: "card",
    columns: header.selectable.map(({ index, label }) => ({ index, label: maskSensitiveNumbers(label) })),
    mapping: { ...header.mapping },
    preview: (mapping, mode) => previewRows(prepared, header, mapping, excel1904, mode),
  };
}

const ACCOUNT_PREFIX = /^계좌\s*·\s*/;

function sourceName(input: string, account: boolean) {
  const alias = maskSensitiveNumbers(input).trim();
  if (!account) {
    if (ACCOUNT_PREFIX.test(alias)) throw new Error("카드 별칭은 ‘계좌 ·’로 시작할 수 없어요. 다른 별칭을 적어 주세요.");
    return alias;
  }
  const name = alias.replace(ACCOUNT_PREFIX, "");
  if (!name) throw new Error("계좌 별칭을 적어 주세요.");
  const source = ACCOUNT_SOURCE_PREFIX + name;
  if (source.length > 30) throw new Error("계좌 별칭은 앞에 붙는 ‘계좌 · ’를 포함해 30자까지 쓸 수 있어요.");
  return source;
}

/** excludedRows를 생략하면 카드 대금과 본인 이체의 기본 제외를 따른다. */
export function confirmStatement(preview: StatementPreview, source: string, period: StatementPeriod,
  excludedRows?: ReadonlySet<number>) {
  if (preview.needsCancellationMode) throw new Error("취소가 원래 행에 표시되는지 별도 전표인지 선택해 주세요.");
  const transactions = [];
  let excludedCount = 0;
  let excludedAmount = 0;
  const selected = preview.account && excludedRows
    ? preview.account.entries.filter((entry) => !excludedRows.has(entry.row)).map((entry) => entry.transaction)
    : preview.transactions;
  for (const tx of selected) {
    if (tx.occurredOn >= period.from && tx.occurredOn <= period.to) transactions.push(tx);
    else {
      excludedCount++;
      excludedAmount += tx.amountKrw;
    }
  }
  const candidate: AnalysisRequest = {
    source: sourceName(source, preview.account !== null), period, unreadRowCount: preview.errors.length, transactions,
  };
  const parsed = analysisRequestSchema.safeParse(candidate);
  if (!parsed.success) throw new Error((preview.account ? "계좌" : "카드") + " 별칭과 기간을 확인해 주세요. 기간 안에 읽은 거래가 한 건 이상 있어야 해요.");
  return { request: parsed.data, excludedCount, excludedAmount };
}

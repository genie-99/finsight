import { analysisRequestSchema, type AnalysisRequest } from "../../types/api";
import { maskSensitiveNumbers } from "../masking";
import { readTable } from "./read";
import { prepareRows, previewRows, type CancellationMode, type StatementPeriod, type StatementPreview } from "./rows";
import type { StatementMapping } from "./columns";

export { MAX_FILE_BYTES } from "./read";
export type { StatementMapping } from "./columns";
export type { CancellationMode, StatementPeriod, StatementPreview } from "./rows";

export interface StatementFile {
  columns: { index: number; label: string }[];
  mapping: StatementMapping;
  preview(mapping: StatementMapping, mode?: CancellationMode): StatementPreview;
}

export async function readStatement(bytes: Uint8Array, filename: string, password?: string): Promise<StatementFile> {
  const { rows, header, excel1904 } = await readTable(bytes, filename, password);
  const prepared = prepareRows(rows, header);
  return {
    columns: header.selectable.map(({ index, label }) => ({ index, label: maskSensitiveNumbers(label) })),
    mapping: { ...header.mapping },
    preview: (mapping, mode) => previewRows(prepared, header, mapping, excel1904, mode),
  };
}

export function confirmStatement(preview: StatementPreview, source: string, period: StatementPeriod) {
  if (preview.needsCancellationMode) throw new Error("취소가 원래 행에 표시되는지 별도 전표인지 선택해 주세요.");
  const transactions = [];
  let excludedCount = 0;
  let excludedAmount = 0;
  for (const tx of preview.transactions) {
    if (tx.occurredOn >= period.from && tx.occurredOn <= period.to) transactions.push(tx);
    else {
      excludedCount++;
      excludedAmount += tx.amountKrw;
    }
  }
  const candidate: AnalysisRequest = {
    source: maskSensitiveNumbers(source), period, unreadRowCount: preview.errors.length, transactions,
  };
  const parsed = analysisRequestSchema.safeParse(candidate);
  if (!parsed.success) throw new Error("카드 별칭과 기간을 확인해 주세요. 기간 안에 읽은 거래가 한 건 이상 있어야 해요.");
  return { request: parsed.data, excludedCount, excludedAmount };
}

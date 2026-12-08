import { readFile, stat } from "node:fs/promises";
import { basename } from "node:path";
import { parseArgs } from "node:util";
import { formatKrw } from "../src/lib/format";
import { confirmStatement, readStatement } from "../src/lib/statement";

async function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      from: { type: "string" }, to: { type: "string" }, cancel: { type: "string" },
      date: { type: "string" }, merchant: { type: "string" }, amount: { type: "string" },
    },
  });
  if (positionals.length !== 1) return false;
  const path = positionals[0];
  const info = await stat(path);
  if (!info.isFile() || info.size > 10 * 1024 * 1024) return false;
  const statement = await readStatement(await readFile(path), basename(path));
  const mapping = { ...statement.mapping };
  for (const key of ["date", "merchant", "amount"] as const) {
    const option = values[key];
    if (option === undefined) continue;
    const index = Number(option) - 1;
    if (!Number.isInteger(index) || !statement.columns.some(column => column.index === index)) return false;
    mapping[key] = index;
  }
  const mode = values.cancel;
  if (mode !== undefined && mode !== "changed" && mode !== "separate") return false;
  if (Object.values(mapping).some(index => index === null)) {
    process.stderr.write("날짜·가맹점·금액 열 번호를 --date, --merchant, --amount로 지정해 주세요. 첫 열은 1입니다.\n");
    return false;
  }
  const preview = statement.preview(mapping, mode);
  if (preview.needsCancellationMode) {
    process.stderr.write("취소가 승인 행에 반영되면 --cancel changed, 별도 행이면 --cancel separate를 지정해 주세요.\n");
    return false;
  }
  if (!preview.suggestedPeriod) return false;
  const period = { from: values.from ?? preview.suggestedPeriod.from, to: values.to ?? preview.suggestedPeriod.to };
  const { request, excludedCount, excludedAmount } = confirmStatement(preview, "로컬 확인", period);
  const total = request.transactions.reduce((sum, row) => sum + BigInt(row.amountKrw), 0n);
  process.stdout.write(`${period.from} ~ ${period.to}\n거래 ${request.transactions.length}건 · 순지출 ${total.toLocaleString("ko-KR")}원\n기간 밖 ${excludedCount}건 (${formatKrw(excludedAmount)}) · 읽기 오류 ${preview.errors.length}건\n`);
  if (preview.billingAmountOnly) process.stdout.write("청구금액을 기준으로 계산했어요.\n");
  return true;
}
main().catch(() => false).then(ok => {
  if (!ok) {
    process.stderr.write("검사를 마치지 못했어요. 파일 형식, 열 번호, 기간을 확인해 주세요.\n");
    process.exitCode = 1;
  }
});

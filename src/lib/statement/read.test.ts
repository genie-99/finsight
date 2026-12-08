import { expect, it } from "vitest";
import { readStatement } from "./index";
import * as XLSX from "xlsx";

it.each(["xlsx", "biff8"] as const)("첫 거래 시트의 날짜와 실제 엑셀 행 번호를 읽는다 (%s)", async (bookType) => {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["가상 표지"]]), "안내");
  const ws = XLSX.utils.aoa_to_sheet([
    [], [], ["이용일", "가맹점", "이용금액"],
    [46266, "가상식당", 1400], [], ["깨진날짜", "가상공방", 200],
  ]);
  XLSX.utils.book_append_sheet(wb, ws, "이용");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["이용일", "가맹점", "이용금액"], ["2026-01-02", "가상다른가게", 300]]), "이용2");
  const data = new Uint8Array(XLSX.write(wb, { type: "array", bookType }));
  const statement = await readStatement(data, bookType === "biff8" ? "가상.xls" : "가상.xlsx");
  const preview = statement.preview(statement.mapping);
  expect(preview.transactions).toEqual([{ occurredOn: "2026-09-01", merchant: "가상식당", amountKrw: 1400 }]);
  expect(preview.errors.map((e) => e.row)).toEqual([6]);
});
it("HTML 표를 담은 .xls의 텍스트 값만 읽는다", async () => {
  const markup = "<html><body><table><tr><td>이용일</td><td>가맹점</td><td>승인금액</td></tr><tr><td>2026.11.3</td><td><b>가상 &amp; 상점</b></td><td>2,000</td></tr></table></body></html>";
  const statement = await readStatement(new TextEncoder().encode(markup), "가상.xls");
  expect(statement.preview(statement.mapping).transactions).toEqual([{ occurredOn: "2026-11-03", merchant: "가상 & 상점", amountKrw: 2000 }]);
});
it("읽지 못한 엑셀의 원본 오류 내용 대신 열기·복호화 안내를 보여준다", async () => {
  const bytes = Uint8Array.of(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0);
  await expect(readStatement(bytes, "가상.xls")).rejects.toThrow(/비밀번호/);
});

it("엑셀 오류 코드를 원화 금액으로 바꾸지 않고, 텍스트로 쓰인 잘못된 날짜는 날짜 시리얼로 추측하지 않는다", async () => {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([["사용일", "사용처", "금액"], ["2026-11-02", "가상상점", 50], ["410", "가상공방", 20]]);
  ws.C2 = { t: "e", v: 7 };
  XLSX.utils.book_append_sheet(wb, ws, "표");
  const file = await readStatement(new Uint8Array(XLSX.write(wb, { type: "array", bookType: "xlsx" })), "가상.xlsx");
  const result = file.preview(file.mapping);
  expect(result.transactions).toEqual([]);
  expect(result.errors.map((e) => e.row)).toEqual([2, 3]);
});

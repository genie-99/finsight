import PDFDocument from "pdfkit";
import { expect, it } from "vitest";
import { confirmStatement, readStatement } from "./index";

async function pdf(draw: (doc: PDFKit.PDFDocument) => void, password?: string) {
  const doc = new PDFDocument({ margin: 0, userPassword: password });
  const chunks: Buffer[] = [];
  const data = new Promise<Uint8Array>((resolve, reject) => {
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(new Uint8Array(Buffer.concat(chunks))));
    doc.on("error", reject);
  });
  doc.font("node_modules/pretendard/dist/public/static/Pretendard-Regular.otf").fontSize(10);
  draw(doc);
  doc.end();
  return data;
}

function line(doc: PDFKit.PDFDocument, y: number, values: string[], shift = 0) {
  // PDF content streams may paint the rightmost column first.
  for (let i = values.length - 1; i >= 0; i--) {
    doc.text(values[i], [30, 140, 320, 410, 490][i] + shift, y, { lineBreak: false });
  }
}
const header = ["이용일자", "가맹점명", "이용금액", "회원명", "카드번호"];
const period = { from: "2026-11-01", to: "2026-11-30" };

it("PDF 페이지의 좌표로 거래 열을 맞추고 반복 제목·합계를 제외하며 개인 열을 버린다", async () => {
  const bytes = await pdf(doc => {
    doc.text("명세서 기간 2026.11.01 ~ 2026.11.30", 30, 30);
    line(doc, 80, header);
    line(doc, 100, ["2026.11.03", "가상이 예시서점", "20,000", "가상이", "0000-0000-0000-0000"]);
    doc.addPage();
    line(doc, 80, header, 12);
    line(doc, 100, ["2026.11.05", "예시서점", "-5,000"], 12);
    line(doc, 120, ["합계", "", "15,000"], 12);
  });
  const parsed = await readStatement(bytes, "가상개인파일.PDF");
  expect(parsed.columns.map(c => c.label)).toEqual(["이용일자", "가맹점명", "이용금액"]);
  const preview = parsed.preview(parsed.mapping);
  expect(preview.suggestedPeriod).toEqual(period);
  expect(preview.errors).toEqual([]);
  const { request } = confirmStatement(preview, "예시 카드", period);
  expect(request.transactions).toEqual([
    { occurredOn: "2026-11-03", merchant: "**** 예시서점", amountKrw: 20000 },
    { occurredOn: "2026-11-05", merchant: "예시서점", amountKrw: -5000 },
  ]);
  expect(JSON.stringify(request)).not.toMatch(/가상이|0000-0000|가상개인파일/);
});

it("페이지를 넘겨 제목 없이 이어지는 거래와 잘못된 금액 행을 구별한다", async () => {
  const bytes = await pdf(doc => {
    line(doc, 80, header);
    line(doc, 100, ["2026-11-03", "예시서점", "800"]);
    doc.addPage();
    line(doc, 60, ["2026-11-04", "예시공방", "1,200"]);
    line(doc, 80, ["2026-11-05", "예시오류", "금액미상"]);
  });
  const parsed = await readStatement(bytes, "예시.pdf");
  const preview = parsed.preview(parsed.mapping);
  expect(preview.transactions.map(t => t.amountKrw)).toEqual([800, 1200]);
  expect(preview.errors).toHaveLength(1);
});

it("잠긴 PDF는 기기 안에서 비밀번호를 확인하고 같은 파일로 재시도한다", async () => {
  const bytes = await pdf(doc => {
    line(doc, 40, header);
    line(doc, 60, ["2026-11-03", "예시서점", "7,000"]);
  }, "fixture-only");
  await expect(readStatement(bytes, "예시.pdf")).rejects.toMatchObject({ name: "PdfPasswordError" });
  await expect(readStatement(bytes, "예시.pdf", "wrong")).rejects.toMatchObject({ name: "PdfPasswordError" });
  const parsed = await readStatement(bytes, "예시.pdf", "fixture-only");
  expect(parsed.preview(parsed.mapping).transactions[0].amountKrw).toBe(7000);
});

it("텍스트 없는 페이지가 섞인 PDF는 일부 거래만 분석하지 않는다", async () => {
  const bytes = await pdf(doc => {
    line(doc, 40, header);
    line(doc, 70, ["2026-11-01", "예시가게", "200"]);
    doc.addPage().rect(40, 40, 100, 150).fill();
  });
  await expect(readStatement(bytes, "예시.pdf")).rejects.toThrow(/텍스트|스캔/);
});

it("거래 내용과 출금액이 없는 은행 표와 PDF가 아닌 파일은 거절한다", async () => {
  const bytes = await pdf(doc => line(doc, 40, ["거래일자", "입금액", "잔액"]));
  await expect(readStatement(bytes, "예시.pdf")).rejects.toThrow(/출금액/);
  await expect(readStatement(new TextEncoder().encode("date,merchant,amount"), "예시.pdf")).rejects.toThrow(/PDF/);
});

it("두 줄 열 제목과 연말을 넘는 명세 기간에서 월·일 거래의 연도를 찾는다", async () => {
  const bytes = await pdf(doc => {
    doc.text("이용기간 2026.12.20 ~ 2027.01.19", 30, 20);
    line(doc, 60, ["이용", "가맹점", "원화이용", "회원"]);
    line(doc, 72, ["일자", "명", "금액", "명"]);
    line(doc, 100, ["12.27", "예시식당", "5,000", "가상이"]);
    line(doc, 120, ["01.03", "예시카페", "2,000", "가상이"]);
    line(doc, 140, ["02.03", "기간불명", "300"]);
  });
  const parsed = await readStatement(bytes, "예시.pdf");
  const result = parsed.preview(parsed.mapping);
  expect(result.transactions.map(t => t.occurredOn)).toEqual(["2026-12-27", "2027-01-03"]);
  expect(result.errors).toHaveLength(1);
});

it("두 번째 페이지의 제목 위에 있는 회원명을 가맹점에서 가린다", async () => {
  const bytes = await pdf(doc => {
    line(doc, 50, header.slice(0, 3));
    line(doc, 80, ["2026-11-03", "예시상점", "500"]);
    doc.addPage().text("회원명: 가상이", 30, 25);
    line(doc, 50, header.slice(0, 3));
    line(doc, 70, ["2026-11-04", "가상이 예시점", "800"]);
  });
  const parsed = await readStatement(bytes, "예시.pdf");
  const result = parsed.preview(parsed.mapping);
  expect(result.errors).toEqual([]);
  expect(result.transactions[1].merchant).toBe("**** 예시점");
});

it("두 열 사이에 걸쳐 위치가 불명확한 글자는 거래로 제출하지 않는다", async () => {
  const bytes = await pdf(doc => {
    line(doc, 50, ["이용일자", "가맹점명", "회원명", "이용금액"]);
    line(doc, 70, ["2026-11-03", "가상서점", "예시회원", "500"]);
    line(doc, 90, ["2026-11-04", "", "", "2,000"]);
    doc.text("어느열인지모호한이름", 195, 90, { lineBreak: false });
  });
  const parsed = await readStatement(bytes, "예시.pdf");
  const result = parsed.preview(parsed.mapping);
  expect(result.transactions).toHaveLength(1);
  expect(result.errors[0]?.reason).toMatch(/열/);
  expect(JSON.stringify(confirmStatement(result, "예시 카드", period).request)).not.toContain("모호한이름");
});

it("두 페이지 계좌 PDF에서 빈 입출금 칸을 구분하고 이름과 잔액을 버린다", async () => {
  const bankHeader = ["거래일자", "거래구분", "내용", "출금액", "입금액"];
  const bytes = await pdf(doc => {
    doc.text("계좌번호 000-111-222222  예금주 가상주", 30, 20);
    doc.text("조회기간 2026.11.01 ~ 2026.11.30", 30, 40);
    line(doc, 60, ["총출금액", "총입금액", "잔액"]);
    line(doc, 80, bankHeader);
    line(doc, 100, ["2026.11.03", "이체", "가상인", "20,000", ""]);
    line(doc, 120, ["2026.11.04", "급여", "가상직장", "", "777,777"]);
    doc.addPage();
    line(doc, 80, bankHeader, 6);
    line(doc, 100, ["2026.11.05", "체크카드", "예시서점", "5,000", ""], 6);
    line(doc, 120, ["2026.11.06", "체크카드취소", "예시서점", "", "1,000"], 6);
    line(doc, 140, ["2026.11.07", "자동이체", "카드대금", "9,000", ""], 6);
    line(doc, 160, ["합계", "", "", "34,000", "778,777"], 6);
  });
  const parsed = await readStatement(bytes, "예시.pdf");
  expect(parsed.kind).toBe("account");
  const preview = parsed.preview(parsed.mapping);
  expect(preview.errors).toEqual([]);
  expect(preview.suggestedPeriod).toEqual(period);
  expect(preview.account?.depositCount).toBe(1);
  expect(preview.account?.entries.map(e => [e.transaction.merchant, e.transaction.amountKrw, e.excluded])).toEqual([
    ["계좌이체", 20000, null], ["예시서점", 5000, null], ["예시서점", -1000, null], ["카드 대금", 9000, "card_bill"],
  ]);
  expect(JSON.stringify([parsed, preview, confirmStatement(preview, "생활비", period)]))
    .not.toMatch(/가상인|가상주|가상직장|000-111|777/);
});

it("계좌 PDF에서 열에 걸친 행은 원문 없이 오류로 센다", async () => {
  const bytes = await pdf(doc => {
    line(doc, 50, ["거래일자", "거래구분", "내용", "출금액", "입금액"]);
    line(doc, 70, ["2026-11-03", "체크카드", "가상서점", "500"]);
    line(doc, 90, ["2026-11-04", "", "", "2,000"]);
    doc.text("어느열인지모호한이름의거래상대", 195, 90, { lineBreak: false });
  });
  const preview = (parsed => parsed.preview(parsed.mapping))(await readStatement(bytes, "예시.pdf"));
  expect(preview.transactions).toHaveLength(1);
  expect(preview.errors).toHaveLength(1);
  expect(JSON.stringify(preview)).not.toContain("모호한이름");
});

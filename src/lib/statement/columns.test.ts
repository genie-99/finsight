import { expect, it } from "vitest";
import { readStatement } from "./index";

it.each([
  "카드번호,본인가족구분,승인일자,승인시각,가맹점명,승인금액(원),일시불할부구분,승인번호,취소여부",
  "고객명,카드명,이용일,이용시간,이용하신곳,국내이용금액(원),해외이용금액(＄),결제예정일,상태",
  "카드명,구분,이용 일자,결제일,이용가맹점(은행)명,이용금액,결제금액,할부개월,매출상태",
  "카드명,상태,사용일시,원거래일,사용처,거래금액(KRW),청구금액,취소일자,승인번호",
])("실제 발급사 원본을 대신하는 가상 열 조합에서 이용일과 전체 원화 이용금액을 고른다", async (header) => {
  const statement = await readStatement(new TextEncoder().encode(header + "\n,,2026-11-01,,가상상점,11000,,,"), "가상.csv");
  expect(statement.kind).toBe("card");
  expect(statement.mapping).toEqual({ date: 2, merchant: 4, amount: 5 });
});

it("수동 연결할 표 앞의 개인정보 안내문을 열 제목으로 쓰지 않는다", async () => {
  const statement = await readStatement(new TextEncoder().encode("발급정보,회원명,가상이\n사용한날,브랜드,비용\n2026/3/1,가상상회,3000"), "가상.csv");
  expect(statement.columns.map((c) => c.label)).toEqual(["사용한날", "브랜드", "비용"]);
});

it.each([
  ["입금액,출금액", /날짜/],
  ["거래일자,출금액,입금액,잔액", /내용/],
  ["거래일자,적요,잔액", /출금액/],
  ["거래일자,내용,거래금액", /입금과 출금/],
  ["거래일시,적요,거래금액,거래후잔액", /입금과 출금/],
])("모호한 계좌 표를 수동으로 연결하지 않고 필요한 열을 알린다 (%s)", async (header, message) => {
  const bytes = new TextEncoder().encode(header + "\n2026-11-01,가상인,2000,999999");
  await expect(readStatement(bytes, "가상.csv")).rejects.toThrow(message);
});

it.each([
  ["거래일시,적요,거래기록사항,찾으신 금액(원),맡기신 금액(원)", "체크카드,가상식당"],
  ["거래일자,거래종류,기재내용,지급금액,입금금액", "체크카드,가상식당"],
  ["거래일,거래구분,적요,출금,입금", "체크카드,가상식당"],
  ["일자,구분,보낸분/받는분,출금액,입금액", "체크카드,가상식당"],
  ["거래일자,적요,수취인,출금액,입금액", "체크카드,가상식당"],
])("은행별 표에서 내용과 방식, 가맹점을 구분한다 (%s)", async (header, text) => {
  const bytes = new TextEncoder().encode(header + "\n2026.11.01 13:15:00," + text + ",2300,");
  const file = await readStatement(bytes, "예시.csv");
  expect(file.kind).toBe("account");
  expect(file.preview(file.mapping).transactions).toEqual([
    { occurredOn: "2026-11-01", merchant: "가상식당", amountKrw: 2300 },
  ]);
});

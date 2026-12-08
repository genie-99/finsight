import { expect, it } from "vitest";
import { readStatement } from "./index";

it.each([
  "카드번호,본인가족구분,승인일자,승인시각,가맹점명,승인금액(원),일시불할부구분,승인번호,취소여부",
  "고객명,카드명,이용일,이용시간,이용하신곳,국내이용금액(원),해외이용금액(＄),결제예정일,상태",
  "카드명,구분,이용 일자,결제일,이용가맹점(은행)명,이용금액,결제금액,할부개월,매출상태",
  "카드명,상태,사용일시,원거래일,사용처,거래금액(KRW),청구금액,취소일자,승인번호",
])("실제 발급사 원본을 대신하는 가상 열 조합에서 이용일과 전체 원화 이용금액을 고른다", async (header) => {
  const statement = await readStatement(new TextEncoder().encode(header + "\n,,2026-11-01,,가상상점,11000,,,"), "가상.csv");
  expect(statement.mapping).toEqual({ date: 2, merchant: 4, amount: 5 });
});

it("수동 연결할 표 앞의 개인정보 안내문을 열 제목으로 쓰지 않는다", async () => {
  const statement = await readStatement(new TextEncoder().encode("발급정보,회원명,가상이\n사용한날,브랜드,비용\n2026/3/1,가상상회,3000"), "가상.csv");
  expect(statement.columns.map((c) => c.label)).toEqual(["사용한날", "브랜드", "비용"]);
});

it("입출금 두 열만 있어도 계좌 명세서라는 안내를 돌려준다", async () => {
  await expect(readStatement(new TextEncoder().encode("입금액,출금액\n1000,2000"), "가상.csv")).rejects.toThrow(/카드 명세서/);
});

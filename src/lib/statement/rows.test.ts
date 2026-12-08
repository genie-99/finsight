import { expect, it } from "vitest";
import { readStatement } from "./index";

it("상태 변경의 잘못된 취소금액은 지출로 인정하지 않는다", async () => {
  const file = await readStatement(new TextEncoder().encode([
    "사용일,사용처,승인금액,취소금액",
    "2026.12.3,가상,1000,1100",
    "2026.12.4,가상,1000,알수없음",
    "2026.12.5,가상,1000,1000",
  ].join("\n")), "가상.csv");
  const result = file.preview(file.mapping, "changed");
  expect(result.transactions.map((tx) => tx.amountKrw)).toEqual([0]);
  expect(result.errors.map((e) => e.row)).toEqual([2, 3]);
});

it("이름이 표에서 한 번만 표시되어도 다음 행의 가맹점에서 가린다", async () => {
  const file = await readStatement(new TextEncoder().encode("이용일,가맹점,금액,사용자명\n2026-11-01,가상상회,300,가상이\n2026-11-02,가상이 문구,1100,"), "가상.csv");
  expect(file.preview(file.mapping).transactions[1].merchant).toBe("**** 문구");
});
it("통화가 따로 표시되면 원화 환산액이 없는 외화 거래를 금액 오류로 처리한다", async () => {
  const read = async (header: string, row: string) => {
    const file = await readStatement(new TextEncoder().encode(header + "\n" + row), "가상.csv");
    return file.preview(file.mapping);
  };
  const foreign = await read("사용일,사용처,금액,통화코드", "2026-12-03,가상,70,USD");
  expect(foreign.transactions).toEqual([]);
  expect(foreign.errors.map((e) => e.row)).toEqual([2]);
  const won = await read("사용일,사용처,금액,통화코드,이용금액(원)", "2026-12-03,가상,70,USD,103000");
  expect(won.transactions.map((tx) => tx.amountKrw)).toEqual([103000]);
});
it("알 수 없는 취소 표시는 승인으로 세지 않는다", async () => {
  const file = await readStatement(new TextEncoder().encode("이용일,가맹점,금액,취소여부\n2026-11-01,가상상회,300,미확인\n2026-11-02,가상문구,1100,N"), "가상.csv");
  expect(file.preview(file.mapping).errors.map((e) => e.row)).toEqual([2]);
});

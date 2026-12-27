import { describe, expect, it } from "vitest";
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

describe("계좌의 입출금 방향", () => {
  const read = async (lines: string[]) => {
    const file = await readStatement(new TextEncoder().encode(lines.join("\n")), "가상.csv");
    return file.preview(file.mapping);
  };
  const amounts = (preview: Awaited<ReturnType<typeof read>>) => preview.transactions.map((tx) => tx.amountKrw);

  it("부호 있는 거래금액에서 음수를 출금으로 읽는다", async () => {
    const preview = await read([
      "거래일시,적요,거래유형,거래금액,거래후잔액,메모",
      '2026.11.01 10:00:00,가상서점,체크카드결제,"-4,500",9876543,비밀메모',
      '2026.11.02 10:00:00,가상인,출금,"-3,000",9876543,',
      '2026.11.03 10:00:00,가상인,입금,"8,000",9876543,',
      '2026.11.04 10:00:00,가상인,출금,"2,000",9876543,',
    ]);
    expect(preview.transactions.map((tx) => tx.merchant)).toEqual(["가상서점", "계좌이체"]);
    expect(amounts(preview)).toEqual([4500, 3000]);
    expect(preview.account?.depositCount).toBe(1);
    expect(preview.errors.map((e) => e.row)).toEqual([5]);
    expect(JSON.stringify(preview)).not.toMatch(/가상인|비밀메모|9876543/);
  });

  it("부호가 없으면 입출금 구분 열을 따르고 모르는 행만 오류로 둔다", async () => {
    const preview = await read([
      "거래일시,구분,거래금액,거래 후 잔액,거래구분,내용",
      "2026-11-01,출금,4500,100,체크카드결제,가상서점",
      "2026-11-02,입금,9000,100,일반입금,가상인",
      "2026-11-03,기타,700,100,일반이체,가상인",
    ]);
    expect(amounts(preview)).toEqual([4500]);
    expect(preview.account?.depositCount).toBe(1);
    expect(preview.errors.map((e) => e.row)).toEqual([4]);
  });

  it("이월·합계·0원·안내문은 세지 않고 날짜·양쪽 금액·칸 수 오류는 알린다", async () => {
    const preview = await read([
      "잔액 요약,입출금통장", "예금주,가상주", "거래일자,거래구분,내용,출금액,입금액,잔액",
      "2026-11-01,,전월이월,,5000,5000", "2026-11-01,이자,이자,0,0,5000",
      "2026-13-01,체크카드,가상서점,100,,5000", "2026-11-02,이체,가상인,100,200,5000",
      "2026-11-03,체크카드,가상서점,1,500,,5000,", "2026-11-04,체크카드,가상주 서점,300,,5000",
      "합계,,,400,5200,", "※ 안내문이에요,,,,,",
    ]);
    expect(preview.errors.map((e) => e.row)).toEqual([6, 7, 8]);
    expect(preview.transactions.at(-1)).toEqual({ occurredOn: "2026-11-04", merchant: "계좌이체", amountKrw: 300 });
    expect(JSON.stringify(preview)).not.toMatch(/가상주|가상인/);
  });
});

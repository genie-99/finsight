import { describe, expect, it } from "vitest";
import { confirmStatement, readStatement } from "./index";

const file = (csv: string) => readStatement(new TextEncoder().encode(csv), "가상표.csv");
const header = "이용일자,가맹점명,이용금액";
const period = { from: "2026-11-01", to: "2026-11-30" };
const importCsv = async (body: string) => {
  const result = await file(body);
  return result.preview(result.mapping);
};

describe("브라우저와 로컬에서 읽는 카드 명세서", () => {
  it("번호와 이용자 이름을 가리고 허용된 거래만 확인 기간에 맞추어 반환한다", async () => {
    const statement = await file([
      "가상 카드 명세서",
      "대상기간,2026.11.01 ~ 2026.11.30",
      header + ",이용자명,카드번호,승인번호",
      "2026-10-30,가상철물,1500,가상이,0000-0000-0000-0000,00000000",
      '2026-11-15,"가상이 가상상점 0000-****-****-0000","20,000",가상이,0000-0000-0000-0000,00000000',
      "2026-11-16,가상카페,잘못된값,가상이,0000-0000-0000-0000,00000000",
    ].join("\n"));
    expect(statement.columns.map((column) => column.index)).toEqual([0, 1, 2]);
    const preview = statement.preview(statement.mapping);
    expect(preview.suggestedPeriod).toEqual(period);
    expect(preview.errors).toEqual([{ row: 6, reason: expect.any(String) }]);
    expect(JSON.stringify(preview)).not.toMatch(/가상이|잘못된값|0000-/);
    expect(confirmStatement(preview, "연습 0000-0000-0000-0000", period)).toEqual({
      excludedCount: 1, excludedAmount: 1500,
      request: {
        source: "연습 ****", period, unreadRowCount: 1,
        transactions: [{ occurredOn: "2026-11-15", merchant: "**** 가상상점 ****", amountKrw: 20000 }],
      },
    });
  });
  it("양수 취소는 확인 전 교체를 막고 상태 변경과 별도 전표를 사용자가 구분한다", async () => {
    const statement = await file([
      header + ",승인상태,취소금액,취소일자",
      "2026-11-01,가상문구,50000,전액취소,,2026-12-01",
      "2026-11-02,가상문구,50000,부분취소,20000,2026-12-02",
      "2026-11-03,가상문구,50000,미취소,,",
      "2026-11-04,가상문구,50000,부분취소,,",
    ].join("\n"));
    const pending = statement.preview(statement.mapping);
    expect(pending.needsCancellationMode).toBe(true);
    expect(() => confirmStatement(pending, "연습", period)).toThrow(/취소/);
    const changed = statement.preview(statement.mapping, "changed");
    expect(changed.transactions.map((tx) => tx.amountKrw)).toEqual([0, 30000, 50000]);
    expect(changed.errors.map((err) => err.row)).toEqual([5]);
    const slips = statement.preview(statement.mapping, "separate");
    expect(slips.transactions.slice(0, 2)).toEqual([
      { occurredOn: "2026-12-01", merchant: "가상문구", amountKrw: -50000 },
      { occurredOn: "2026-12-02", merchant: "가상문구", amountKrw: -20000 },
    ]);
    expect(slips.errors.map((err) => err.row)).toEqual([5]);
  });
  it("부호가 명확한 환불과 단독 취소금액은 음수, 환불액이 없는 부분 취소는 오류다", async () => {
    const preview = await importCsv([
      header + ",취소금액,승인상태",
      "2026-11-01,가상찻집,50000,,정상",
      "2026-12-01,가상찻집,-50000,,취소",
      "2026-12-02,가상카페,,3000,환불",
    ].join("\n"));
    expect(preview.needsCancellationMode).toBe(false);
    expect(preview.transactions.map((tx) => tx.amountKrw)).toEqual([50000, -50000, -3000]);
  });
  it("제목·빈 줄·합계는 제외하고 날짜·금액 오류는 원본 순번으로 표시한다", async () => {
    const preview = await importCsv([
      header, "", "2026-02-30,가상,500", header, "합계,,3000", "2026-03-01,가상,1.25",
      "2026-03-01,가상,0", "2026-03-01,가상,3원5", "2026-03-01,가상,\"5,50\"",
      "20260302,합계동상점,4500",
    ].join("\n"));
    expect(preview.errors.map((e) => e.row)).toEqual([3, 6, 7, 8, 9]);
    expect(preview.transactions).toEqual([{ occurredOn: "2026-03-02", merchant: "합계동상점", amountKrw: 4500 }]);
    expect(() => confirmStatement(preview, "연습", period)).toThrow();
    expect(() => confirmStatement(preview, "연습", { from: "2026-03-40", to: "2026-03-42" })).toThrow();
  });
  it("알 수 없는 열은 명시적으로 연결하되 카드 소유자·외화 금액 열은 연결하지 못한다", async () => {
    const statement = await file("사용한날\t브랜드\t비용\t회원성명\t현지금액(USD)\n2026.11.3\t가상\t3300\t가상이\t2.3");
    expect(statement.columns.map((c) => c.label)).toEqual(["사용한날", "브랜드", "비용"]);
    expect(() => statement.preview(statement.mapping)).toThrow();
    expect(() => statement.preview({ date: 0, merchant: 3, amount: 2 })).toThrow();
    expect(() => statement.preview({ date: 0, merchant: 0, amount: 2 })).toThrow();
    expect(statement.preview({ date: 0, merchant: 1, amount: 2 }).transactions).toEqual([
      { occurredOn: "2026-11-03", merchant: "가상", amountKrw: 3300 },
    ]);
  });
  it("원화 이용금액을 우선하고 원화가 없는 해외 거래는 오류로 표시한다", async () => {
    const preview = await importCsv([
      "사용일자,이용가맹점,현지금액(USD),청구금액(원),원화이용금액",
      "2026-11-05,가상,1.1,500,1700",
      "2026-11-07,가상,1.1,500,",
    ].join("\n"));
    expect(preview.billingAmountOnly).toBe(false);
    expect(preview.transactions.map((tx) => tx.amountKrw)).toEqual([1700]);
    expect(preview.errors.map((e) => e.row)).toEqual([3]);
    const bill = await importCsv("이용일자,상호,이번달청구금액\n2026-11-05,가게,500");
    expect(bill.billingAmountOnly).toBe(true);
  });
  it.each(["잔액", "거래후잔액", "입금액", "출금금액", "입금/출금"])("카드의 이용일·가맹점·이용금액은 부가 열 %s와 구분한다", async (extra) => {
    const statement = await file(header + "," + extra + "\n2026-11-05,가상,500,300");
    expect(statement.kind).toBe("card");
    const preview = statement.preview(statement.mapping);
    expect(preview.account).toBeNull();
    expect(preview.transactions.map(tx => tx.amountKrw)).toEqual([500]);
  });
  it("최대 5천 건과 10MB를 검사하고 1천 건 이후 행도 읽는다", async () => {
    const row = "\n2026-11-05,가상,500";
    expect((await importCsv(header + row.repeat(5000))).transactions).toHaveLength(5000);
    await expect(importCsv(header + row.repeat(5001))).rejects.toThrow(/기간/);
    await expect(readStatement(new Uint8Array(10 * 1024 * 1024 + 1), "연습.csv")).rejects.toThrow(/기간/);
  });
  it("필드의 쉼표·따옴표, CP949 인코딩을 읽는다", async () => {
    const quoted = await importCsv(header + '\n2026-11-05,"가상, ""문구""","1,250"');
    expect(quoted.transactions[0].merchant).toBe('가상, "문구"');
    const cp949 = Uint8Array.from(Buffer.from("c0ccbfebc0cf2cb0a1b8cdc1a1b8ed2cb1ddbed70a323032362d30312d30352cb0a1bbf3bbf3c1a12c343530300a", "hex"));
    const statement = await readStatement(cp949, "연습.csv");
    expect(statement.preview(statement.mapping).transactions).toEqual([{ occurredOn:"2026-01-05", merchant:"가상상점", amountKrw:4500 }]);
  });
  it("빈 파일·다른 형식·깨진 CSV 인용은 거절한다", async () => {
    await expect(file("")).rejects.toThrow();
    await expect(readStatement(new TextEncoder().encode(header), "연습.pdf")).rejects.toThrow();
    await expect(importCsv(header + '\n2026-11-05,"가상,500')).rejects.toThrow();
  });
});

describe("계좌 명세서 확인", () => {
  const bankHeader = "거래일자,거래구분,거래내용,보낸분/받는분,출금액,입금액,잔액";
  const csv = [
    "예금주: 가상주,계좌번호,000-111-222222",
    bankHeader,
    "2026-10-31,ATM,가상지점,,1500,,9876543",
    "2026-11-01,타행이체,가상인 생활비,가상인,3200,,9876543",
    "2026-11-02,체크카드,체크카드,가상서점,4500,0,9876543",
    "2026-11-03,자동이체,신용카드 결제대금,,12000,,9876543",
    "2026-11-04,모바일,비상금,가상주,9000,,9876543",
    "2026-11-05,급여,가상직장,가상인,,777777,9876543",
    "2026-11-06,체크카드 취소,,가상서점,,2500,9876543",
    "2026-11-07,이체,가상인,가상인,금액오류,,9876543",
  ].join("\n");

  it("출금과 기본 제외 합계를 구분하고 열을 바꿔도 가린 이름만 남긴다", async () => {
    const statement = await file(csv);
    expect(statement.kind).toBe("account");
    expect(statement.columns).toEqual([]);
    const preview = statement.preview(statement.mapping);
    expect(statement.preview({ date: 0, merchant: 3, amount: 6 })).toEqual(preview);
    expect(preview.account?.depositCount).toBe(1);
    const entries = preview.account!.entries;
    expect(entries.map(e => [e.row, e.transaction.merchant, e.excluded])).toEqual([
      [3, "현금 인출", null], [4, "계좌이체", null], [5, "가상서점", null],
      [6, "카드 대금", "card_bill"], [7, "계좌이체", "own_transfer"], [9, "가상서점", null],
    ]);
    expect(entries.reduce((sum, e) => sum + Math.max(0, e.transaction.amountKrw), 0)).toBe(30200);
    expect(entries.filter(e => e.excluded).reduce((sum, e) => sum + e.transaction.amountKrw, 0)).toBe(21000);
    expect(preview.transactions.map(tx => tx.amountKrw)).toEqual([1500, 3200, 4500, -2500]);
    const confirmed = confirmStatement(preview, "생활비", period);
    expect(confirmed).toEqual({
      excludedAmount: 1500, excludedCount: 1,
      request: {
        source: "계좌 · 생활비", period, unreadRowCount: 1,
        transactions: [
          { occurredOn: "2026-11-01", merchant: "계좌이체", amountKrw: 3200 },
          { occurredOn: "2026-11-02", merchant: "가상서점", amountKrw: 4500 },
          { occurredOn: "2026-11-06", merchant: "가상서점", amountKrw: -2500 },
        ],
      },
    });
    expect(JSON.stringify([statement, preview, confirmed])).not.toMatch(
      /가상주|가상인|가상직장|가상지점|000-111|9876543|777777|금액오류|모바일|비상금/,
    );
  });

  it("직접 선택한 행으로 기본 제외를 대체하고 기간 밖 거래만 따로 센다", async () => {
    const preview = await importCsv(csv);
    const result = confirmStatement(preview, "계좌 · 생활비", period, new Set([4, 6]));
    expect(result.request.source).toBe("계좌 · 생활비");
    expect(result.request.transactions.map(tx => tx.amountKrw)).toEqual([4500, 9000, -2500]);
    expect(result.excludedCount).toBe(1);
    expect(result.excludedAmount).toBe(1500);
    expect(JSON.stringify(result)).not.toMatch(/가상주|가상인|000-111|9876543|own_transfer|depositCount/);
  });

  it("모두 제외된 경우에도 기간을 채우고 한 건 이상 다시 넣어야 요청을 만든다", async () => {
    const preview = await importCsv(bankHeader + "\n2026-11-03,카드대금,,,10000,0,9876543");
    expect(preview.transactions).toEqual([]);
    expect(preview.suggestedPeriod).toEqual({ from: "2026-11-03", to: "2026-11-03" });
    expect(() => confirmStatement(preview, "생활비", period)).toThrow(/거래/);
    const result = confirmStatement(preview, "생활비", period, new Set());
    expect(result.request.transactions).toEqual([{ occurredOn: "2026-11-03", merchant: "카드 대금", amountKrw: 10000 }]);
  });

  it("카드와 계좌 별칭을 구별하고 접두사를 포함해 30자까지만 허용한다", async () => {
    const card = await importCsv(header + "\n2026-11-05,가상,500");
    const account = await importCsv(csv);
    expect(confirmStatement(card, "생활비", period).request.source).toBe("생활비");
    expect(confirmStatement(account, "생활비", period).request.source).toBe("계좌 · 생활비");
    expect(confirmStatement(account, "가".repeat(25), period).request.source).toHaveLength(30);
    expect(confirmStatement(account, "연습 000-111-222222", period).request.source).toBe("계좌 · 연습 ****");
    expect(() => confirmStatement(account, "가".repeat(26), period)).toThrow(/30자/);
    expect(() => confirmStatement(account, "계좌 · ", period)).toThrow(/별칭/);
    expect(() => confirmStatement(account, "  ", period)).toThrow(/별칭/);
    expect(() => confirmStatement(card, " 계좌 ·생활비", period)).toThrow(/계좌/);
  });

  it("엑셀 숫자 날짜와 금액에서도 카드와 같은 합계 규칙을 쓴다", async () => {
    const XLSX = await import("xlsx");
    const sheet = XLSX.utils.aoa_to_sheet([
      ["예금주", "가상주"], ["거래일자", "적요", "보낸분/받는분", "출금액", "입금액", "잔액"],
      [46327, "체크카드", "가상서점", 4500, 0, 9876543], [46328, "이체", "가상인", 3200, 0, 9876543],
      [46329, "이체", "가상주", 9000, 0, 9876543], [46330, "급여", "가상직장", 0, 777777, 9876543],
    ]);
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([["계좌 종류", "잔액"], ["입출금", "없음"]]), "요약");
    XLSX.utils.book_append_sheet(book, sheet, "거래");
    const statement = await readStatement(new Uint8Array(XLSX.write(book, { type: "array", bookType: "xlsx" })), "예시.xlsx");
    const preview = statement.preview(statement.mapping);
    expect(preview.suggestedPeriod).toEqual({ from: "2026-11-01", to: "2026-11-04" });
    expect(preview.transactions.map(tx => [tx.merchant, tx.amountKrw])).toEqual([["가상서점", 4500], ["계좌이체", 3200]]);
    expect(preview.account?.entries[2].excluded).toBe("own_transfer");
    expect(preview.account?.depositCount).toBe(1);
    expect(JSON.stringify([statement, preview])).not.toMatch(/가상주|가상인|가상직장|9876543|777777/);
  });

  it("일반 입금과 기본 제외도 5천 건 한도에 포함한다", async () => {
    const body = bankHeader + "\n2026-11-01,카드대금,,,3000,0,".repeat(4999) + "\n2026-11-01,급여,,,0,800,";
    expect((await importCsv(body)).account?.entries).toHaveLength(4999);
    await expect(importCsv(body + "\n2026-11-01,출금,,,100,0,")).rejects.toThrow(/5,000/);
  });
});

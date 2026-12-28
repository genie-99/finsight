import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { initialUploadState, uploadReducer, type ExampleFile } from "@/lib/upload-flow";
import {
  analyzeStatement, defaultExcluded, MemberUpload, missingCards, periodTotals, readMemberFile, selectedTransactions,
  StatementReview, toggleRow, UploadStep, UploadWorkflow,
} from "./upload-workflow";

it("회원용 파일 선택기가 PDF를 받고 지원 범위를 안내한다", () => {
  const html = renderToStaticMarkup(<MemberUpload aliases={[]} remaining={1} notice="" />);
  expect(html).toMatch(/accept="[^"]*\.pdf/);
  expect(html).toContain("PDF");
});

function renderChoice(file: ExampleFile, remaining = 1) {
  return renderToStaticMarkup(
    <UploadStep
      state={uploadReducer(initialUploadState, { type: "choose", file })}
      dispatch={() => {}}
      remaining={remaining}
    />,
  );
}

it("실제 파일 선택은 잠그고 키보드로 누를 예시 버튼 네 개를 제공한다", () => {
  const html = renderToStaticMarkup(<UploadWorkflow remaining={1} dashboardHref="/dashboard" />);
  expect(html).not.toContain('type="file"');
  expect(html).toMatch(/<button[^>]*disabled[^>]*>파일 고르기<\/button>/);
  for (const label of ["자동 인식", "열 직접 선택", "비밀번호 걸린 파일", "일부 행을 못 읽은 파일"]) {
    expect(html).toContain(label);
  }
  expect(html).toContain("미리보기에서는 파일을 읽지 않아요. 아래 예시로 눌러보세요.");
  expect(html).toContain("지어낸 명세서");
  expect(html).toContain('aria-live="polite"');
});

it("인식되지 않은 파일은 세 열을 선택해야 다음 버튼을 누를 수 있다", () => {
  const html = renderChoice("manual");
  expect(html.match(/<select\b/g)).toHaveLength(3);
  expect(html).toMatch(/<button[^>]*disabled[^>]*>다음<\/button>/);
  expect(html).toContain("물결문구");
  expect(html).toContain("다른 파일");
});

it("인식한 파일의 별칭과 시작·종료일, 금액, 거래 수, 제외 내역을 보여준다", () => {
  const html = renderChoice("automatic");
  for (const label of [
    "카드 별칭",
    "시작일",
    "종료일",
    "2026-11-01",
    "2026-11-30",
    "142건",
    "1,284,300원",
    "−50,000원",
    "기간 밖",
    "2건",
    "18,000원",
    "카드번호와 이용자 이름은 보내지 않아요.",
  ]) {
    expect(html).toContain(label);
  }
  expect(html).toContain("분석 시작");
});

it("프로 사용자는 확인 단계에서도 남은 업로드 횟수를 본다", () => {
  expect(renderChoice("automatic", 4)).toContain("이번 달 업로드 4회 남음");
});

it.each([
  ["password", "비밀번호를 풀고 다시 저장한 파일을 올려주세요."],
  ["partial", "기존 내역을 보존했어요. 표시된 행을 고친 뒤 다시 올려주세요."],
] as const)("오류가 있는 %s 파일의 해결 방법을 알린다", (file, message) => {
  const html = renderChoice(file);
  expect(html).toContain('role="alert"');
  expect(html).toContain(message);
  if (file === "partial") expect(html).toContain("12행 · 이용금액이 비어 있어요.");
  expect(html).not.toContain("분석 시작");
});

it("체험의 마지막 화면은 지어낸 명세서의 예시 결과로 안내한다", () => {
  const html = renderToStaticMarkup(<UploadStep state={{ step: "analyzing" }} dispatch={() => {}} remaining={1} />);
  expect(html).toContain("예시 결과를 열고 있어요");
  expect(html).not.toContain("분석 중");
});

const period = { from: "2026-11-01", to: "2026-11-30" };
const csv = (...lines: string[]) => new File([lines.join("\n")], "가상회원-원본.csv");
const statement = () => readMemberFile(csv(
  "명세서 기간,2026.11.01 ~ 2026.11.30",
  "이용일자,가맹점명,이용금액,회원명,카드번호",
  "2026-10-28,가상서점,1300,가상이,0000-0000-0000-0000",
  "2026-11-05,가상이 가상카페 0000-0000-0000-0000,7500,가상이,0000-0000-0000-0000",
  "2026-11-07,가상식당,잘못된값,가상이,0000-0000-0000-0000",
));
const renderReview = (file: Awaited<ReturnType<typeof readMemberFile>>) => renderToStaticMarkup(
  <StatementReview file={file} aliases={["지난 카드"]} remaining={2} onReset={() => {}} />,
);

afterEach(() => vi.unstubAllGlobals());

it("브라우저의 파일 크기를 읽기 전에 확인하고 빈 파일도 거절한다", async () => {
  const large = new File([new Uint8Array(10 * 1024 * 1024 + 1)], "예시.xlsx");
  const bytes = vi.spyOn(large, "arrayBuffer");
  await expect(readMemberFile(large)).rejects.toThrow(/기간을 나누/);
  expect(bytes).not.toHaveBeenCalled();
  await expect(readMemberFile(csv())).rejects.toThrow(/빈 파일/);
});

it("가린 거래와 오류 행, 추천 기간 및 기간 밖 금액을 같은 화면에서 확인한다", async () => {
  const html = renderReview(await statement());
  for (const label of ["지난 카드", "2026-11-01", "2026-11-30", "1,300원", "7,500원",
    "5행", "원화 이용금액", "이번 달 업로드 2회 남음", "다른 파일"]) expect(html).toContain(label);
  expect(html).not.toMatch(/가상이|0000-0000|가상회원|잘못된값/);
});

it("모르는 열은 수동으로 고르고 소유자 열은 선택지에서 제외한다", async () => {
  const html = renderReview(await readMemberFile(csv("썼던날,상점,비용,회원명", "2026-11-05,가상카페,500,가상이")));
  expect(html.match(/<select\b/g)).toHaveLength(3);
  for (const label of ["썼던날", "상점", "비용"]) expect(html).toContain(label);
  expect(html).not.toMatch(/회원명|가상이/);
  expect(html).not.toMatch(/<button(?![^>]*disabled)[^>]*>분석 시작/);
});

it("불명확한 취소 방식과 청구금액 열을 표시하고 선택 전에는 제출을 막는다", async () => {
  const html = renderReview(await readMemberFile(csv(
    "이용일자,가맹점명,이번달청구금액,승인상태", "2026-11-01,가상카페,50000,전액취소",
  )));
  for (const label of ["별도 전표", "원래 승인", "청구금액"]) expect(html).toContain(label);
  expect(html).not.toMatch(/<button(?![^>]*disabled)[^>]*>분석 시작/);
});

it("오류만 있는 파일과 거래 한도를 초과한 파일은 이유를 표시한다", async () => {
  const header = "이용일자,가맹점명,이용금액";
  const invalid = renderReview(await readMemberFile(csv(header, "2026-11-05,가상카페,")));
  const overLimit = renderReview(await readMemberFile(csv(header, "2026-11-05,가상카페,500\n".repeat(5001))));
  expect(invalid).toContain("2행");
  expect(invalid).toContain("거래가 없어요");
  expect(overLimit).toContain("기간을 나누");
  for (const html of [invalid, overLimit]) expect(html).not.toMatch(/<button(?![^>]*disabled)[^>]*>분석 시작/);
});

it("AI 실패 후 같은 파일을 다시 제출해 저장이 확인됐을 때만 회원 대시보드로 이동한다", async () => {
  const file = await statement();
  const preview = file.preview(file.mapping);
  const replace = vi.fn();
  vi.stubGlobal("window", { location: { replace } });
  const send = vi.fn()
    .mockResolvedValueOnce(Response.json({ error: "ai_failed", message: "잠시 뒤 다시 시도해 주세요." }, { status: 502 }))
    .mockResolvedValueOnce(Response.json({ classificationMethod: "local", message: "로컬 규칙으로 분류했어요." }));
  vi.stubGlobal("fetch", send);
  const submit = () => analyzeStatement(preview, "가상 0000-0000-0000-0000", period);
  await expect(submit()).rejects.toThrow("다시 시도");
  expect(replace).not.toHaveBeenCalled();
  await submit();
  expect(replace).toHaveBeenCalledExactlyOnceWith("/dashboard");
  expect(send).toHaveBeenCalledTimes(2);
  for (const [url, init] of send.mock.calls) {
    expect(url).toBe("/api/analyses");
    expect(init).toMatchObject({ method: "POST", headers: { "Content-Type": "application/json" } });
    expect(JSON.parse(init.body)).toEqual({
      source: "가상 ****", period, unreadRowCount: 1,
      transactions: [{ occurredOn: "2026-11-05", merchant: "**** 가상카페 ****", amountKrw: 7500 }],
    });
  }
});

it.each([
  [401, "anonymous", "다시 로그인해 주세요.", "파일을 다시 선택"],
  [409, "overlap", "기존 내역을 보존했어요.", "기존 내역"],
  [429, "usage_limit", "2027년 1월 1일에 다시 이용할 수 있어요.", "2027년 1월 1일"],
] as const)("분석 오류 %s에서 서버의 안내를 확인할 수 있다", async (status, error, message, expected) => {
  vi.stubGlobal("fetch", async () => Response.json({ error, message }, { status }));
  const file = await statement();
  await expect(analyzeStatement(file.preview(file.mapping), "가상 카드", period)).rejects.toThrow(expected);
});

const accountFile = () => readMemberFile(csv(
  "예금주,가상주",
  "거래일자,거래구분,내용,출금액,입금액,잔액",
  "2026-10-30,체크카드,가상문구,900,,8765432",
  "2026-11-01,이체,가상인,3200,,8765432",
  "2026-11-02,체크카드,가상서점,4500,,8765432",
  "2026-11-03,자동이체,카드대금,12000,,8765432",
  "2026-11-04,급여,가상직장,,654321,8765432",
  "2026-11-05,체크카드취소,가상서점,,500,8765432",
));

it("계좌 파일은 뺀 거래와 이유를 보여주고 카드 전용 입력을 숨긴다", async () => {
  const file = await accountFile();
  const html = renderToStaticMarkup(
    <StatementReview file={file} aliases={["지난 카드", "계좌 · 월급 통장"]} remaining={2} onReset={() => {}} />,
  );
  for (const text of ["계좌 명세서", "계좌 별칭", "지출에서 뺀 거래 1건", "12,000원", "카드 대금", "다시 넣기", "빼기",
    "입금 1건은 저장하지 않아요", "계좌이체", "체크카드", "8,600원", "−500원", 'value="월급 통장"']) expect(html).toContain(text);
  expect(html).not.toMatch(/<select|별도 전표|청구금액|지난 카드|가상인|가상주|가상직장|8765432|654321/);
  expect(html).toMatch(/aria-label="[^"]*11월 3일[^"]*카드 대금[^"]*12,000원[^"]*다시 넣기"/);
  const card = renderReview(await statement());
  expect(card.match(/<select\b/g)).toHaveLength(3);
  expect(card).not.toMatch(/지출에서 뺀 거래|계좌 별칭/);
});

it("카드 파일의 별칭 목록에는 계좌 별칭을 넣지 않는다", async () => {
  const html = renderToStaticMarkup(
    <StatementReview file={await statement()} aliases={["지난 카드", "계좌 · 월급 통장"]} remaining={2} onReset={() => {}} />,
  );
  expect(html).toContain("지난 카드");
  expect(html).not.toContain("월급 통장");
});

it("다시 넣고 뺀 뒤의 화면 합계와 요청이 같고 뺀 거래는 보내지 않는다", async () => {
  const file = await accountFile();
  const preview = file.preview(file.mapping);
  const initial = defaultExcluded(preview);
  expect([...initial]).toEqual([6]);
  const changed = toggleRow(toggleRow(initial, 6), 4);
  expect([...initial]).toEqual([6]);
  const send = vi.fn().mockImplementation(async () => Response.json({ classificationMethod: "local" }));
  vi.stubGlobal("fetch", send);
  vi.stubGlobal("window", { location: { replace: vi.fn() } });
  for (const excluded of [initial, changed]) {
    send.mockClear();
    await analyzeStatement(preview, "월급 통장", period, excluded);
    const raw = send.mock.calls[0][1].body;
    const body = JSON.parse(raw);
    const totals = periodTotals(selectedTransactions(preview, excluded), period);
    expect(body.source).toBe("계좌 · 월급 통장");
    expect(body.transactions).toHaveLength(totals.count);
    expect(body.transactions.reduce((sum: number, tx: { amountKrw: number }) => sum + tx.amountKrw, 0))
      .toBe(totals.paid + totals.refunded);
    expect(Object.keys(body).sort()).toEqual(["period", "source", "transactions", "unreadRowCount"]);
    expect(raw).not.toMatch(/가상인|가상주|가상직장|가상문구|8765432|654321|excluded/);
    expect(raw.includes("카드 대금")).toBe(excluded === changed);
    expect(raw.includes("계좌이체")).toBe(excluded === initial);
  }
});

it("모든 거래가 빠진 계좌는 다시 넣기 전까지 분석을 시작할 수 없다", async () => {
  const html = renderReview(await readMemberFile(csv("거래일자,거래구분,내용,출금액,입금액", "2026-11-03,자동이체,카드대금,12000,")));
  expect(html).toContain("다시 넣기");
  expect(html).toContain("거래가 없어요");
  expect(html).not.toMatch(/<button(?![^>]*disabled)[^>]*>분석 시작/);
});

it("거래가 많으면 나누어 보여준다", async () => {
  const html = renderReview(await readMemberFile(csv("거래일자,거래구분,내용,출금액,입금액", ...Array(120).fill("2026-11-03,체크카드,가상서점,100,"))));
  expect(html.match(/빼기<\/button>/g)).toHaveLength(50);
  expect(html).toContain("70건 더 보기");
});

it("통장에서 카드값이 나갔지만 올리지 않은 카드를 알리고, 카드사 이름은 요청에 넣지 않는다", async () => {
  const file = await readMemberFile(csv("거래일자,거래구분,내용,출금액,입금액",
    "2026-11-01,체크카드,가상서점,100,", "2026-11-03,자동이체,신한카드 결제대금,430000,", "2026-11-04,자동이체,삼성카드,20000,",
    "2026-12-04,자동이체,현대카드 결제대금,70000,"));
  const preview = file.preview(file.mapping);
  expect(missingCards(preview, period, [])).toEqual([{ issuer: "신한카드", amountKrw: 430_000 }, { issuer: "삼성카드", amountKrw: 20_000 }]);
  expect(missingCards(preview, period, ["내 신한카드", "계좌 · 삼성 통장"])).toEqual([{ issuer: "삼성카드", amountKrw: 20_000 }]);
  const html = renderReview(file);
  expect(html).toContain("신한카드로 430,000원");
  expect(html).toContain("삼성카드로 나간 돈");
  const send = vi.fn().mockResolvedValue(Response.json({ classificationMethod: "local" }));
  vi.stubGlobal("fetch", send);
  vi.stubGlobal("window", { location: { replace: vi.fn() } });
  await analyzeStatement(preview, "월급 통장", period, defaultExcluded(preview));
  expect(send.mock.calls[0][1].body).not.toMatch(/신한|삼성|issuer/);
});

it("어떤 파일을 올릴지와 내 카드를 찾는 방법을 안내한다", () => {
  const html = renderToStaticMarkup(<MemberUpload aliases={[]} remaining={2} notice="" />);
  expect(html).toContain("신용카드를 주로 쓰면");
  expect(html).toMatch(/<a href="https:\/\/www\.payinfo\.or\.kr"[^>]*rel="noreferrer"/);
});

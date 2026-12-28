import { expect, it } from "vitest";
import type { Finding } from "@/types/dashboard";
import type { ClassifiedTransaction } from "@/types/transaction";
import { calendarWeeks, dayFindings, monthEntries, sourceLabel, sourcesOf } from "./calendar";

const tx = (occurredOn: string, amountKrw: number, source = "생활카드", merchant = "가상상점"): ClassifiedTransaction =>
  ({ occurredOn, amountKrw, source, merchant, category: "쇼핑", subscriptionKind: null });

it("고른 달의 거래만 날짜순으로 담고 금액을 바꾸지 않는다", () => {
  const rows = [tx("2026-11-30", 3), tx("2026-10-31", 9), tx("2026-11-01", 1), tx("2026-12-01", 9), tx("2026-11-01", -1)];
  expect(monthEntries(rows, "2026-11").map(row => [row.occurredOn, row.amountKrw]))
    .toEqual([["2026-11-01", 1], ["2026-11-01", -1], ["2026-11-30", 3]]);
  expect(Object.keys(monthEntries(rows, "2026-11")[0]).sort())
    .toEqual(["amountKrw", "category", "merchant", "occurredOn", "source"]);
});

it("일요일부터 한 주를 만들고 날짜별 결제와 취소를 따로 더한다", () => {
  const weeks = calendarWeeks("2026-11", [tx("2026-11-01", 37_000), tx("2026-11-01", 3_000), tx("2026-11-01", -5_000), tx("2026-11-30", 700)]);
  expect(weeks.every(week => week.length === 7)).toBe(true);
  expect(weeks[0][0]).toEqual({ date: "2026-11-01", day: 1, paidKrw: 40_000, refundedKrw: -5_000, count: 3 });
  expect(weeks.flat().filter(Boolean)).toHaveLength(30);
  expect(weeks.at(-1)![1]).toMatchObject({ day: 30, paidKrw: 700, count: 1 });
  expect(weeks.at(-1)!.slice(2)).toEqual([null, null, null, null, null]);
});

it.each([["2026-02", 28, 0], ["2028-02", 29, 2], ["2026-08", 31, 6], ["2027-01", 31, 5]])(
  "%s은 %i일이고 앞에 빈 칸이 %i개다", (month, days, blanks) => {
    const cells = calendarWeeks(month, []).flat();
    expect(cells.filter(Boolean)).toHaveLength(days);
    expect(cells.findIndex(Boolean)).toBe(blanks);
  });

it("카드와 계좌의 이름을 구분해 보여준다", () => {
  expect(sourcesOf([tx("2026-11-01", 1, "계좌 · 생활비"), tx("2026-11-02", 1), tx("2026-11-03", 1)])).toEqual(["계좌 · 생활비", "생활카드"]);
  expect(sourceLabel("생활카드")).toBe("생활카드");
  expect(sourceLabel("계좌 · 국민은행")).toBe("국민은행 통장");
  expect(sourceLabel("계좌 · 월급 통장")).toBe("월급 통장");
});

it("그날 보이는 거래와 가맹점이 맞는 탐지만 표시한다", () => {
  const large: Finding = { id: "a", reason: "unusually_large", occurredOn: "2026-11-03", merchant: "가상상점", amountKrw: 9, category: "쇼핑", medianKrw: 1 };
  const kinds: Finding = { id: "b", reason: "duplicate_kind", occurredOn: "2026-11-03", kind: "영상", merchants: ["가상영상", "다른영상"], amountKrw: 9 };
  const entries = [tx("2026-11-03", 9), tx("2026-11-03", 5, "교통카드", "가상영상")];
  expect(dayFindings([large, kinds], "2026-11-03", entries).map(row => row.id)).toEqual(["a", "b"]);
  expect(dayFindings([large, kinds], "2026-11-03", entries.slice(1)).map(row => row.id)).toEqual(["b"]);
  expect(dayFindings([large, kinds], "2026-11-04", entries)).toEqual([]);
});

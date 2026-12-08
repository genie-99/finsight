import { expect, it } from "vitest";
import { formatKrw, formatManKrw, formatMonth, formatYearMonth, formatDate, formatMonthDay } from "./format";

it("환불 부호와 천 단위 구분 기호를 보존한다", () => {
  expect(formatKrw(-50_000)).toBe("−50,000원");
  expect(formatManKrw(1_239_999)).toBe("123만");
  expect(formatKrw(0)).toBe("0원");
});

it("월을 한국어 날짜로 표시한다", () => {
  expect(formatMonth("2026-09")).toBe("9월");
  expect(formatYearMonth("2026-09")).toBe("2026년 9월");
  expect(formatDate("2026-12-08")).toBe("2026년 12월 8일");
  expect(formatMonthDay("2026-11-09")).toBe("11월 9일");
});

import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import type { CalendarEntry, Finding } from "@/types/dashboard";
import { DayDetails, SpendingCalendar } from "./spending-calendar";
import styles from "./spending-calendar.module.css";

const entries: CalendarEntry[] = [
  { occurredOn: "2026-11-03", merchant: "가상영상", category: "문화·여가", source: "생활카드", amountKrw: 17_000 },
  { occurredOn: "2026-11-03", merchant: "가상서점", category: "쇼핑", source: "계좌 · 국민은행", amountKrw: -5_000 },
  { occurredOn: "2026-11-10", merchant: "가상마트", category: "생활·마트", source: "생활카드", amountKrw: 372_810 },
];
const finding: Finding = { id: "p", reason: "price_increase", occurredOn: "2026-11-03", merchant: "가상영상", amountKrw: 17_000, previousKrw: 13_500 };

it("달력에 날짜별 결제와 취소, 확인할 결제를 글자로도 알린다", () => {
  const html = renderToStaticMarkup(<SpendingCalendar month="2026-11" entries={entries} findings={[finding]} />);
  expect(html).toContain("<caption");
  expect(html.match(/<th scope="col"/g)).toHaveLength(7);
  expect(html).toMatch(/<button[^>]*aria-label="11월 3일, 결제 17,000원, 취소·환불 5,000원, 거래 2건, 확인할 결제 1건"/);
  expect(html).toMatch(/aria-label="11월 10일, 결제 372,810원, 거래 1건"/);
  for (const text of ["−372,810", "−37만", "+5,000"]) expect(html).toContain(text);
  expect(html).not.toContain('aria-label="11월 4일');
  for (const label of ["전체", "생활카드", "국민은행 통장"]) expect(html).toMatch(new RegExp(`aria-pressed="[^"]*"[^>]*>${label}<`));
  expect(html).not.toContain("가상마트");
});

it("명세서가 하나면 고르는 버튼을 숨긴다", () => {
  const html = renderToStaticMarkup(<SpendingCalendar month="2026-11" entries={entries.slice(2)} findings={[]} />);
  expect(html).not.toContain(">전체<");
  expect(html).not.toContain("확인할 결제");
});

it("그날의 가맹점과 금액, 확인할 이유를 보여준다", () => {
  const html = renderToStaticMarkup(<DayDetails date="2026-11-03" entries={entries.slice(0, 2)} findings={[finding]} showSource />);
  for (const text of ["11월 3일", "가상영상", "문화·여가 · 생활카드", "−17,000원", "가상서점", "국민은행 통장", "+5,000원", "구독 요금 인상", "13,500원"])
    expect(html).toContain(text);
  expect(renderToStaticMarkup(<DayDetails date="2026-11-03" entries={entries.slice(0, 1)} findings={[]} />)).not.toContain("생활카드");
});

it("나간 돈과 돌려받은 돈의 색을 달력과 거래 목록에서 똑같이 구분한다", () => {
  const css = readFileSync(new URL("./spending-calendar.module.css", import.meta.url), "utf8");
  expect(css).toMatch(/\.paid \{\s*color: var\(--blue\);/);
  expect(css).toMatch(/\.refund \{\s*color: #d70015;/);
  for (const html of [
    renderToStaticMarkup(<SpendingCalendar month="2026-11" entries={entries} findings={[]} />),
    renderToStaticMarkup(<DayDetails date="2026-11-03" entries={entries.slice(0, 2)} findings={[]} />),
  ]) {
    expect(html).toMatch(new RegExp(`class="${styles.paid}">(<span[^>]*>)?−17,000`));
    expect(html).toMatch(new RegExp(`class="${styles.refund}">(<span[^>]*>)?\\+5,000`));
  }
});

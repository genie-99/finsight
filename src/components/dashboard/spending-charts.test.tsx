import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { CategoryBars, TrendBars } from "./spending-charts";

it("카테고리 금액과 백분율을 읽을 수 있고 합계가 0 이하인 달은 금액만 표시한다", () => {
  const html = renderToStaticMarkup(
    <CategoryBars items={[{ category: "교통", totalKrw: 12300, share: 0.25 }]} />,
  );
  expect(html).toContain("교통");
  expect(html).toContain("12,300원");
  expect(html).toContain("25%");
  const refund = renderToStaticMarkup(
    <CategoryBars items={[{ category: "쇼핑", totalKrw: -100, share: null }]} />,
  );
  expect(refund).toContain("−100원");
  expect(refund).not.toContain("%");
});

it("음수 카테고리에는 음의 막대 길이를 적용하지 않는다", () => {
  const html = renderToStaticMarkup(
    <CategoryBars items={[{ category: "쇼핑", totalKrw: -500, share: 0 }]} />,
  );
  expect(html).toContain("width:0%");
  expect(html).not.toContain("width:-");
});

it("추이에 선택한 달과 정확한 금액을 표시하고 줄인 만 단위는 버림한다", () => {
  const html = renderToStaticMarkup(
    <TrendBars
      points={[
        { month: "2026-10", totalKrw: -21_000 },
        { month: "2026-11", totalKrw: 1_239_900 },
      ]}
      selected="2026-11"
    />,
  );
  expect(html).toContain("2026년 11월");
  expect(html).toContain("1,239,900원");
  expect(html).toContain("선택한 달");
  expect(html).toContain("123만");
  expect(html).toContain("−21,000원");
  expect(html).not.toMatch(/height:-|NaN|Infinity/);
});

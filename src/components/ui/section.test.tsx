import { expect, it } from "vitest";
import { renderToStaticMarkup as render } from "react-dom/server";
import { Section } from "./section";
it("섹션에 이동할 수 있는 주소를 둔다", () =>
  expect(
    render(
      <Section tone="dark" id="pricing">
        요금
      </Section>,
    ),
  ).toContain('id="pricing"'));

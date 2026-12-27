import { expect, it } from "vitest";
import { renderToStaticMarkup as render } from "react-dom/server";
import { Card } from "./card";
it("카드의 내용을 유지한다", () =>
  expect(
    render(
      <Card>
        <h2>내역</h2>
      </Card>,
    ),
  ).toContain("<h2>내역</h2>"));

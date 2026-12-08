import { expect, it } from "vitest";
import { renderToStaticMarkup as render } from "react-dom/server";
import ErrorPage from "./error";
it("내부 오류 내용을 숨기고 재시도 동작을 제공한다", () => {
  const html = render(<ErrorPage error={new Error("private-detail")} reset={() => {}} />);
  expect(html).toContain("다시 시도");
  expect(html).not.toContain("private-detail");
});

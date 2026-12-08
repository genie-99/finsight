import { expect, it } from "vitest";
import { renderToStaticMarkup as render } from "react-dom/server";
import { PageBar } from "./page-bar";
it("화면 제목과 다음 행동을 제공한다", () => {
  const html = render(
    <PageBar title="대시보드">
      <a href="/upload">올리기</a>
    </PageBar>,
  );
  expect(html).toContain("대시보드");
  expect(html).toContain('href="/upload"');
});

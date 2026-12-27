import { expect, it } from "vitest";
import { renderToStaticMarkup as render } from "react-dom/server";
import { SiteFooter } from "./site-footer";
it("실제 사업자 정보가 정해지기 전에도 약관과 처리방침을 찾을 수 있다", () => {
  const html = render(<SiteFooter />);
  for (const href of ["/terms", "/privacy", "/sample"]) expect(html).toContain('href="' + href + '"');
  expect(html).toContain("공개 전 입력");
});

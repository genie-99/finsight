import { renderToStaticMarkup as render } from "react-dom/server";
import { expect, it } from "vitest";
import Privacy from "./privacy/page";
import Terms from "./terms/page";
it("법률 검토 상태와 확정되지 않은 국외 이전 보관 기간을 밝힌다", () => {
  for (const Page of [Privacy, Terms]) expect(render(<Page />)).toContain("법률 검토 전 초안이에요.");
  const html = render(<Privacy />);
  for (const text of ["Anthropic", "가맹점 이름, 지출 집계와 절약 후보", "보관 기간", "공개 전 입력"])
    expect(html).toContain(text);
});

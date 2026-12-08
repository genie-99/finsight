import { expect, it } from "vitest";
import { renderToStaticMarkup as render } from "react-dom/server";
import { Landing } from "./landing";
it("공개 전에는 준비 상태와 기존 회원 로그인을 표시한다", () => {
  const html = render(<Landing open={false} />);
  expect(html).toContain("출시 준비 중");
  expect(html).toContain("기존 회원 로그인");
  expect(html).not.toMatch(/>시작하기</);
});
it("공개됐을 때는 시작하기에서 회원 대시보드로 이동하며 프로 카드에 구독 조건이 있다", () => {
  const html = render(<Landing open />);
  expect(html).toMatch(/href="\/dashboard"[^>]*>시작하기</);
  const pricing = html.slice(html.indexOf("<h3>프로</h3>")).split("</article>")[0];
  for (const text of ["6,900원", "부가세 포함", "자동 갱신", "전액 환불", "남은 기간"])
    expect(pricing).toContain(text);
});

import { renderToStaticMarkup as render } from "react-dom/server";
import { expect, it } from "vitest";
import { Button, ButtonLink } from "./button";
it("폼 동작과 페이지 이동에 맞는 요소를 그린다", () => {
  expect(render(<Button disabled>준비 중</Button>)).toMatch(/<button[^>]*disabled/);
  expect(render(<ButtonLink href="/login">시작하기</ButtonLink>)).toContain('href="/login"');
});

import { expect, it } from "vitest";
import { renderToStaticMarkup as render } from "react-dom/server";
import { TopNav } from "./top-nav";
it("세션에 맞는 주소로 이동한다", () => {
  expect(render(<TopNav signedIn />)).toContain('href="/settings"');
  const publicNav = render(<TopNav signedIn={false} />);
  expect(publicNav).toContain('href="/login"');
  expect(publicNav).not.toContain('href="/settings"');
});
it("프로 회원 메뉴는 세 화면 사이에서 요금제를 유지하고 공개 메뉴는 독립적이다", () => {
  const links = render(<TopNav signedIn plan="pro" />);
  for (const path of ["/dashboard", "/upload", "/settings"])
    expect(links).toContain('href="' + path + '?plan=pro"');
  expect(render(<TopNav plan="pro" />)).not.toContain("plan=pro");
});

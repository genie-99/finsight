import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { ConsentForm } from "./consent-form";

it("네 가지 개별 필수 동의와 전체 선택을 빈 체크박스로 보여준다", () => {
  const html = renderToStaticMarkup(<ConsentForm />);
  expect(html.match(/type="checkbox"/g)).toHaveLength(5);
  expect(html.match(/required=""/g)).toHaveLength(4);
  expect(html).not.toContain("checked=");
  for (const label of [
    "모두 동의해요",
    "만 19세 이상",
    "이용약관",
    "개인정보 수집·이용",
    "개인정보 해외 이전",
  ]) {
    expect(html).toContain(label);
  }
  expect(html).toMatch(/<button[^>]*disabled[^>]*>동의하고 시작하기/);
  expect(html).toContain('action="/upload"');
});

it("실제 가입은 현재 약관 버전과 개별 필수 동의 값을 서버에 제출한다", () => {
  const html = renderToStaticMarkup(<ConsentForm action={async () => {}} />);
  for (const id of ["age", "terms", "privacy", "transfer"]) expect(html).toContain(`name="${id}"`);
  expect(html).toMatch(/name="termsVersion"[^>]*value="2026-12-08"/);
  expect(html).not.toContain('action="/upload"');
});

it("약관과 처리방침, 해외 이전 상세 및 나가기 경로를 제공한다", () => {
  const html = renderToStaticMarkup(<ConsentForm />);
  expect(html).toContain('href="/terms"');
  expect(html).toContain('href="/privacy"');
  expect(html).toMatch(/<details[\s\S]+가맹점 이름, 지출 집계와 절약 후보[\s\S]+<\/details>/);
  for (const text of ["Anthropic", "목적", "보관 기간", "공개 전 입력", "동의하지 않으면"])
    expect(html).toContain(text);
  expect(html).toContain('href="/sample"');
});

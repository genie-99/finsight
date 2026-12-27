import { renderToStaticMarkup as render } from "react-dom/server";
import { expect, it } from "vitest";
import Privacy from "./privacy/page";
import Terms from "./terms/page";
import nextConfig from "../../next.config";
import { unstable_getResponseFromNextConfig } from "next/experimental/testing/server";
it("법률 검토 상태와 확정되지 않은 국외 이전 보관 기간을 밝힌다", () => {
  for (const Page of [Privacy, Terms]) expect(render(<Page />)).toContain("법률 검토 전 초안이에요.");
  const html = render(<Privacy />);
  for (const text of ["Anthropic", "가맹점 이름, 지출 집계와 절약 후보", "보관 기간", "공개 전 입력"])
    expect(html).toContain(text);
});

it("이용약관에서 첫 결제 환불 조건과 설정의 취소·탈퇴 경로를 안내한다", () => {
  const html = render(<Terms />);
  for (const text of ["6,900원", "자동 갱신", "7일", "사용했더라도", "남은 기간", 'href="/settings"']) {
    expect(html).toContain(text);
  }
});

it("처리방침에 저장 항목, 브라우저에서만 읽는 원본, 삭제 범위와 설정 경로를 표시한다", () => {
  const html = render(<Privacy />);
  for (const text of ["명세서 원본", "브라우저", "카드 별칭", "사용 횟수", "탈퇴", 'href="/settings"']) {
    expect(html).toContain(text);
  }
});

it.each(["/terms", "/settings", "/api/insights"])("%s 응답의 보안 헤더는 삽입과 콘텐츠 추측을 막는다", async path => {
  const response = await unstable_getResponseFromNextConfig({ url: "https://fixture.test" + path, nextConfig });
  expect(response.headers.get("content-security-policy")).toContain("frame-ancestors 'none'");
  expect(response.headers.get("x-content-type-options")).toBe("nosniff");
  expect(response.headers.get("referrer-policy")).toBe("no-referrer");
});

it("계좌 명세서에서 저장하는 항목과 저장하지 않는 항목, 이름 가리기의 한계를 밝힌다", () => {
  const privacy = render(<Privacy />);
  for (const text of ["출금 날짜", "계좌이체", "계좌 별칭", "잔액", "계좌번호", "예금주", "송금 상대", "드물게", "체크카드 취소"]) {
    expect(privacy).toContain(text);
  }
  const terms = render(<Terms />);
  expect(terms).toContain("카드·계좌 명세서");
  expect(terms).toContain("본인의");
});

import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { SettingsCards } from "./settings-cards";

it("남은 업로드 횟수와 초기화 날짜를 보여주고 무료에는 요약 사용량을 숨긴다", () => {
  const html = renderToStaticMarkup(
    <SettingsCards
      serviceOpen
      uploadQuota={{ used: 1, limit: 1 }}
      insightQuota={null}
      resetsOn="2027-01-01"
    />,
  );
  expect(html).toContain("0회 남음");
  expect(html).toContain("2027년 1월 1일");
  expect(html).toContain("업로드 시도");
  expect(html).not.toContain("요약 시도");
});

it("프로에는 업로드와 요약의 남은 횟수를 각각 표시한다", () => {
  const html = renderToStaticMarkup(
    <SettingsCards
      serviceOpen
      uploadQuota={{ used: 1, limit: 5 }}
      insightQuota={{ used: 2, limit: 5 }}
      resetsOn="2027-01-01"
    />,
  );
  expect(html).toContain("4회 남음");
  expect(html).toContain("3회 남음");
  expect(html).toContain("요약 시도");
  expect(html).toContain("6,900원");
});

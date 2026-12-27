import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { InsightButton, requestInsight } from "./insight-button";

afterEach(() => vi.unstubAllGlobals());

it("회원은 횟수가 남으면 월 요약을 만들거나 다시 만들 수 있다", () => {
  const initial = renderToStaticMarkup(<InsightButton month="2026-12" remaining={1} hasInsight={false} />);
  expect(initial).toContain("요약 만들기");
  expect(initial).not.toContain("disabled");
  const exhausted = renderToStaticMarkup(<InsightButton month="2026-12" remaining={0} hasInsight />);
  expect(exhausted).toContain("요약 다시 만들기");
  expect(exhausted).toContain("disabled");
});
it("요약 요청에는 선택한 달만 보내고 횟수 오류를 화면에 돌려준다", async () => {
  const send = vi.fn().mockResolvedValue(Response.json({ message: "이번 달 횟수를 다 썼어요." }, { status: 429 }));
  vi.stubGlobal("fetch", send);
  await expect(requestInsight("2026-11")).rejects.toThrow("이번 달 횟수를 다 썼어요.");
  expect(send).toHaveBeenCalledWith("/api/insights", expect.objectContaining({
    method: "POST", body: JSON.stringify({ month: "2026-11" }),
  }));
});

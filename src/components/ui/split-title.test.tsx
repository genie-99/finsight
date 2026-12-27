import { expect, it } from "vitest";
import { renderToStaticMarkup as render } from "react-dom/server";
import { SplitTitle } from "./split-title";
it("선택한 단계의 제목을 만든다", () =>
  expect(render(<SplitTitle level={2} lead="요금." rest="필요할 때만 프로." />)).toContain(
    "<h2>요금. <span>필요할 때만 프로.</span></h2>",
  ));

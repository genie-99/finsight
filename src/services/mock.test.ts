import { expect, it } from "vitest";
import { mockDashboard } from "./mock";

it("mock에서만 pro를 정확히 지정했을 때 프로 화면을 준다", () => {
  for (const plan of [undefined, "", "PRO", "unknown", "free"]) {
    expect(mockDashboard({ plan, month: "2026-09" })).toMatchObject({
      plan: "free",
      month: "2026-11",
      insight: null,
    });
  }
  expect(mockDashboard({ plan: "pro", month: "2026-09" })).toMatchObject({ plan: "pro", month: "2026-09" });
});

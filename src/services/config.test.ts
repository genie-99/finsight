import { afterEach, expect, it, vi } from "vitest";
import { isServiceOpen } from "./config";

afterEach(() => vi.unstubAllEnvs());
it("요청 시점의 정확한 true 값만 공개로 해석한다", () => {
  for (const [value, expected] of [
    [undefined, false],
    ["false", false],
    ["TRUE", false],
    ["true", true],
    ["", false],
  ] as const) {
    vi.stubEnv("SERVICE_OPEN", value);
    expect(isServiceOpen()).toBe(expected);
  }
});

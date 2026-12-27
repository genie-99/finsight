import { expect, it } from "vitest";
import { allRequiredAgreed } from "./consent";

it("필수 항목 네 개가 전부 선택돼야 동의가 완료된다", () => {
  for (let mask = 0; mask < 16; mask++) {
    const checked = [0, 1, 2, 3].map((index) => Boolean(mask & (1 << index)));
    expect(allRequiredAgreed(checked)).toBe(mask === 15);
  }
});

it("빈 목록이나 일부 항목만 있는 목록으로는 가입할 수 없다", () => {
  expect(allRequiredAgreed([])).toBe(false);
  expect(allRequiredAgreed([true, true, true])).toBe(false);
});

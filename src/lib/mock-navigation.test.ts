import { expect, it } from "vitest";
import { mockMemberHref } from "./mock-navigation";

it("프로 미리보기에서만 회원 주소에 요금제를 붙인다", () => {
  expect(mockMemberHref("/upload", "pro")).toBe("/upload?plan=pro");
  expect(mockMemberHref("/dashboard", "pro")).toBe("/dashboard?plan=pro");
  expect(mockMemberHref("/settings", "free")).toBe("/settings");
});

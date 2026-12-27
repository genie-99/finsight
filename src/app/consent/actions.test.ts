import { expect, it, vi } from "vitest";
import { acceptTerms } from "./actions";
import { saveAgreements } from "@/services/auth";
vi.mock("@/services/auth", () => ({ saveAgreements: vi.fn() }));

it.each([
  ["closed", "/settings"], ["anonymous", "/login"], ["invalid", "/consent?error=agreements"], ["saved", "/dashboard"],
] as const)("서버 동의 결과 %s에 맞는 화면으로 보낸다", async (result, path) => {
  vi.mocked(saveAgreements).mockResolvedValue(result);
  await expect(acceptTerms(new FormData())).rejects.toMatchObject({ digest: expect.stringContaining(`;${path};`) });
});

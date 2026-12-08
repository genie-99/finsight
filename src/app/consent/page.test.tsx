import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import Consent from "./page";

afterEach(() => vi.unstubAllEnvs());

it("공개 전 가입 동의 주소는 샘플로 돌려보낸다", () => {
  vi.stubEnv("SERVICE_OPEN", "false");
  expect(Consent).toThrow(expect.objectContaining({ digest: expect.stringContaining(";/sample;") }));
});

it("공개되면 가입 동의를 표시한다", () => {
  vi.stubEnv("SERVICE_OPEN", "true");
  expect(renderToStaticMarkup(<Consent />)).toContain("모두 동의해요");
});

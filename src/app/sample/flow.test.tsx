import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import Home from "../page";
import Sample from "./page";
import Dashboard from "../dashboard/page";

afterEach(() => vi.unstubAllEnvs());

it("공개 전에는 대시보드에서 공개 샘플로 이동한다", async () => {
  vi.stubEnv("SERVICE_OPEN", "false");
  expect(renderToStaticMarkup(<Home />)).toContain("출시 준비 중");
  await expect(Dashboard({ searchParams: Promise.resolve({}) })).rejects.toMatchObject({
    digest: expect.stringContaining("/sample"),
  });
});

it("공개 샘플은 예시임을 알리고 무료 계정 응답에서는 유료 상세를 뺀다", async () => {
  vi.stubEnv("SERVICE_OPEN", "true");
  const example = renderToStaticMarkup(await Sample({ searchParams: Promise.resolve({}) }));
  expect(example).toContain("샘플이에요");
  expect(example).toContain("Adobe");
  const free = renderToStaticMarkup(await Dashboard({ searchParams: Promise.resolve({}) }));
  expect(free).toContain("호텔스닷컴");
  expect(free).not.toContain("Adobe");
});

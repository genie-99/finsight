import { createClient } from "@supabase/supabase-js";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import Upload from "./page";
import * as auth from "@/services/auth";

afterEach(() => vi.unstubAllEnvs());

it.each([["", "로컬 규칙"], ["synthetic-test-only", "Claude"]] as const)(
  "동의를 마친 회원에게 현재 분류 방식 %s을 표시한다", async (key, label) => {
    const access = vi.spyOn(auth, "getMemberPageAccess").mockResolvedValue({
      status: "ready", userId: "fixture-member", client: createClient("https://synthetic.invalid", "fixture-key"),
    });
    vi.stubEnv("ANTHROPIC_API_KEY", key);
    vi.stubEnv("VERCEL_ENV", undefined);
    try {
      expect(renderToStaticMarkup(await Upload({ searchParams: Promise.resolve({}) }))).toContain(label);
    } finally {
      access.mockRestore();
    }
  },
);

it("공개 전 요청은 업로드 영역을 렌더링하기 전에 샘플로 보낸다", async () => {
  vi.stubEnv("SERVICE_OPEN", "false");
  await expect(async () => Upload({ searchParams: Promise.resolve({ plan: "pro" }) })).rejects.toMatchObject({
    digest: expect.stringContaining(";/sample;"),
  });
});

it("공개된 미리보기에서 예시 명세서를 고를 수 있다", async () => {
  vi.stubEnv("SERVICE_OPEN", "true");
  const html = renderToStaticMarkup(await Upload({ searchParams: Promise.resolve({}) }));
  expect(html).toContain("명세서 올리기");
  expect(html).toContain("열 직접 선택");
  expect(html).not.toContain('type="file"');
});

it.each([
  ["pro", "/dashboard?plan=pro", 4],
  [["pro", "pro"], "/dashboard", 1],
  ["unknown", "/dashboard", 1],
] as const)("업로드 화면이 %s 요금제의 메뉴와 남은 횟수를 표시한다", async (plan, dashboard, count) => {
  vi.stubEnv("SERVICE_OPEN", "true");
  const query = { plan: typeof plan === "string" ? plan : [...plan] };
  const html = renderToStaticMarkup(await Upload({ searchParams: Promise.resolve(query) }));
  expect(html).toContain('href="' + dashboard + '"');
  expect(html).toContain("이번 달 업로드 " + count + "회 남음");
  expect(html).not.toContain("Adobe");
});

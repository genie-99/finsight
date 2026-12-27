import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import Home from "../page";
import Sample from "./page";
import Dashboard from "../dashboard/page";
import Upload from "../upload/page";
import Settings from "../settings/page";

const requestClient = vi.hoisted(() => vi.fn());
vi.mock("@/services/supabase", async (original) => ({
  ...await original<typeof import("@/services/supabase")>(),
  createRequestClient: requestClient,
}));

afterEach(() => {
  vi.unstubAllEnvs();
  requestClient.mockReset();
});

function account(signedIn: boolean, termsVersion: string | null = null) {
  vi.stubEnv("SUPABASE_URL", "https://fixture.supabase.test");
  vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "synthetic-public-key");
  const user = signedIn ? { id: "fixture-member" } : null;
  const profile = termsVersion ? { terms_version: termsVersion } : null;
  const maybeSingle = async () => ({ data: profile, error: null });
  requestClient.mockResolvedValue({
    auth: { getUser: async () => ({ data: { user }, error: null }) },
    from: (table: string) => {
      if (table === "profiles") return { select: () => ({ eq: () => ({ maybeSingle }) }) };
      const empty = { data: [], error: null };
      const query = {
        select: () => query, eq: () => query, order: () => query, gte: () => query,
        lt: async () => empty, range: async () => empty,
      };
      return query;
    },
  });
}

const memberRequest = () => ({ searchParams: Promise.resolve({ plan: "pro" }) });
const redirectsTo = (path: string) => ({ digest: expect.stringContaining(`;${path};`) });

it("공개 전에는 대시보드에서 공개 샘플로 이동한다", async () => {
  vi.stubEnv("SERVICE_OPEN", "false");
  expect(renderToStaticMarkup(<Home />)).toContain("출시 준비 중");
  await expect(Dashboard({ searchParams: Promise.resolve({}) })).rejects.toMatchObject({
    digest: expect.stringContaining("/sample"),
  });
});

it("키 없는 무료 체험은 샘플로 이동하며 유료 상세를 숨긴다", async () => {
  vi.stubEnv("SERVICE_OPEN", "true");
  const example = renderToStaticMarkup(await Sample({ searchParams: Promise.resolve({}) }));
  expect(example).toContain("샘플이에요");
  expect(example).toContain("Adobe");
  await expect(Dashboard({ searchParams: Promise.resolve({}) })).rejects.toMatchObject(redirectsTo("/sample?plan=free"));
  const free = renderToStaticMarkup(await Sample({ searchParams: Promise.resolve({ plan: "free" }) }));
  expect(free).toContain("호텔스닷컴");
  expect(free).not.toContain("Adobe");
});

it.each([
  ["비로그인", false, null, "/login"],
  ["동의 없음", true, null, "/consent"],
  ["이전 약관", true, "2026-12-08", "/consent"],
] as const)("%s 상태에서는 업로드와 로그인 후 대시보드 모두 접근을 제한한다", async (_, signedIn, version, path) => {
  vi.stubEnv("SERVICE_OPEN", "true");
  account(signedIn, version);
  for (const page of [Upload, Dashboard]) {
    await expect(page(memberRequest())).rejects.toMatchObject(redirectsTo(path));
  }
});

it("공개를 멈추면 로그인한 회원은 설정으로 이동해 로그아웃할 수 있다", async () => {
  vi.stubEnv("SERVICE_OPEN", "false");
  account(true);
  for (const page of [Upload, Dashboard]) {
    await expect(page(memberRequest())).rejects.toMatchObject(redirectsTo("/settings"));
  }
  const settings = renderToStaticMarkup(await Settings(memberRequest()));
  expect(settings).toMatch(/<button[^>]*>로그아웃<\/button>/);
  expect(settings).not.toContain("sample@example.com");
  account(false);
  await expect(Settings(memberRequest())).rejects.toMatchObject(redirectsTo("/login"));
});

it("동의를 마친 실제 계정에서는 예시 업로드와 주소의 프로 요금제를 적용하지 않는다", async () => {
  vi.stubEnv("SERVICE_OPEN", "true");
  account(true, "2026-12-27");
  await expect(Dashboard(memberRequest())).rejects.toMatchObject(redirectsTo("/upload"));
  const upload = renderToStaticMarkup(await Upload(memberRequest()));
  expect(upload).toContain("명세서");
  expect(upload).toContain('href="/sample"');
  expect(upload).not.toMatch(/예시 파일|plan=pro|회 남음/);
});

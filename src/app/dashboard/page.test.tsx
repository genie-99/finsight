import { createHmac, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { TERMS_VERSION } from "@/lib/consent";
import DashboardPage from "./page";

const requestClient = vi.hoisted(() => vi.fn());
vi.mock("@/services/supabase", () => ({ createRequestClient: requestClient }));

const memberId = "00000000-0000-4000-8000-000000000001";
const product = "synthetic-product";
const key = randomUUID();
const requests: URL[] = [];
const billing = vi.fn<typeof fetch>();

function row(merchant: string, amount: number, date: string) {
  return { source: "가상카드", merchant, amount_krw: amount, category: "기타",
    occurred_on: date, subscription_kind: null };
}
const records = [
  ...Array.from({ length: 1000 }, () => row("가상 정류장", 100, "2026-12-01")),
  ...Array(2).fill(row("공개할 가상 서점", 20000, "2026-12-02")),
  ...Array(2).fill(row("숨길 가상 식당", 12000, "2026-11-03")),
  row("오래된 가상 거래", 77777, "2026-09-01"),
];

function account({ signedIn = true, consent = true, transactions = records, failTable = "" } = {}) {
  const client = createClient("https://synthetic.invalid", "synthetic-public", {
    auth: { persistSession: false },
    global: { fetch: async (input, init) => {
      const url = new URL(String(input));
      requests.push(url);
      const table = url.pathname.split("/").at(-1);
      const query = url.searchParams;
      if (query.get("user_id") !== "eq." + memberId || table === failTable) {
        return Response.json({ code: "XX000" }, { status: 400 });
      }
      if (table === "profiles") return Response.json(consent ? [{ terms_version: TERMS_VERSION }] : []);
      if (table === "transactions") {
        const offset = Number(query.get("offset"));
        return Response.json(transactions.slice(offset, offset + Number(query.get("limit"))));
      }
      if (table === "ai_attempts") return Response.json([{ kind: "upload" }, { kind: "insight" }, { kind: "insight" }]);
      if (table === "insights") {
        const proof = createHmac("sha256", key).update("finsight/analysis-storage/v1").digest("hex");
        if (new Headers(init?.headers).get("x-finsight-storage") !== proof) return Response.json([]);
        return Response.json(query.get("month") === "eq.2026-11" ? [{
          month: "2026-11", body: { summary: "가상 월별 요약", tips: [] }, created_at: "2026-12-01T15:00:00Z",
        }] : []);
      }
      throw new Error("예상하지 않은 테이블");
    } },
  });
  requestClient.mockResolvedValue({
    auth: { getUser: async () => ({ data: { user: signedIn ? { id: memberId } : null }, error: null }) },
    from: client.from.bind(client),
  });
}

function subscription(end: string) {
  billing.mockImplementation(async () => Response.json({
    items: [{ id: "00000000-0000-4000-8000-000000000002", customer: { external_id: memberId },
      product_id: product, status: "active", current_period_end: end, ends_at: null, ended_at: null }],
    pagination: { max_page: 1 },
  }));
}

type Query = Record<string, string | string[]>;
const page = (query: Query = {}) => DashboardPage({ searchParams: Promise.resolve(query) });
const html = async (query?: Query) => renderToStaticMarkup(await page(query));
const redirectsTo = (path: string) => ({ digest: expect.stringContaining(";" + path + ";307;") });

beforeEach(() => {
  requests.length = 0;
  vi.setSystemTime(new Date("2026-12-31T15:00:00Z"));
  vi.stubEnv("SERVICE_OPEN", "true");
  vi.stubEnv("FINSIGHT_STORAGE_KEY", key);
  vi.stubEnv("POLAR_ACCESS_TOKEN", "synthetic-token");
  vi.stubEnv("POLAR_PRO_PRODUCT_ID", product);
  vi.stubEnv("POLAR_SERVER", "sandbox");
  vi.stubGlobal("fetch", billing);
  billing.mockImplementation(async () => Response.json({ items: [], pagination: { max_page: 0 } }));
  account();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

it.each([
  [false, false, false, "/sample"], [false, true, true, "/settings"],
  [true, false, false, "/login"], [true, true, false, "/consent"],
] as const)("공개 %s · 로그인 %s · 동의 %s이면 %s로 이동한다", async (open, signedIn, consent, path) => {
  vi.stubEnv("SERVICE_OPEN", String(open));
  account({ signedIn, consent });
  await expect(page({ plan: "pro" })).rejects.toMatchObject(redirectsTo(path));
  expect(requests.every(url => url.pathname.endsWith("/profiles"))).toBe(true);
  expect(billing).not.toHaveBeenCalled();
});

it("연결 전 체험은 선택한 요금제와 달만 샘플 주소로 전달한다", async () => {
  requestClient.mockResolvedValue(null);
  await expect(page({ plan: "pro", month: "2026-11", user_id: "other" }))
    .rejects.toMatchObject(redirectsTo("/sample?plan=pro&month=2026-11"));
  await expect(page({ plan: ["pro", "free"] })).rejects.toMatchObject(redirectsTo("/sample?plan=free"));
  expect(billing).not.toHaveBeenCalled();
});

it("본인 거래가 비어 있으면 업로드 화면으로 보낸다", async () => {
  account({ transactions: [] });
  await expect(page()).rejects.toMatchObject(redirectsTo("/upload"));
  expect(requests.some(url => url.pathname.endsWith("/transactions"))).toBe(true);
});

it.each(["무료", "만료", "조회 실패"])("%s는 쿼리와 무관하게 본인 거래의 무료 범위와 이번 달 횟수만 보여준다", async state => {
  if (state === "만료") subscription("2026-12-31T14:59:59Z");
  if (state === "조회 실패") billing.mockImplementation(async () => new Response(null, { status: 503 }));
  const result = await html({ plan: "pro", user_id: "other", month: "2026-09" });
  expect(result).toContain("2026년 12월 순지출");
  expect(result).toContain("140,000원");
  expect(result).toContain("거래 1002건");
  expect(result).toContain("확인할 결제 2건");
  expect(result).toContain("공개할 가상 서점");
  expect(result).toContain("이번 달 0회 남음");
  expect(result).toContain("2027년 2월 1일");
  expect(result).not.toMatch(/숨길 가상 식당|77,777원|가상 월별 요약|plan=pro/);
  expect(result.includes("구독 상태를 확인하지 못했어요")).toBe(state === "조회 실패");
  expect(requests.some(url => url.pathname.endsWith("/insights"))).toBe(false);
  const transactionPages = requests.filter(url => url.pathname.endsWith("/transactions"));
  expect(transactionPages.map(url => [url.searchParams.get("offset"), url.searchParams.get("limit")]))
    .toEqual([["0", "1000"], ["1000", "1000"]]);
  const usage = requests.find(url => url.pathname.endsWith("/ai_attempts"))!.searchParams;
  expect(usage.get("status")).toBe("eq.succeeded");
  expect(usage.getAll("started_at").map(value => {
    const [operator, timestamp] = value.split(/\.(.*)/s);
    return [operator, new Date(timestamp).toISOString()];
  })).toEqual([["gte", "2026-12-31T15:00:00.000Z"], ["lt", "2027-01-31T15:00:00.000Z"]]);
  expect(new URL(String(billing.mock.calls[0][0])).searchParams.get("external_customer_id")).toBe(memberId);
});

it("활성 프로는 선택한 달에 저장된 요약과 실제 성공 횟수를 표시한다", async () => {
  subscription("2027-02-01T00:00:00Z");
  const november = await html({ month: "2026-11", plan: "free" });
  for (const expected of ["2026년 11월 순지출", "숨길 가상 식당", "가상 월별 요약", "2026년 12월 2일",
    "명세서 올리기 · 이번 달 4회 남음", "AI 요약 · 이번 달 3회 남음"]) expect(november).toContain(expected);
  expect(november).not.toContain("plan=");
  const december = await html({ month: ["bad", "2026-11"] });
  expect(december).toContain("2026년 12월 순지출");
  expect(december).not.toContain("가상 월별 요약");
});

it.each(["transactions", "ai_attempts", "insights"])("%s 조회 오류를 빈 계정이나 빈 요약으로 표시하지 않는다", async table => {
  account({ failTable: table });
  subscription("2027-02-01T00:00:00Z");
  await expect(page()).rejects.toMatchObject({ reason: "database" });
});

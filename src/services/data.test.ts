import { createHash, createHmac, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ClassifiedTransaction } from "@/types/transaction";
import { deleteAllData, failAiAttempt, readMemberTransactions, replaceTransactions, saveInsight, startAiAttempt } from "./data";

const auth = vi.hoisted(() => ({ access: vi.fn(), member: vi.fn() }));
vi.mock("./auth", () => ({ getAccess: auth.access, getMemberSession: auth.member }));

const upload = { kind: "upload" as const, source: "가상카드 12345678",
  period: { from: "2026-11-01", to: "2026-11-30" }, unreadRowCount: 1 };
const record = { occurredOn: "2026-11-01", merchant: "가상상점 12345678", amountKrw: -50000,
  source: upload.source, subscriptionKind: null, category: "기타", ignored: "제외할 열" } as const;
const id = "00000000-0000-4000-8000-000000000001";
const requests: { path: string; headers: Headers; body: unknown }[] = [];
let response: Response;
const seed = randomUUID();

beforeEach(() => {
  requests.length = 0;
  response = Response.json({ status: "started", id });
  vi.stubEnv("ANTHROPIC_API_KEY", "");
  vi.stubEnv("FINSIGHT_STORAGE_KEY", seed);
  const client = createClient("https://synthetic.invalid", "synthetic-publishable", {
    auth: { persistSession: false },
    global: { fetch: async (input, init) => {
      requests.push({ path: new URL(String(input)).pathname, headers: new Headers(init?.headers),
        body: init?.body ? JSON.parse(String(init.body)) : null });
      return response;
    } },
  });
  auth.access.mockResolvedValue({ status: "ready", userId: id, client });
  auth.member.mockResolvedValue({ userId: id, client });
});
it("AI 키가 없어도 저장 증명을 만들고 저장 키가 없으면 요청을 보내지 않는다", async () => {
  await expect(startAiAttempt("free", upload)).resolves.toBe(id);
  vi.stubEnv("FINSIGHT_STORAGE_KEY", "");
  vi.stubEnv("ANTHROPIC_API_KEY", seed);
  await expect(startAiAttempt("free", upload)).rejects.toMatchObject({ status: 503 });
  expect(requests).toHaveLength(1);
});

it("안정된 순서로 본인 거래의 마지막 페이지까지 읽고 뒷 페이지 오류를 빈 결과로 삼지 않는다", async () => {
  const urls: URL[] = [];
  const row = { occurred_on: "2026-11-01", merchant: "가상상점", amount_krw: 5000,
    category: "기타", subscription_kind: null, source: "가상 별칭" };
  const client = createClient("https://synthetic.invalid", "synthetic-publishable", {
    auth: { persistSession: false }, global: { fetch: async input => {
      const url = new URL(String(input));
      urls.push(url);
      if (url.searchParams.get("offset") === "1000") return response;
      return Response.json(Array.from({ length: 1000 }, () => row));
    } },
  });
  response = Response.json([{ ...row, amount_krw: -1000 }]);
  const member = { client, userId: id };
  const rows = await readMemberTransactions(member);
  expect(rows).toHaveLength(1001);
  expect(rows.at(-1)).toEqual({ occurredOn: row.occurred_on, merchant: row.merchant, amountKrw: -1000,
    category: "기타", subscriptionKind: null, source: row.source });
  expect(urls.every(url => url.searchParams.get("user_id") === "eq." + id && url.searchParams.get("order") === "id.asc")).toBe(true);
  response = Response.json({ code: "XX000" }, { status: 400 });
  await expect(readMemberTransactions(member)).rejects.toMatchObject({ status: 500 });
});
afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });

it("세션으로 시작한 업로드에는 확인 기간과 서버의 요금제만 보내고 결과의 허용 필드만 저장한다", async () => {
  expect(await startAiAttempt("free", upload)).toBe(id);
  expect(requests[0].path).toBe("/rest/v1/rpc/start_ai_attempt");
  expect(requests[0].body).toEqual({ p_kind: "upload", p_plan: "free", p_source: "가상카드 ****",
    p_from: "2026-11-01", p_to: "2026-11-30", p_unread: 1 });
  // DB에는 이 파생값의 SHA-256 지문만 등록한다.
  const proof = createHmac("sha256", seed).update("finsight/analysis-storage/v1").digest("hex");
  expect(createHash("sha256").update(requests[0].headers.get("x-finsight-storage")!).digest("hex"))
    .toBe(createHash("sha256").update(proof).digest("hex"));
  response = new Response(null, { status: 204 });
  await replaceTransactions(id, upload, [record] satisfies ClassifiedTransaction[]);
  expect(requests[1].body).toEqual({ p_attempt: id, p_source: "가상카드 ****",
    p_from: "2026-11-01", p_to: "2026-11-30", p_unread: 1,
    p_rows: [{ occurred_on: "2026-11-01", merchant: "가상상점 ****", amount_krw: -50000,
      category: "기타", subscription_kind: null }] });
  await saveInsight(id, { month: "2026-11", summary: "가상의 요약", tips: [] });
  expect(requests[2].body).toEqual({ p_attempt: id, p_month: "2026-11", p_body: { summary: "가상의 요약", tips: [] } });
});

it.each([["closed", 503], ["unconfigured", 503], ["anonymous", 401], ["consent", 403]] as const)(
  "접근 상태가 %s이면 실제 저장을 시작하지 않는다", async (status, code) => {
    auth.access.mockResolvedValue({ status });
    await expect(startAiAttempt("pro", { kind: "insight" })).rejects.toMatchObject({ status: code });
    expect(requests).toHaveLength(0);
  },
);

it.each([["usage_limit", 429], ["attempt_limit", 429], ["busy", 409], ["overlap", 409], ["pro_required", 403]] as const)(
  "DB의 %s 거절을 구분한다", async (reason, status) => {
    response = Response.json({ status: reason });
    await expect(startAiAttempt("pro", upload)).rejects.toMatchObject({ reason, status });
  },
);

it("서버 증명이 없거나 DB 오류가 발생하면 저장 성공으로 처리하지 않는다", async () => {
  vi.stubEnv("FINSIGHT_STORAGE_KEY", "");
  await expect(startAiAttempt("free", upload)).rejects.toMatchObject({ status: 503 });
  expect(requests).toHaveLength(0);
  vi.stubEnv("ANTHROPIC_API_KEY", "");
  vi.stubEnv("FINSIGHT_STORAGE_KEY", seed);
  response = Response.json({ code: "PT409", message: "attempt_inactive" }, { status: 409 });
  await expect(replaceTransactions(id, upload, [record])).rejects.toMatchObject({ status: 409, reason: "attempt_inactive" });
  response = Response.json({ code: "XX000", message: "synthetic error" }, { status: 500 });
  await expect(saveInsight(id, { month: "2026-11", summary: "요약", tips: [] })).rejects.toMatchObject({ status: 500 });
});

it("분석이 닫혀 있어도 로그인한 회원은 시도를 실패 처리하고 데이터를 한 번의 RPC로 삭제한다", async () => {
  auth.access.mockResolvedValue({ status: "closed" });
  vi.stubEnv("ANTHROPIC_API_KEY", "");
  response = new Response(null, { status: 204 });
  await failAiAttempt(id);
  expect(requests[0].body).toEqual({ status: "failed" });
  response = new Response(null, { status: 204 });
  await deleteAllData();
  expect(requests[1].path).toBe("/rest/v1/rpc/delete_analysis_data");
  expect(auth.access).not.toHaveBeenCalled();
  response = Response.json({ code: "XX000", message: "synthetic error" }, { status: 500 });
  await expect(deleteAllData()).rejects.toMatchObject({ status: 500 });
  auth.member.mockResolvedValue(null);
  await expect(deleteAllData()).rejects.toMatchObject({ status: 401 });
});

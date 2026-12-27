import "server-only";
import { createHmac } from "node:crypto";
import { z } from "zod";
import { maskSensitiveNumbers } from "@/lib/masking";
import { shiftMonth } from "@/lib/stats";
import type { AnalysisRequest } from "@/types/api";
import type { Insight, Plan } from "@/types/dashboard";
import type { ClassifiedTransaction } from "@/types/transaction";
import { getAccess, getMemberSession, type MemberSession } from "./auth";

type Statement = Pick<AnalysisRequest, "source" | "period" | "unreadRowCount">;
type Attempt = ({ kind: "upload" } & Statement) | { kind: "insight" };

const errors = {
  closed: [503, "지금은 분석할 수 없어요."],
  unconfigured: [503, "분석 저장 연결을 준비하고 있어요."],
  anonymous: [401, "다시 로그인해 주세요."],
  consent: [403, "필수 항목에 동의해 주세요."],
  pro_required: [403, "프로 구독이 필요해요."],
  busy: [409, "잠시 뒤 대시보드에서 저장됐는지 확인해 주세요."],
  overlap: [409, "기존 내역을 보존했어요. 표시된 행을 고친 뒤 다시 올려주세요."],
  attempt_inactive: [409, "분석이 취소됐어요."],
  attempt_limit: [429, "이번 달 시도 횟수를 다 썼어요."],
  usage_limit: [429, "이번 달 사용 횟수를 다 썼어요."],
  invalid_statement: [400, "명세서 기간과 거래를 확인해 주세요."],
  database: [500, "분석 내역을 처리하지 못했어요."],
  delete_failed: [500, "삭제하지 못했어요."],
} as const;

export class StorageError extends Error {
  readonly status: number;

  constructor(readonly reason: keyof typeof errors) {
    const [status, message] = errors[reason];
    super(message);
    this.status = status;
  }
}

export function storageProof() {
  const key = process.env.FINSIGHT_STORAGE_KEY?.trim();
  if (!key) throw new StorageError("unconfigured");
  // 원본 저장 키는 서버에만 두고 DB는 파생값의 지문을 확인한다.
  return createHmac("sha256", key).update("finsight/analysis-storage/v1").digest("hex");
}

async function storageRpc(name: string, params: Record<string, unknown>) {
  const access = await getAccess();
  if (access.status !== "ready") throw new StorageError(access.status);
  const { data, error } = await access.client.rpc(name, params).setHeader("x-finsight-storage", storageProof());
  if (!error) return data;
  if (error.code === "42501") throw new StorageError("unconfigured");
  if (error.code === "PT400") throw new StorageError("invalid_statement");
  if (error.code === "PT409" && (error.message === "attempt_inactive" || error.message === "overlap")) {
    throw new StorageError(error.message);
  }
  throw new StorageError("database");
}

function statementParams({ source, period, unreadRowCount }: Statement) {
  return { p_source: maskSensitiveNumbers(source), p_from: period.from, p_to: period.to, p_unread: unreadRowCount };
}

/** plan은 서버가 확인한 구독 결과다. 사용자는 세션과 auth.uid()로만 정한다. */
export async function startAiAttempt(plan: Plan, attempt: Attempt): Promise<string> {
  const result = await storageRpc("start_ai_attempt", {
    p_kind: attempt.kind, p_plan: plan, ...(attempt.kind === "upload" ? statementParams(attempt) : {}),
  });
  switch (result?.status) {
    case "started":
      if (typeof result.id === "string" && result.id) return result.id;
      break;
    case "pro_required":
    case "busy":
    case "overlap":
    case "attempt_limit":
    case "usage_limit":
      throw new StorageError(result.status);
  }
  throw new StorageError("database");
}

export async function replaceTransactions(id: string, statement: Statement, rows: readonly ClassifiedTransaction[]) {
  await storageRpc("replace_transactions", {
    p_attempt: id, ...statementParams(statement),
    p_rows: rows.map(row => ({
      occurred_on: row.occurredOn, merchant: maskSensitiveNumbers(row.merchant), amount_krw: row.amountKrw,
      category: row.category, subscription_kind: row.subscriptionKind,
    })),
  });
}

export async function saveInsight(id: string, { month, summary, tips }: Pick<Insight, "month" | "summary" | "tips">) {
  await storageRpc("save_insight", { p_attempt: id, p_month: month, p_body: { summary, tips } });
}

export async function readMemberTransactions({ client, userId }: MemberSession) {
  const rows: ClassifiedTransaction[] = [];
  const pageSize = 1000;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await client.from("transactions")
      .select("source,occurred_on,merchant,amount_krw,category,subscription_kind")
      .eq("user_id", userId).order("id").range(offset, offset + pageSize - 1);
    if (error || !data) throw new StorageError("database");
    for (const row of data) {
      rows.push({ source: row.source, occurredOn: row.occurred_on, merchant: row.merchant,
        amountKrw: row.amount_krw, category: row.category, subscriptionKind: row.subscription_kind });
    }
    if (data.length < pageSize) return rows;
  }
}

const koreanDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" });

export async function readMonthlyUsage({ client, userId }: MemberSession, now: Date) {
  const month = koreanDate.format(now).slice(0, 7);
  const { data, error } = await client.from("ai_attempts").select("kind")
    .eq("user_id", userId).eq("status", "succeeded")
    .gte("started_at", month + "-01T00:00:00+09:00")
    .lt("started_at", shiftMonth(month, 1) + "-01T00:00:00+09:00");
  if (error || !data) throw new StorageError("database");
  return {
    uploadUsed: data.filter(row => row.kind === "upload").length,
    insightUsed: data.filter(row => row.kind === "insight").length,
  };
}

const insightBody = z.object({
  summary: z.string(),
  tips: z.array(z.object({ targetId: z.string(), title: z.string(), body: z.string(), amountKrw: z.int() })),
});

export async function readMemberInsight({ client, userId }: MemberSession, month: string): Promise<Insight | null> {
  const { data, error } = await client.from("insights").select("body,created_at")
    .eq("user_id", userId).eq("month", month).setHeader("x-finsight-storage", storageProof()).maybeSingle();
  if (error) throw new StorageError("database");
  if (!data) return null;
  const body = insightBody.safeParse(data.body);
  if (!body.success) throw new StorageError("database");
  return { month, ...body.data, createdOn: koreanDate.format(new Date(data.created_at)) };
}

export async function failAiAttempt(id: string) {
  const member = await getMemberSession();
  if (!member) throw new StorageError("anonymous");
  const { error } = await member.client.from("ai_attempts").update({ status: "failed" })
    .eq("user_id", member.userId).eq("id", id).eq("status", "processing");
  if (error) throw new StorageError("database");
}

export async function deleteAllData() {
  const member = await getMemberSession();
  if (!member) throw new StorageError("anonymous");
  const { error } = await member.client.rpc("delete_analysis_data");
  if (error) throw new StorageError("delete_failed");
}

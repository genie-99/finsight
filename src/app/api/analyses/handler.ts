import type { z } from "zod";
import { formatDate } from "@/lib/format";
import { shiftMonth } from "@/lib/stats";
import { AiError } from "@/services/ai";
import { getAccess } from "@/services/auth";
import { BillingError, requirePlanForWrite } from "@/services/billing";
import { failAiAttempt, startAiAttempt, StorageError } from "@/services/data";
import type { Plan } from "@/types/dashboard";

type Member = Extract<Awaited<ReturnType<typeof getAccess>>, { status: "ready" }>;
const headers = { "Cache-Control": "private, no-store" };

export async function handleRequest<T>(request: Request, schema: z.ZodType<T>,
  run: (body: T, plan: Plan, member: Member) => Promise<object>) {
  let plan: Plan | undefined;
  try {
    const member = await getAccess();
    if (member.status !== "ready") throw new StorageError(member.status);
    const type = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
    const input = type === "application/json" ? await request.json().catch(() => null) : null;
    const parsed = schema.safeParse(input);
    if (!parsed.success) {
      return Response.json({ error: "invalid_request", message: "요청 형식을 확인해 주세요." }, { status: 400, headers });
    }
    plan = await requirePlanForWrite(new URL(request.url).origin);
    return Response.json(await run(parsed.data, plan, member), { headers });
  } catch (error) {
    if (error instanceof StorageError && error.status === 429) {
      const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date());
      const resetsOn = shiftMonth(today.slice(0, 7), 1) + "-01";
      let message = `${error.message} ${formatDate(resetsOn)}에 다시 이용할 수 있어요.`;
      if (error.reason === "usage_limit" && plan === "free") message += " 프로에서는 한 달에 다섯 번 올릴 수 있어요.";
      return Response.json({ error: error.reason, message, resetsOn }, { status: 429, headers });
    }
    if (error instanceof StorageError || error instanceof BillingError || error instanceof AiError) {
      return Response.json({ error: error.reason, message: error.message }, { status: error.status, headers });
    }
    return Response.json({ error: "internal", message: "요청을 처리하지 못했어요. 잠시 뒤 다시 시도해 주세요." },
      { status: 500, headers });
  }
}

export async function withAttempt<T>(plan: Plan, attempt: Parameters<typeof startAiAttempt>[1],
  process: (id: string) => Promise<T>) {
  const id = await startAiAttempt(plan, attempt);
  try {
    return await process(id);
  } catch (error) {
    await failAiAttempt(id);
    throw error;
  }
}

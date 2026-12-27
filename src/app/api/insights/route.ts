import { generateInsight } from "@/services/ai";
import { requirePlanForWrite } from "@/services/billing";
import { readMemberTransactions, saveInsight, StorageError } from "@/services/data";
import { insightRequestSchema } from "@/types/api";
import { handleRequest, withAttempt } from "../analyses/handler";

export const maxDuration = 300;

export function POST(request: Request) {
  return handleRequest(request, insightRequestSchema, async ({ month }, plan, member) => {
    if (plan !== "pro") throw new StorageError("pro_required");
    return withAttempt(plan, { kind: "insight" }, async id => {
      const rows = await readMemberTransactions(member);
      const insight = await generateInsight(month, rows);
      // 생성 도중 만료되거나 조회가 실패한 경우에는 이전 월별 요약을 보존한다.
      if (await requirePlanForWrite(new URL(request.url).origin) !== "pro") throw new StorageError("pro_required");
      await saveInsight(id, insight);
      return { insight };
    });
  });
}

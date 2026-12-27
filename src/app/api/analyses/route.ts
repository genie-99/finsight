import { classifyMerchants, classificationNotice } from "@/services/ai";
import { replaceTransactions } from "@/services/data";
import { analysisRequestSchema } from "@/types/api";
import { handleRequest, withAttempt } from "./handler";

export const maxDuration = 300;

export function POST(request: Request) {
  return handleRequest(request, analysisRequestSchema, async ({ transactions, ...statement }, plan) =>
    withAttempt(plan, { kind: "upload", ...statement }, async id => {
      const { rows, method } = await classifyMerchants(plan, transactions, statement.source);
      await replaceTransactions(id, statement, rows);
      return { classificationMethod: method, message: classificationNotice[method] };
    }));
}

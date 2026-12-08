import { z } from "zod";
import { transactionSchema } from "./transaction";

export const analysisRequestSchema = z
  .strictObject({
    source: z.string().trim().min(1).max(30),
    period: z
      .strictObject({ from: z.iso.date(), to: z.iso.date() })
      .refine(({ from, to }) => from <= to, "시작일이 종료일보다 늦어요."),
    unreadRowCount: z.int().nonnegative(),
    transactions: z.array(transactionSchema).min(1).max(5000),
  })
  .refine(
    ({ transactions, period }) =>
      transactions.every(({ occurredOn }) => occurredOn >= period.from && occurredOn <= period.to),
    { path: ["transactions"], message: "선택한 기간을 벗어난 거래가 있어요." },
  );
export type AnalysisRequest = z.infer<typeof analysisRequestSchema>;

export const insightRequestSchema = z.strictObject({
  month: z.string().regex(/^\d{4}-(?:0[1-9]|1[0-2])$/),
});
export type InsightRequest = z.infer<typeof insightRequestSchema>;

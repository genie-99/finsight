import { z } from "zod";

export const CATEGORIES = [
  "식비",
  "카페·간식",
  "교통",
  "쇼핑",
  "생활·마트",
  "주거·통신",
  "의료·건강",
  "문화·여가",
  "교육",
  "여행",
  "기타",
] as const;
export const SUBSCRIPTION_KINDS = [
  "영상",
  "음악",
  "AI·소프트웨어",
  "클라우드",
  "쇼핑멤버십",
  "기타",
] as const;
export type Category = (typeof CATEGORIES)[number];
export type SubscriptionKind = (typeof SUBSCRIPTION_KINDS)[number];

export const transactionSchema = z.strictObject({
  occurredOn: z.iso.date(),
  merchant: z.string().trim().min(1).max(100),
  amountKrw: z.int(),
});
export type Transaction = z.infer<typeof transactionSchema>;
export interface ClassifiedTransaction extends Transaction {
  source: string;
  category: Category;
  subscriptionKind: SubscriptionKind | null;
}

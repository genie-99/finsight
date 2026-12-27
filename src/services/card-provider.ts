import "server-only";
import { z } from "zod";
import { classifyLocally } from "@/lib/local-classification";
import { maskSensitiveNumbers } from "@/lib/masking";
import { transactionSchema } from "@/types/transaction";

export function virtualEnvironment() {
  const target = process.env.VERCEL_ENV;
  if (target) return target === "preview" || target === "development";
  return process.env.NODE_ENV !== "production";
}

export function virtualProviderEnabled() {
  return virtualEnvironment() && process.env.CARD_SYNC_PROVIDER === "virtual";
}

export const virtualCards = [
  { ref: "example-card", label: "예시 생활 카드" },
  { ref: "example-transit", label: "예시 교통 카드" },
] as const;

// 내부 수집 경계. 외부 제휴사의 전송 형식이나 인증 방식을 가정하지 않는다.
// id는 개별 승인 또는 취소 전표의 불변 식별자다. 부분 취소 두 건에는 서로 다른 id를 쓴다.
const cardEvent = transactionSchema.extend({
  kind: z.enum(["approval", "cancel"]),
  id: z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/),
  amountKrw: z.int().positive(),
});
type CardEvent = z.infer<typeof cardEvent>;
export type CardJob = { id: string; card_ref: string; cursor: number };
export type CardPage = { status: "active"; next: number; events: CardEvent[] } | { status: "expired" | "revoked" };

export function collectionRows(events: CardEvent[]) {
  const unique = new Map<string, { event_key: string; occurred_on: string; merchant: string; amount_krw: number }>();
  for (const input of events) {
    const event = cardEvent.parse(input);
    const key = event.kind + ":" + event.id;
    if (!unique.has(key)) unique.set(key, {
      event_key: key, occurred_on: event.occurredOn, merchant: maskSensitiveNumbers(event.merchant),
      amount_krw: event.kind === "cancel" ? -event.amountKrw : event.amountKrw,
    });
  }
  const rows = [...unique.values()];
  const classified = classifyLocally(rows.map(row => ({
    occurredOn: row.occurred_on, merchant: row.merchant, amountKrw: row.amount_krw,
  })), "가상 연결 카드");
  return rows.map((row, i) => ({
    ...row, category: classified[i].category, subscription_kind: classified[i].subscriptionKind,
  }));
}

const first: CardEvent = { kind: "approval", id: "book", occurredOn: "2026-12-01", merchant: "예시 문구점", amountKrw: 20000 };
const second: CardEvent = { kind: "approval", id: "market", occurredOn: "2026-12-03", merchant: "예시 마트", amountKrw: 12000 };
const refund: CardEvent = { kind: "cancel", id: "book-part", occurredOn: "2026-12-04", merchant: "예시 문구점", amountKrw: 5000 };
const deliveries = [[first], [first], [first, second], [refund], [refund]];

const fare: CardEvent = { kind: "approval", id: "fare", occurredOn: "2026-12-01", merchant: "예시 철도", amountKrw: 8000 };
const cardDeliveries = new Map<string, CardEvent[][]>([
  ["example-card", deliveries], ["example-transit", [[fare], [fare]]],
]);

export function virtualCollection({ card_ref, cursor }: CardJob): CardPage {
  const batches = cardDeliveries.get(card_ref);
  if (!batches) return { status: "revoked" };
  return { status: "active", next: Math.min(cursor + 1, batches.length), events: batches[cursor] ?? [] };
}

export function previewCollections() {
  return deliveries.map(batch => ({
    events: collectionRows(batch).map(({ event_key, amount_krw }) => ({ key: event_key, amount: amount_krw })),
  }));
}

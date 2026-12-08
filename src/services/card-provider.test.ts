import { afterEach, expect, it, vi } from "vitest";

afterEach(() => vi.unstubAllEnvs());

it("자동 수집 제공자는 개발자가 선택한 환경에서만 가상 데이터에 접근한다", async () => {
  const { virtualProviderEnabled } = await import("./card-provider");
  vi.stubEnv("CARD_SYNC_PROVIDER", "");
  expect(virtualProviderEnabled()).toBe(false);
  vi.stubEnv("CARD_SYNC_PROVIDER", "virtual");
  vi.stubEnv("VERCEL_ENV", "development");
  expect(virtualProviderEnabled()).toBe(true);
  vi.stubEnv("VERCEL_ENV", "production");
  expect(virtualProviderEnabled()).toBe(false);
  vi.stubEnv("VERCEL_ENV", undefined);
  vi.stubEnv("NODE_ENV", "production");
  expect(virtualProviderEnabled()).toBe(false);
});

it("자동 수집은 승인과 취소의 종류별 키, 날짜, 가린 가맹점과 원화 금액으로 분류한다", async () => {
  const { collectionRows } = await import("./card-provider");
  const event = { id: "sample", kind: "approval" as const, occurredOn: "2026-12-04", amountKrw: 5000,
    merchant: "예시 0123-4567-8901-2345" };
  const rows = collectionRows([event, event, { ...event, kind: "cancel" }]);
  expect(rows).toHaveLength(2);
  expect(rows.map(row => [row.event_key, row.amount_krw])).toEqual([["approval:sample", 5000], ["cancel:sample", -5000]]);
  expect(Object.keys(rows[0]).sort()).toEqual(["amount_krw", "category", "event_key", "merchant", "occurred_on", "subscription_kind"]);
  expect(rows[0].merchant).not.toContain("0123");
  expect(() => collectionRows([Object.assign({}, event, { owner: "예시 이용자" })])).toThrow();
});


it("자동 수집 승인과 부분 취소를 같은 가맹점 기준으로 분류한다", async () => {
  const { collectionRows } = await import("./card-provider");
  const approval = { id: "sample", kind: "approval" as const, occurredOn: "2026-12-01", amountKrw: 20000, merchant: "예시 영상 구독" };
  expect(collectionRows([approval, { ...approval, kind: "cancel", amountKrw: 5000 }])).toMatchObject([
    { amount_krw: 20000, category: "문화·여가", subscription_kind: "영상" },
    { amount_krw: -5000, category: "문화·여가", subscription_kind: "영상" },
  ]);
});

it("정기 수집은 선택한 가상 카드의 이벤트만 가져온다", async () => {
  const { virtualCollection } = await import("./card-provider");
  const base = { id: crypto.randomUUID(), cursor: 0 };
  const transit = virtualCollection({ ...base, card_ref: "example-transit" });
  expect(transit).toMatchObject({ status: "active", events: [{ merchant: "예시 철도", amountKrw: 8000 }] });
  expect(virtualCollection({ ...base, card_ref: "unknown" })).toEqual({ status: "revoked" });
});

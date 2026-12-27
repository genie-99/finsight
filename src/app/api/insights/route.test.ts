import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { StorageError } from "@/services/data";
import { BillingError } from "@/services/billing";
import { POST } from "./route";

const db = vi.hoisted(() => ({
  startAiAttempt: vi.fn(), readMemberTransactions: vi.fn(), saveInsight: vi.fn(), failAiAttempt: vi.fn(),
}));
const plan = vi.hoisted(() => vi.fn());
vi.mock("@/services/auth", () => ({ getAccess: async () => ({ status: "ready", userId: "session-user" }) }));
vi.mock("@/services/data", async original => ({ ...await original<typeof import("@/services/data")>(), ...db }));
vi.mock("@/services/billing", async original => ({ ...await original<typeof import("@/services/billing")>(), requirePlanForWrite: plan }));

function post() {
  return POST(new Request("https://fixture.test/api/insights", { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ month: "2026-11" }) }));
}
const http = vi.fn<typeof fetch>();
beforeEach(() => {
  vi.stubGlobal("fetch", http);
  vi.stubEnv("ANTHROPIC_API_KEY", "synthetic-test-only");
  plan.mockResolvedValue("pro");
  db.startAiAttempt.mockResolvedValue("fixture-attempt");
  db.readMemberTransactions.mockResolvedValue([{ occurredOn: "2026-11-01", amountKrw: 1500,
    merchant: "가상 카페", category: "기타", source: "가상 별칭", subscriptionKind: null }]);
  http.mockImplementation(async () => Response.json({ stop_reason: "end_turn", content: [
    { type: "text", text: JSON.stringify({ summary: "이번 달 지출을 확인해 보세요.", tips: [] }) },
  ] }));
});
afterEach(() => { vi.resetAllMocks(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

it("프로 회원의 서버 거래로만 월 요약을 저장한 뒤 반환한다", async () => {
  const response = await post();
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  const { insight } = await response.json();
  expect(insight).toMatchObject({ month: "2026-11", summary: expect.stringContaining("1,500원"), tips: [] });
  expect(db.saveInsight).toHaveBeenCalledWith("fixture-attempt", expect.objectContaining(insight));
  expect(db.startAiAttempt).toHaveBeenCalledWith("pro", { kind: "insight" });
});
it.each([["free", 403], ["unavailable", 503]] as const)("구독이 %s이면 저장된 요약도 노출하지 않는다", async (state, status) => {
  if (state === "free") plan.mockResolvedValue("free");
  else plan.mockRejectedValue(new BillingError("unavailable"));
  const response = await post();
  expect(response.status).toBe(status);
  expect(await response.json()).not.toHaveProperty("insight");
  expect(db.startAiAttempt).not.toHaveBeenCalled();
  expect(db.readMemberTransactions).not.toHaveBeenCalled();
  expect(http).not.toHaveBeenCalled();
});
it("생성 중 프로가 만료되면 요약을 저장하거나 반환하지 않는다", async () => {
  plan.mockResolvedValueOnce("pro").mockResolvedValueOnce("free");
  const response = await post();
  expect(response.status).toBe(403);
  expect(await response.json()).not.toHaveProperty("insight");
  expect(db.saveInsight).not.toHaveBeenCalled();
  expect(db.failAiAttempt).toHaveBeenCalledWith("fixture-attempt");
});
it.each(["usage_limit", "attempt_limit"] as const)("%s인 경우 요약 생성을 시작하지 않는다", async reason => {
  db.startAiAttempt.mockRejectedValue(new StorageError(reason));
  expect((await post()).status).toBe(429);
  expect(http).not.toHaveBeenCalled();
  expect(db.saveInsight).not.toHaveBeenCalled();
});
it.each(["read", "refusal", "save"] as const)("%s 실패 때 이전 요약을 유지하고 재시도할 수 있다", async failure => {
  if (failure === "read") db.readMemberTransactions.mockRejectedValue(new Error("가상 내부 오류"));
  if (failure === "refusal") http.mockImplementation(async () => Response.json({ stop_reason: "refusal", content: [] }));
  if (failure === "save") db.saveInsight.mockRejectedValue(new StorageError("attempt_inactive"));
  const response = await post();
  expect(response.status).toBe({ read: 500, refusal: 502, save: 409 }[failure]);
  expect(await response.text()).not.toMatch(/가상|1,500|이번 달 지출/);
  if (failure !== "save") expect(db.saveInsight).not.toHaveBeenCalled();
  expect(db.failAiAttempt).toHaveBeenCalledWith("fixture-attempt");
});

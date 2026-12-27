import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { StorageError } from "@/services/data";
import { POST } from "./route";

const db = vi.hoisted(() => ({ startAiAttempt: vi.fn(), replaceTransactions: vi.fn(), failAiAttempt: vi.fn() }));
const plan = vi.hoisted(() => vi.fn());
vi.mock("@/services/auth", () => ({ getAccess: async () => ({ status: "ready" }) }));
vi.mock("@/services/data", async original => ({ ...await original<typeof import("@/services/data")>(), ...db }));
vi.mock("@/services/billing", async original => ({ ...await original<typeof import("@/services/billing")>(), requirePlanForWrite: plan }));

const row = { occurredOn: "2026-11-12", merchant: "가상식당", amountKrw: -12000 };
const statement = { source: "가상 별칭", period: { from: "2026-11-01", to: "2026-11-30" }, unreadRowCount: 0 };
function post(body: unknown = { ...statement, transactions: [row] }) {
  return POST(new Request("https://fixture.test/api/analyses?plan=pro", { method: "POST",
    headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }));
}
beforeEach(() => {
  vi.stubEnv("VERCEL_ENV", undefined);
  vi.stubEnv("ANTHROPIC_API_KEY", "");
  plan.mockResolvedValue("free");
  db.startAiAttempt.mockResolvedValue("fixture-attempt");
});
afterEach(() => { vi.resetAllMocks(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

it("개발용 로컬 분류도 서버 요금제로 시도를 시작하고 거래 교체 성공 뒤 방식만 알린다", async () => {
  const result = await post();
  expect(result.status).toBe(200);
  expect(await result.json()).toMatchObject({ classificationMethod: "local", message: expect.stringContaining("로컬") });
  expect(db.startAiAttempt).toHaveBeenCalledWith("free", { kind: "upload", ...statement });
  expect(db.replaceTransactions).toHaveBeenCalledWith("fixture-attempt", statement,
    [{ ...row, source: statement.source, category: "식비", subscriptionKind: null }]);
  expect(db.failAiAttempt).not.toHaveBeenCalled();
});

it.each([["usage_limit", 429], ["attempt_limit", 429], ["overlap", 409], ["busy", 409]] as const)(
  "%s인 경우 분류·저장을 진행하지 않는다", async (error, code) => {
    db.startAiAttempt.mockRejectedValue(new StorageError(error));
    const response = await post();
    expect(response.status).toBe(code);
    expect((await response.json()).error).toBe(error);
    expect(db.replaceTransactions).not.toHaveBeenCalled();
    expect(db.failAiAttempt).not.toHaveBeenCalled();
  },
);
it("교체 중 취소된 시도는 성공하지 않고 본문이나 거래를 돌려주지 않는다", async () => {
  db.replaceTransactions.mockRejectedValue(new StorageError("attempt_inactive"));
  const response = await post();
  expect(response.status).toBe(409);
  expect(await response.text()).not.toMatch(/가상|12000/);
  expect(db.failAiAttempt).toHaveBeenCalledWith("fixture-attempt");
});

it.each(["usage_limit", "attempt_limit"] as const)("한국 시간으로 다음 초기화 날짜를 %s 응답에 담는다", async reason => {
  vi.useFakeTimers();
  try {
    vi.setSystemTime(new Date("2026-11-30T15:01:00Z"));
    db.startAiAttempt.mockRejectedValue(new StorageError(reason));
    const result = await (await post()).json();
    expect(result.resetsOn).toBe("2027-01-01");
    expect(result.message).toContain("2027년 1월 1일");
    if (reason === "usage_limit") expect(result.message).toContain("프로");
  } finally {
    vi.useRealTimers();
  }
});
it("원본 열이 섞인 거래는 시도하기 전에 거절한다", async () => {
  const response = await post({ ...statement, transactions: [{ ...row, cardholder: "가상 이용자" }] });
  expect(response.status).toBe(400);
  expect(db.startAiAttempt).not.toHaveBeenCalled();
});

it("Claude가 분류를 거절하면 이전 거래를 교체하지 않고 현재 시도만 실패시킨다", async () => {
  vi.stubEnv("ANTHROPIC_API_KEY", "synthetic-test-only");
  vi.stubGlobal("fetch", async () => Response.json({ stop_reason: "refusal", content: [] }));
  const response = await post();
  expect(response.status).toBe(502);
  expect(await response.text()).not.toContain(row.merchant);
  expect(db.replaceTransactions).not.toHaveBeenCalled();
  expect(db.failAiAttempt).toHaveBeenCalledWith("fixture-attempt");
});

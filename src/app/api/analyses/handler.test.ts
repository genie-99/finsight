import { afterEach, expect, it, vi } from "vitest";
import { POST as upload } from "./route";
import { POST as insight } from "../insights/route";

const access = vi.hoisted(() => vi.fn());
const plan = vi.hoisted(() => vi.fn());
vi.mock("@/services/auth", () => ({ getAccess: access }));
vi.mock("@/services/billing", async original => ({
  ...await original<typeof import("@/services/billing")>(), requirePlanForWrite: plan,
}));
afterEach(() => vi.resetAllMocks());

for (const [name, handle] of [["업로드", upload], ["요약", insight]] as const) {
  it.each([["anonymous", 401], ["consent", 403], ["closed", 503], ["unconfigured", 503]])(
    name + "는 %s 상태에서 요청 본문과 결제사를 읽기 전에 중단한다", async (status, code) => {
      access.mockResolvedValue({ status });
      const request = new Request("https://fixture.test", { method: "POST", body: "{" });
      const response = await handle(request);
      expect(response.status).toBe(code);
      expect(request.bodyUsed).toBe(false);
      expect(response.headers.get("cache-control")).toBe("private, no-store");
      expect(plan).not.toHaveBeenCalled();
    },
  );
  it.each([
    ["application/json", "{"], ["text/plain", "{}"],
    ["application/json", JSON.stringify({ userId: "가상 사용자", plan: "pro", month: "2026-11" })],
  ])(name + "는 잘못된 본문과 사용자가 정한 회원·요금제를 거절한다", async (type, body) => {
    access.mockResolvedValue({ status: "ready" });
    const response = await handle(new Request("https://fixture.test", { method: "POST", headers: { "Content-Type": type }, body }));
    expect(response.status).toBe(400);
    expect(await response.text()).not.toContain("가상 사용자");
    expect(plan).not.toHaveBeenCalled();
  });
}

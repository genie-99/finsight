import { randomUUID } from "node:crypto";
import { afterEach, expect, it, vi } from "vitest";
import deployment from "../../../../../vercel.json";

const secret = randomUUID();
afterEach(() => vi.unstubAllEnvs());

it("정기 수집 스케줄은 브라우저와 독립된 GET 경로를 호출한다", () => {
  expect(deployment).toMatchObject({ crons: [{ path: "/api/cron/card-sync", schedule: expect.any(String) }] });
});

it("정기 수집 작업은 비어 있거나 틀린 자격 증명을 거절하고 공개 중단 중 작업하지 않는다", async () => {
  const { GET } = await import("./route");
  const request = (value: string) => new Request("http://localhost/api/cron/card-sync", {
    headers: { authorization: "Bearer " + value },
  });
  vi.stubEnv("CRON_SECRET", "");
  expect((await GET(request(""))).status).toBe(401);
  vi.stubEnv("CRON_SECRET", secret);
  expect((await GET(request("incorrect"))).status).toBe(401);
  vi.stubEnv("SERVICE_OPEN", "false");
  expect((await GET(request(secret))).status).toBe(503);
});

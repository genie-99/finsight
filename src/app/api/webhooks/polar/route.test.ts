import { createHmac } from "node:crypto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import * as billing from "@/services/billing";
import { POST } from "./route";

const url = "http://localhost/api/webhooks/polar";
const secret = "fixture-route.key";
const limit = 1_048_576;
const body = JSON.stringify({ type: "subscription.active", data: { note: "가상 결제" } }, null, 2) + "\n";

function signedRequest(payload: string, key = secret) {
  const id = "fixture-route-event";
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = createHmac("sha256", key).update(`${id}.${timestamp}.${payload}`).digest("base64");
  return new Request(url, {
    method: "POST",
    headers: { "webhook-id": id, "webhook-timestamp": timestamp, "webhook-signature": "v1," + signature },
    body: payload,
  });
}

async function expectStatus(request: Request, status: number) {
  const response = await POST(request);
  expect(response.status).toBe(status);
  expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  expect(await response.text()).toBe("");
}

beforeEach(() => {
  vi.stubEnv("POLAR_WEBHOOK_SECRET", secret);
  vi.stubEnv("SERVICE_OPEN", "false");
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  try {
    expect(console.log).not.toHaveBeenCalled();
    expect(console.error).not.toHaveBeenCalled();
  } finally {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  }
});

it.each(["subscription.active", "order.created"])("서명이 맞으면 %s 이벤트를 수신한다", async type => {
  await expectStatus(signedRequest(body.replace("subscription.active", type)), 200);
});

it("서명이 틀리면 403을 반환한다", async () => {
  await expectStatus(signedRequest(body, "fixture-other.key"), 403);
});

it("비밀값이 없으면 503을 반환한다", async () => {
  vi.stubEnv("POLAR_WEBHOOK_SECRET", undefined);
  await expectStatus(signedRequest(body), 503);
});

it("서명은 맞지만 JSON이 아니면 400을 반환한다", async () => {
  await expectStatus(signedRequest("가상 이벤트"), 400);
});

it("실제 본문이 정확히 1,048,576바이트이면 서명을 확인한다", async () => {
  const payload = body + " ".repeat(limit - Buffer.byteLength(body));
  await expectStatus(signedRequest(payload), 200);
});

it("Content-Length가 작아도 실제 1,048,577바이트이면 서명 검증 전에 거절한다", async () => {
  const verify = vi.spyOn(billing, "verifyPolarWebhook");
  const payload = body + " ".repeat(limit + 1 - Buffer.byteLength(body));
  const request = signedRequest(payload);
  request.headers.set("Content-Length", "1");
  await expectStatus(request, 413);
  expect(verify).not.toHaveBeenCalled();
});

it("서명을 확인할 때 UTF-8 BOM을 원본에 포함한다", async () => {
  await expectStatus(signedRequest("\uFEFF" + body), 400);
});

it("잘못 인코딩된 본문은 UTF-8 대체 문자로 바꾸지 않고 거절한다", async () => {
  const payload = body.replace("가상", "\uFFFD");
  const bytes = Buffer.from(payload);
  const offset = bytes.indexOf("\uFFFD");
  const request = new Request(url, {
    method: "POST", headers: signedRequest(payload).headers,
    body: new Blob([bytes.subarray(0, offset), Uint8Array.of(0xff), bytes.subarray(offset + 3)]),
  });
  await expectStatus(request, 400);
});

it("검증 중 예상 밖의 예외가 발생하면 500을 반환한다", async () => {
  vi.spyOn(billing, "verifyPolarWebhook").mockImplementationOnce(() => { throw new Error(body); });
  await expectStatus(signedRequest(body), 500);
});

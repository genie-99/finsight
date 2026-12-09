import { createHmac } from "node:crypto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { BillingError, verifyPolarWebhook } from "./billing";

const id = "fixture-webhook-id";
const type = "subscription.active";
const body = JSON.stringify({ type, data: { note: "가상 결제" } }, null, 2);
const seconds = 1_800_000_000;
const now = seconds * 1000;
const key = Buffer.from("fixture-standard-key");
const encodedKey = key.toString("base64");
const secret = "whsec_" + encodedKey;

function signedHeaders(payload = body, signingKey: string | Buffer = key, timestamp = String(seconds)) {
  const signature = createHmac("sha256", signingKey)
    .update(`${id}.${timestamp}.${payload}`).digest("base64");
  return new Headers({
    "webhook-id": id, "webhook-timestamp": timestamp, "webhook-signature": "v1," + signature,
  });
}

const signatureError = expect.objectContaining({ constructor: BillingError, reason: "invalid_signature", status: 403 });
const payloadError = expect.objectContaining({ constructor: BillingError, reason: "invalid_payload", status: 400 });

beforeEach(() => vi.stubEnv("POLAR_WEBHOOK_SECRET", secret));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

it.each([
  ["Standard Webhooks", secret, key],
  ["접두사 없는 Standard Webhooks", encodedKey, key],
  ["이전 Polar", secret, secret],
  ["이전 CLI", "fixture-cli.key", "fixture-cli.key"],
] as const)("%s 서명을 확인하고 헤더 id와 본문의 type만 반환한다", (_, configured, signingKey) => {
  vi.stubEnv("POLAR_WEBHOOK_SECRET", "  " + configured + "  ");
  vi.spyOn(Date, "now").mockReturnValue(now);
  expect(verifyPolarWebhook(body, signedHeaders(body, signingKey))).toStrictEqual({ id, type });
});

it("여러 항목 중 일치하는 v1 서명이 있으면 통과한다", () => {
  const headers = signedHeaders();
  const valid = headers.get("webhook-signature");
  headers.set("webhook-signature", `v2,unused v1,short ${valid} v1,other`);
  expect(verifyPolarWebhook(body, headers, now)).toStrictEqual({ id, type });
});

it("본문이 한 글자 바뀌면 서명을 거절한다", () => {
  expect(() => verifyPolarWebhook(body.replace("가상", "예상"), signedHeaders(), now)).toThrow(signatureError);
});

it("다른 키로 만든 서명을 거절한다", () => {
  expect(() => verifyPolarWebhook(body, signedHeaders(body, "fixture-other-key"), now)).toThrow(signatureError);
});

it("키를 base64로 디코딩할 수 없으면 그 후보를 건너뛴다", () => {
  vi.stubEnv("POLAR_WEBHOOK_SECRET", secret + "!");
  expect(() => verifyPolarWebhook(body, signedHeaders(), now)).toThrow(signatureError);
});

it("지원하지 않는 버전의 서명만 있으면 거절한다", () => {
  const headers = signedHeaders();
  headers.set("webhook-signature", headers.get("webhook-signature")!.replace("v1,", "v2,"));
  expect(() => verifyPolarWebhook(body, headers, now)).toThrow(signatureError);
});

it.each(["webhook-id", "webhook-timestamp", "webhook-signature"])("%s 헤더가 없으면 거절한다", name => {
  const headers = signedHeaders();
  headers.delete(name);
  expect(() => verifyPolarWebhook(body, headers, now)).toThrow(signatureError);
});

it.each(["1800000000.0", "1.8e9", "1800000000s"])("정수 초 형식이 아닌 타임스탬프를 거절한다 (%s)", timestamp => {
  expect(() => verifyPolarWebhook(body, signedHeaders(body, key, timestamp), now)).toThrow(signatureError);
});

it.each([-301, 301])("현재와 %i초 차이 나는 서명을 거절한다", offset => {
  const headers = signedHeaders(body, key, String(seconds + offset));
  expect(() => verifyPolarWebhook(body, headers, now)).toThrow(signatureError);
});

it.each([-300, -299, 299, 300])("현재와 %i초 차이 나는 서명을 허용한다", offset => {
  const headers = signedHeaders(body, key, String(seconds + offset));
  expect(verifyPolarWebhook(body, headers, now)).toStrictEqual({ id, type });
});

it.each([undefined, "   "])("호출 시점에 비밀값이 비어 있으면 설정 오류를 반환한다", value => {
  vi.stubEnv("POLAR_WEBHOOK_SECRET", value);
  expect(() => verifyPolarWebhook(body, signedHeaders(), now)).toThrow(
    expect.objectContaining({ constructor: BillingError, reason: "unconfigured", status: 503 }),
  );
});

it("서명이 틀리면 JSON 형식을 검사하기 전에 거절한다", () => {
  expect(() => verifyPolarWebhook("invalid json", signedHeaders(), now)).toThrow(signatureError);
});

it.each([
  ["JSON 구문 오류", "{"],
  ["type 누락", '{"data":{}}'],
  ["빈 type", '{"type":"","data":{}}'],
  ["data 누락", '{"type":"fixture"}'],
  ["배열 data", '{"type":"fixture","data":[]}'],
  ["null data", '{"type":"fixture","data":null}'],
])("서명이 맞아도 %s이면 본문 오류를 반환한다", (_, payload) => {
  expect(() => verifyPolarWebhook(payload, signedHeaders(payload), now)).toThrow(payloadError);
});

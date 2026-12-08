import { expect, it } from "vitest";
import type { Finding } from "@/types/dashboard";
import { findingText } from "./finding-text";

const base = { id: "예시", occurredOn: "2026-11-08", amountKrw: 30_000 };
it.each<{ finding: Finding; details: string[] }>([
  {
    finding: { ...base, reason: "duplicate_kind", kind: "음악", merchants: ["구름음악", "하늘음악"] },
    details: ["음악", "구름음악", "하늘음악"],
  },
  {
    finding: { ...base, reason: "price_increase", merchant: "가상 도구", previousKrw: 20_000 },
    details: ["20,000원", "30,000원"],
  },
  {
    finding: { ...base, reason: "duplicate_charge", merchant: "예시 가게", count: 3 },
    details: ["30,000원", "3번", "같은 날"],
  },
  {
    finding: { ...base, reason: "unusually_large", merchant: "예시 가게", category: "식비", medianKrw: 5000 },
    details: ["식비", "중앙값", "5,000원"],
  },
])("탐지된 이유와 대조할 내용을 알려준다 ($finding.reason)", ({ finding, details }) => {
  const sentence = findingText(finding);
  for (const detail of details) expect(sentence).toContain(detail);
  expect(sentence).toContain("확인해 보세요");
});

import type { Finding } from "@/types/dashboard";
import { formatKrw } from "./format";

export const findingLabels: Record<Finding["reason"], string> = {
  duplicate_kind: "겹치는 구독",
  price_increase: "구독 요금 인상",
  duplicate_charge: "같은 금액 결제",
  unusually_large: "평소보다 큰 결제",
};

export function findingText(finding: Finding): string {
  switch (finding.reason) {
    case "duplicate_kind":
      return `${finding.merchants.join(" · ")}에서 ${finding.kind} 구독 결제가 있었어요. 모두 이용 중인지 확인해 보세요.`;
    case "price_increase":
      return `직전 구독료 ${formatKrw(finding.previousKrw)}에서 ${formatKrw(finding.amountKrw)}으로 올랐어요. 요금제가 바뀌었는지 확인해 보세요.`;
    case "duplicate_charge":
      return `같은 날 같은 곳에서 ${formatKrw(finding.amountKrw)}씩 ${finding.count}번 결제됐어요. 영수증을 확인해 보세요.`;
    case "unusually_large":
      return `다른 ${finding.category} 결제의 중앙값은 ${formatKrw(finding.medianKrw)}이에요. 평소보다 큰 결제라 내역을 확인해 보세요.`;
  }
}

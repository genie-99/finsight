export const TERMS_VERSION = "2026-12-08";

export const requiredAgreements = [
  { id: "age", label: "만 19세 이상이에요" },
  { id: "terms", label: "이용약관", href: "/terms" },
  { id: "privacy", label: "개인정보 수집·이용", href: "/privacy" },
  { id: "transfer", label: "개인정보 해외 이전" },
] as const;

export function allRequiredAgreed(checked: readonly boolean[]): boolean {
  return requiredAgreements.every((_, index) => checked[index] === true);
}

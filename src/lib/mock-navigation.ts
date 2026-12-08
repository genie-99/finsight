import type { Plan } from "@/types/dashboard";

type MemberPath = "/dashboard" | "/settings" | "/upload";

// 실제 구독을 연결하면 요금제는 세션에서 조회하고 회원 링크에는 넣지 않는다.
export function mockMemberHref(path: MemberPath, plan: Plan) {
  return plan === "pro" ? `${path}?plan=pro` : path;
}

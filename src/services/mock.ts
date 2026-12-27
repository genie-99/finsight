import "server-only";
import { sampleDashboard } from "@/lib/sample-dashboard";
import type { DashboardView } from "@/types/dashboard";

// ?plan=은 mock 전용이다. 3-backend에서 서버의 구독 조회로 교체한다.
export function mockDashboard({
  plan,
  month,
}: {
  plan?: string | string[];
  month?: string | string[];
}): DashboardView {
  return sampleDashboard(plan === "pro" ? "pro" : "free", typeof month === "string" ? month : undefined);
}

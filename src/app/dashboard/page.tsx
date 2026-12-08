import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Dashboard } from "@/components/dashboard/dashboard";
import { ButtonLink } from "@/components/ui/button";
import { PageBar } from "@/components/ui/page-bar";
import { TopNav } from "@/components/ui/top-nav";
import { buildDashboardView } from "@/lib/dashboard-view";
import { getMemberPageAccess } from "@/services/auth";
import { readMemberBilling } from "@/services/billing";
import { readMemberInsight, readMemberTransactions, readMonthlyUsage } from "@/services/data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "대시보드" };

type Query = Record<string, string | string[] | undefined>;

export default async function DashboardPage({ searchParams }: { searchParams: Promise<Query> }) {
  const access = await getMemberPageAccess();
  if (access.redirectTo !== undefined) redirect(access.redirectTo);
  const query = await searchParams;
  const month = typeof query.month === "string" ? query.month : undefined;
  if (access.status === "unconfigured") {
    const params = new URLSearchParams({ plan: query.plan === "pro" ? "pro" : "free" });
    if (month && /^\d{4}-(0[1-9]|1[0-2])$/.test(month)) params.set("month", month);
    redirect("/sample?" + params);
  }

  const now = new Date();
  const [transactions, billing, usage] = await Promise.all([
    readMemberTransactions(access), readMemberBilling(access), readMonthlyUsage(access, now),
  ]);
  const view = buildDashboardView(transactions, { plan: billing.plan, month, now, ...usage });
  if (!view) redirect("/upload");
  if (view.plan === "pro") view.insight = await readMemberInsight(access, view.month);
  const isPro = view.plan === "pro";
  return (
    <>
      <TopNav signedIn />
      <PageBar title="대시보드">
        <span className="caption">{isPro ? "프로" : "무료"}</span>
        <ButtonLink size="sm" href={isPro ? "/upload" : "/settings"}>
          {isPro ? "명세서 올리기" : "프로 시작하기"}
        </ButtonLink>
      </PageBar>
      {billing.status !== "verified" && (
        <p role="status" className="caption center">구독 상태를 확인하지 못했어요. 잠시 뒤 다시 시도해 주세요.</p>
      )}
      <Dashboard view={view} basePath="/dashboard" upgradeHref="/settings" />
    </>
  );
}

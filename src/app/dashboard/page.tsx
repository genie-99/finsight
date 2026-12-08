import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Dashboard } from "@/components/dashboard/dashboard";
import { ButtonLink } from "@/components/ui/button";
import { PageBar } from "@/components/ui/page-bar";
import { TopNav } from "@/components/ui/top-nav";
import { mockMemberHref } from "@/lib/mock-navigation";
import { getMemberPageAccess } from "@/services/auth";
import { mockDashboard } from "@/services/mock";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "대시보드" };

type Query = Record<string, string | string[] | undefined>;
const upgradeHref = mockMemberHref("/dashboard", "pro");

export default async function DashboardPage({ searchParams }: { searchParams: Promise<Query> }) {
  const access = await getMemberPageAccess();
  if (access.redirectTo) redirect(access.redirectTo);
  if (access.status === "ready") redirect("/upload");
  const view = mockDashboard(await searchParams);
  const isPro = view.plan === "pro";
  return (
    <>
      <TopNav signedIn plan={view.plan} />
      <PageBar title="대시보드">
        <span className="caption">{isPro ? "프로" : "무료"}</span>
        <ButtonLink size="sm" href={isPro ? mockMemberHref("/upload", view.plan) : upgradeHref}>
          {isPro ? "명세서 올리기" : "프로 시작하기"}
        </ButtonLink>
      </PageBar>
      <Dashboard
        view={view}
        basePath="/dashboard"
        query={isPro ? { plan: "pro" } : undefined}
        upgradeHref={upgradeHref}
      />
    </>
  );
}

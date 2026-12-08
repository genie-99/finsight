import type { Metadata } from "next";
import { Dashboard } from "@/components/dashboard/dashboard";
import styles from "@/components/dashboard/dashboard.module.css";
import { Button, ButtonLink } from "@/components/ui/button";
import { PageBar } from "@/components/ui/page-bar";
import { TopNav } from "@/components/ui/top-nav";
import { mockMemberHref } from "@/lib/mock-navigation";
import { sampleDashboard } from "@/lib/sample-dashboard";
import { isServiceOpen } from "@/services/config";
import { hasSupabaseConfig } from "@/services/supabase";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "샘플 대시보드" };

type Query = Record<string, string | string[] | undefined>;

export default async function SamplePage({ searchParams }: { searchParams: Promise<Query> }) {
  const { month, plan } = await searchParams;
  const view = sampleDashboard(plan === "free" ? "free" : "pro", typeof month === "string" ? month : undefined);
  const open = isServiceOpen();
  const demo = open && !hasSupabaseConfig() && (plan === "free" || plan === "pro");
  return (
    <>
      <TopNav signedIn={demo} plan={view.plan} />
      <PageBar title="샘플 대시보드">
        {demo ? (
          <ButtonLink size="sm" href={view.plan === "pro" ? mockMemberHref("/upload", "pro") : "/sample?plan=pro"}>
            {view.plan === "pro" ? "명세서 올리기" : "프로 샘플 보기"}
          </ButtonLink>
        ) : open ? (
          <ButtonLink size="sm" href="/dashboard">
            시작하기
          </ButtonLink>
        ) : (
          <Button size="sm" disabled>
            출시 준비 중
          </Button>
        )}
      </PageBar>
      <p className={styles.sampleNote}>샘플이에요. 지어낸 데이터로 만들었어요.</p>
      <Dashboard view={view} basePath="/sample" query={plan === view.plan ? { plan } : undefined}
        upgradeHref="/sample?plan=pro" />
    </>
  );
}

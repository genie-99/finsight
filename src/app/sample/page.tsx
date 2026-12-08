import type { Metadata } from "next";
import { Dashboard } from "@/components/dashboard/dashboard";
import styles from "@/components/dashboard/dashboard.module.css";
import { Button, ButtonLink } from "@/components/ui/button";
import { PageBar } from "@/components/ui/page-bar";
import { TopNav } from "@/components/ui/top-nav";
import { sampleDashboard } from "@/lib/sample-dashboard";
import { isServiceOpen } from "@/services/config";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "샘플 대시보드" };

type Query = Record<string, string | string[] | undefined>;

export default async function SamplePage({ searchParams }: { searchParams: Promise<Query> }) {
  const { month } = await searchParams;
  const view = sampleDashboard("pro", typeof month === "string" ? month : undefined);
  return (
    <>
      <TopNav />
      <PageBar title="샘플 대시보드">
        {isServiceOpen() ? (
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
      <Dashboard view={view} basePath="/sample" upgradeHref="/dashboard" />
    </>
  );
}

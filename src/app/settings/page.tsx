import type { Metadata } from "next";
import { SettingsCards } from "@/components/account/settings-cards";
import { PageBar } from "@/components/ui/page-bar";
import { TopNav } from "@/components/ui/top-nav";
import { isServiceOpen } from "@/services/config";
import { mockDashboard } from "@/services/mock";
import "@/components/account/account.css";

export const metadata: Metadata = { title: "설정" };
export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ plan?: string | string[] }> };

export default async function Settings({ searchParams }: Props) {
  const view = mockDashboard(await searchParams);
  return (
    <>
      <TopNav signedIn plan={view.plan} />
      <PageBar title="설정" />
      <section className="account-page settings-page">
        <SettingsCards
          serviceOpen={isServiceOpen()}
          uploadQuota={view.uploadQuota}
          insightQuota={view.insightQuota}
          resetsOn={view.resetsOn}
        />
      </section>
    </>
  );
}

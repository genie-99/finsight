import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SettingsCards } from "@/components/account/settings-cards";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageBar } from "@/components/ui/page-bar";
import { TopNav } from "@/components/ui/top-nav";
import { getMemberSession } from "@/services/auth";
import { isServiceOpen } from "@/services/config";
import { mockDashboard } from "@/services/mock";
import { hasSupabaseConfig } from "@/services/supabase";
import { signOut } from "../login/actions";
import "@/components/account/account.css";

export const metadata: Metadata = { title: "설정" };
export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ plan?: string | string[] }> };

export default async function Settings({ searchParams }: Props) {
  const configured = hasSupabaseConfig();
  if (configured && !(await getMemberSession())) redirect("/login");
  const preview = configured ? null : mockDashboard(await searchParams);
  return (
    <>
      <TopNav signedIn plan={preview?.plan} />
      <PageBar title="설정" />
      <section className="account-page settings-page">
        {preview ? (
          <SettingsCards
            serviceOpen={isServiceOpen()}
            uploadQuota={preview.uploadQuota}
            insightQuota={preview.insightQuota}
            resetsOn={preview.resetsOn}
          />
        ) : (
          <div className="settings-cards">
            <Card>
              <h1 className="card-title">내 계정</h1>
              <form action={signOut}>
                <Button type="submit" size="sm" variant="secondary">로그아웃</Button>
              </form>
            </Card>
          </div>
        )}
      </section>
    </>
  );
}

import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ConsentForm } from "@/components/account/consent-form";
import { Card } from "@/components/ui/card";
import { SplitTitle } from "@/components/ui/split-title";
import { TopNav } from "@/components/ui/top-nav";
import { isServiceOpen } from "@/services/config";
import "@/components/account/account.css";

export const metadata: Metadata = { title: "가입 동의" };
export const dynamic = "force-dynamic";

export default function Consent() {
  if (!isServiceOpen()) redirect("/sample");
  return (
    <>
      <TopNav signedIn />
      <section className="account-page">
        <Card className="account-auth">
          <SplitTitle level={1} lead="가입 동의." rest="한 번만 확인할게요." />
          <ConsentForm />
        </Card>
      </section>
    </>
  );
}

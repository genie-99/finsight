import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ConsentForm } from "@/components/account/consent-form";
import { Card } from "@/components/ui/card";
import { SplitTitle } from "@/components/ui/split-title";
import { TopNav } from "@/components/ui/top-nav";
import { Button } from "@/components/ui/button";
import { getAccess } from "@/services/auth";
import { signOut } from "../login/actions";
import { acceptTerms } from "./actions";
import "@/components/account/account.css";

export const metadata: Metadata = { title: "가입 동의" };
export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ error?: string | string[] }> };

export default async function Consent({ searchParams }: Props) {
  const access = await getAccess();
  if (access.status === "closed") redirect("/sample");
  if (access.status === "anonymous") redirect("/login");
  if (access.status === "ready") redirect("/dashboard");
  const { error } = await searchParams;
  return (
    <>
      <TopNav signedIn />
      <section className="account-page">
        <Card className="account-auth">
          <SplitTitle level={1} lead="가입 동의." rest="한 번만 확인할게요." />
          {error === "agreements" && <p role="alert">현재 약관과 필수 동의 항목을 다시 확인해 주세요.</p>}
          <ConsentForm action={access.status === "consent" ? acceptTerms : undefined} />
          {access.status === "consent" && (
            <div className="account-exit">
              <form action={signOut}><Button type="submit" size="sm" variant="secondary">로그아웃</Button></form>
              <Link href="/settings">설정에서 탈퇴하기</Link>
            </div>
          )}
        </Card>
      </section>
    </>
  );
}

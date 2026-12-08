import type { Metadata } from "next";
import Link from "next/link";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SplitTitle } from "@/components/ui/split-title";
import { TopNav } from "@/components/ui/top-nav";
import { isServiceOpen } from "@/services/config";
import { hasSupabaseConfig } from "@/services/supabase";
import { signIn } from "./actions";
import "@/components/account/account.css";

export const metadata: Metadata = { title: "로그인" };
export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ error?: string | string[] }> };

export default async function Login({ searchParams }: Props) {
  const open = isServiceOpen();
  const configured = hasSupabaseConfig();
  const destination = open ? "/consent" : "/settings";
  const { error } = await searchParams;

  return (
    <>
      <TopNav signedIn={false} />
      <section className="account-page">
        <Card className="account-auth">
          <SplitTitle level={1} lead="로그인." rest="계정 하나면 돼요." />
          <div className="account-providers">
            {([["google", "Google로 계속하기"], ["kakao", "카카오로 계속하기"]] as const).map(([provider, label]) =>
              configured ? (
                <form key={provider} action={signIn.bind(null, provider)}>
                  <Button type="submit" variant="secondary">{label}</Button>
                </form>
              ) : (
                <ButtonLink key={provider} href={destination} variant="secondary">{label}</ButtonLink>
              ),
            )}
          </div>
          <div className="account-guidance">
            {error === "auth" && <p role="alert">로그인을 마치지 못했어요. 다시 시도해 주세요.</p>}
            {error === "closed" && <p role="alert">지금은 로그인을 시작할 수 없어요. 잠시 뒤 다시 시도해 주세요.</p>}
            {configured && !open && <p>지금은 새로 가입할 수 없어요. <Link href="/sample">샘플 보기</Link></p>}
            <p>전에 쓰던 방법으로 로그인해 주세요.</p>
            <p>카카오톡에서 열었다면 카카오로 로그인하거나 Chrome, Safari에서 열어주세요.</p>
          </div>
        </Card>
      </section>
    </>
  );
}

import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SplitTitle } from "@/components/ui/split-title";
import { TopNav } from "@/components/ui/top-nav";
import { isServiceOpen } from "@/services/config";
import "@/components/account/account.css";

export const metadata: Metadata = { title: "로그인" };
export const dynamic = "force-dynamic";

export default function Login() {
  const destination = isServiceOpen() ? "/consent" : "/settings";

  return (
    <>
      <TopNav signedIn={false} />
      <section className="account-page">
        <Card className="account-auth">
          <SplitTitle level={1} lead="로그인." rest="계정 하나면 돼요." />
          <div className="account-providers">
            <ButtonLink href={destination} variant="secondary">
              Google로 계속하기
            </ButtonLink>
            <ButtonLink href={destination} variant="secondary">
              카카오로 계속하기
            </ButtonLink>
          </div>
          <div className="account-guidance">
            <p>전에 쓰던 방법으로 로그인해 주세요.</p>
            <p>카카오톡에서 열었다면 카카오로 로그인하거나 Chrome, Safari에서 열어주세요.</p>
          </div>
        </Card>
      </section>
    </>
  );
}

import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SettingsCards } from "@/components/account/settings-cards";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageBar } from "@/components/ui/page-bar";
import { TopNav } from "@/components/ui/top-nav";
import { getBillingForRead, type BillingView } from "@/services/billing";
import { isServiceOpen } from "@/services/config";
import { mockDashboard } from "@/services/mock";
import { hasSupabaseConfig } from "@/services/supabase";
import { signOut } from "../login/actions";
import { deleteSavedData, openCheckout, openPortal, withdrawAccount } from "./actions";
import "@/components/account/account.css";

export const metadata: Metadata = { title: "설정" };
export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ plan?: string | string[]; billing?: string | string[]; account?: string | string[] }> };

function BillingCard({ view, notice, serviceOpen }: { view: BillingView; notice?: string | string[]; serviceOpen: boolean }) {
  const verified = view.status === "verified";
  const checkout = verified && view.canCheckout && serviceOpen;
  const manage = view.status === "unavailable" || (verified && view.canManage);
  let message: string | undefined;
  if (view.status === "unconfigured" || notice === "unconfigured") {
    message = "결제 연결이 준비되지 않아 유료 결제를 할 수 없어요.";
  } else if (view.status === "unavailable") {
    message = "구독 상태를 확인하지 못했어요. 잠시 뒤 다시 시도해 주세요.";
  } else if (notice === "error") {
    message = "결제 서비스에 연결하지 못했어요. 잠시 뒤 다시 시도해 주세요.";
  } else if (notice === "returned" && view.plan === "free") {
    message = "결제를 확인하고 있어요. 잠시 뒤 새로고침해 주세요.";
  } else if (notice === "existing") {
    message = "이미 구독이 있어요. 구독 관리에서 확인해 주세요.";
  }
  return (
    <Card>
      <h2>요금제</h2>
      <p>현재 요금제는 {view.plan === "pro" ? "프로" : "무료"}예요.</p>
      {message && <p role="status">{message}</p>}
      {view.plan === "pro" && <p className="settings-note">프로 요금은 월 6,900원(부가세 포함)이에요.</p>}
      {checkout && (
        <p className="settings-note">
          프로는 월 6,900원(부가세 포함)이며 매달 자동 갱신돼요. 첫 결제 후 7일 안에는 전액 환불받을 수 있어요.
          이후 구독을 취소하면 남은 기간까지 쓸 수 있어요.
        </p>
      )}
      {checkout && (
        <form action={openCheckout}>
          <Button type="submit" size="sm">{view.sandbox ? "프로 테스트 결제" : "프로 결제하기"}</Button>
        </form>
      )}
      {manage && (
        <form action={openPortal}>
          <Button type="submit" size="sm" variant="secondary">구독 관리·취소</Button>
        </form>
      )}
    </Card>
  );
}

export default async function Settings({ searchParams }: Props) {
  const query = await searchParams;
  const configured = hasSupabaseConfig();
  const billing = configured ? await getBillingForRead() : null;
  if (configured && !billing) redirect("/login");
  const preview = configured ? null : mockDashboard(query);
  const serviceOpen = isServiceOpen();
  return (
    <>
      <TopNav signedIn plan={preview?.plan} />
      <PageBar title="설정" />
      <section className="account-page settings-page">
        {preview && (
          <div className="settings-cards">
            <p className="settings-notice">미리보기에서는 유료 결제를 할 수 없어요.</p>
            <SettingsCards
              serviceOpen={serviceOpen}
              uploadQuota={preview.uploadQuota}
              insightQuota={preview.insightQuota}
              resetsOn={preview.resetsOn}
            />
          </div>
        )}
        {billing && (
          <div className="settings-cards">
            {!serviceOpen && <p className="settings-notice">지금은 구독 취소, 데이터 삭제, 탈퇴만 할 수 있어요.</p>}
            <Card>
              <h1 className="card-title">내 계정</h1>
              <form action={signOut}>
                <Button type="submit" size="sm" variant="secondary">로그아웃</Button>
              </form>
            </Card>
            <BillingCard view={billing} notice={query.billing} serviceOpen={serviceOpen} />
            <Card>
              <h2>데이터</h2>
              <p>저장된 카드 내역과 AI 요약을 모두 지워요. 구독은 따로 취소해야 하고, 이번 달 사용 횟수는 돌아오지 않아요.</p>
              {query.account === "data-deleted" && <p role="status">저장된 카드 내역과 요약을 삭제했어요.</p>}
              {query.account === "data-error" && <p role="alert">데이터를 삭제하지 못했어요. 잠시 뒤 다시 시도해 주세요.</p>}
              <details>
                <summary className="button small outline">데이터 삭제</summary>
                <p>삭제한 내역과 요약은 복구할 수 없어요.</p>
                <form action={deleteSavedData}>
                  <Button type="submit" size="sm" variant="secondary">데이터 전체 삭제</Button>
                </form>
              </details>
            </Card>
            <Card>
              <h2>회원 탈퇴</h2>
              <p>구독을 즉시 취소한 뒤 계정과 모든 데이터를 지워요. 탈퇴한 계정은 복구할 수 없어요.</p>
              {query.account === "cancel-error" && <p role="alert">구독 확인이나 취소를 마치지 못해 계정을 삭제하지 못했어요. 잠시 뒤 다시 시도해 주세요.</p>}
              {query.account === "withdraw-error" && <p role="alert">계정을 삭제하지 못했어요. 구독 상태를 확인하고 다시 시도해 주세요.</p>}
              <details>
                <summary className="button small outline">회원 탈퇴</summary>
                <form action={withdrawAccount}>
                  <Button type="submit" size="sm" variant="secondary">탈퇴하기</Button>
                </form>
              </details>
            </Card>
          </div>
        )}
      </section>
    </>
  );
}

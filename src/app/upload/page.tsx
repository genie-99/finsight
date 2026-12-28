import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { ButtonLink } from "@/components/ui/button";
import { PageBar } from "@/components/ui/page-bar";
import { TopNav } from "@/components/ui/top-nav";
import { MemberUpload, UploadWorkflow } from "@/components/upload/upload-workflow";
import { formatDate } from "@/lib/format";
import { UPLOAD_LIMITS } from "@/lib/plans";
import { shiftMonth } from "@/lib/stats";
import { getMemberPageAccess, type MemberSession } from "@/services/auth";
import { classificationMethod, classificationNotice } from "@/services/ai";
import { BillingError, requirePlanForWrite } from "@/services/billing";
import { readMemberTransactions, readMonthlyUsage } from "@/services/data";
import { mockDashboard } from "@/services/mock";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "명세서 올리기" };

function UploadNotice({ message, upgrade = false }: { message: string; upgrade?: boolean }) {
  return <section className="form-page"><div className="workflow">
    <h1>명세서 올리기.</h1>
    <p role="status">{message}</p>
    <div className="actions">
      {upgrade ? <ButtonLink href="/settings">프로 알아보기</ButtonLink> : <ButtonLink href="/upload">다시 확인</ButtonLink>}
      <ButtonLink href="/sample" variant="secondary">샘플 보기</ButtonLink>
    </div>
  </div></section>;
}

async function memberForm(member: MemberSession) {
  const method = classificationMethod();
  if (method === "unavailable") return <UploadNotice message={classificationNotice[method]} />;
  // 보호된 미리보기의 무료 테스트 요금제도 분석 API와 같은 조건으로 확인한다.
  const origin = process.env.VERCEL_ENV === "preview" ? "https://" + (await headers()).get("host") : undefined;
  let plan;
  try {
    plan = await requirePlanForWrite(origin);
  } catch (cause) {
    if (!(cause instanceof BillingError)) throw cause;
    if (cause.reason === "anonymous") redirect("/login");
    if (cause.reason === "consent") redirect("/consent");
    return <UploadNotice message="구독 상태를 확인하지 못했어요. 잠시 뒤 다시 시도해 주세요." />;
  }
  const now = new Date();
  const usage = await readMonthlyUsage(member, now);
  const remaining = Math.max(0, UPLOAD_LIMITS[plan] - usage.uploadUsed);
  if (!remaining) {
    const month = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(now).slice(0, 7);
    const resets = formatDate(shiftMonth(month, 1) + "-01");
    return <UploadNotice message={`이번 달 업로드 횟수를 다 썼어요. ${resets}에 다시 이용할 수 있어요.`} upgrade={plan === "free"} />;
  }
  const rows = await readMemberTransactions(member);
  const aliases = [...new Set(rows.map(row => row.source))].sort();
  return <MemberUpload aliases={aliases} remaining={remaining} notice={classificationNotice[method]} />;
}

export default async function Upload({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string | string[] }>;
}) {
  const access = await getMemberPageAccess();
  if (access.redirectTo !== undefined) redirect(access.redirectTo);
  if (access.status === "ready") {
    return <>
      <TopNav signedIn />
      <PageBar title="명세서 올리기" />
      {await memberForm(access)}
    </>;
  }
  const view = mockDashboard(await searchParams);
  const remaining = Math.max(0, view.uploadQuota.limit - view.uploadQuota.used);
  return (
    <>
      <TopNav signedIn plan={view.plan} />
      <PageBar title="명세서 올리기" />
      <UploadWorkflow remaining={remaining} dashboardHref={"/sample?plan=" + view.plan} />
    </>
  );
}

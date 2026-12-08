import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ButtonLink } from "@/components/ui/button";
import { PageBar } from "@/components/ui/page-bar";
import { TopNav } from "@/components/ui/top-nav";
import { UploadWorkflow } from "@/components/upload/upload-workflow";
import { mockMemberHref } from "@/lib/mock-navigation";
import { getMemberPageAccess } from "@/services/auth";
import { classificationMethod, classificationNotice } from "@/services/ai";
import { mockDashboard } from "@/services/mock";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "명세서 올리기" };

export default async function Upload({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string | string[] }>;
}) {
  const access = await getMemberPageAccess();
  if (access.redirectTo) redirect(access.redirectTo);
  if (access.status === "ready") {
    return (
      <>
        <TopNav signedIn />
        <PageBar title="명세서 올리기" />
        <section className="section reading">
          <h1>명세서 업로드를 준비하고 있어요.</h1>
          <p>{classificationNotice[classificationMethod()]}</p>
          <div className="actions"><ButtonLink href="/sample">샘플 보기</ButtonLink></div>
        </section>
      </>
    );
  }
  const view = mockDashboard(await searchParams);
  const remaining = Math.max(0, view.uploadQuota.limit - view.uploadQuota.used);
  return (
    <>
      <TopNav signedIn plan={view.plan} />
      <PageBar title="명세서 올리기" />
      <UploadWorkflow remaining={remaining} dashboardHref={mockMemberHref("/dashboard", view.plan)} />
    </>
  );
}

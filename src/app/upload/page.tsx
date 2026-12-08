import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageBar } from "@/components/ui/page-bar";
import { TopNav } from "@/components/ui/top-nav";
import { UploadWorkflow } from "@/components/upload/upload-workflow";
import { mockMemberHref } from "@/lib/mock-navigation";
import { isServiceOpen } from "@/services/config";
import { mockDashboard } from "@/services/mock";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "명세서 올리기" };

export default async function Upload({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string | string[] }>;
}) {
  if (!isServiceOpen()) redirect("/sample");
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

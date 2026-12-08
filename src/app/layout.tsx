import type { Metadata } from "next";
import type { ReactNode } from "react";
import { SiteFooter } from "@/components/ui/site-footer";
import { SERVICE_NAME } from "@/lib/site";
import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: `${SERVICE_NAME} · 카드값, 한눈에.`, template: `%s · ${SERVICE_NAME}` },
  description: "카드 명세서 한 장으로 월별 지출과 확인할 결제를 살펴보세요.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko">
      <body>
        <main id="content">{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}

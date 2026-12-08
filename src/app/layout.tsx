import type { Metadata } from "next";
import type { ReactNode } from "react";
import { SiteFooter } from "@/components/ui/site-footer";
import { SERVICE_NAME } from "@/lib/site";
import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import "./globals.css";

// 요청마다 달라지는 CSP nonce가 Next.js의 인라인 스크립트에도 적용되어야 한다.
export const dynamic = "force-dynamic";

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

import Link from "next/link";
import { SERVICE_NAME } from "@/lib/site";
export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="wrap">
        <div className="footer-inner">
          <Link className="wordmark" href="/">
            {SERVICE_NAME}
          </Link>
          <nav aria-label="서비스 안내">
            <Link href="/terms">이용약관</Link>
            <Link href="/privacy">개인정보 처리방침</Link>
            <Link href="/sample">샘플</Link>
          </nav>
        </div>
        <p className="footer-info">사업자 정보 · 공개 전 입력　 문의 이메일 · 공개 전 입력</p>
      </div>
    </footer>
  );
}

import Link from "next/link";
import { mockMemberHref } from "@/lib/mock-navigation";
import type { Plan } from "@/types/dashboard";
import { SERVICE_NAME } from "@/lib/site";

const publicLinks = [
  ["샘플", "/sample"],
  ["요금", "/#pricing"],
  ["로그인", "/login"],
];
const memberLinks = [
  ["대시보드", "/dashboard"],
  ["올리기", "/upload"],
  ["설정", "/settings"],
] as const;

export function TopNav({ signedIn = false, plan = "free" }: { signedIn?: boolean; plan?: Plan }) {
  const links = signedIn
    ? memberLinks.map(([label, path]) => [label, mockMemberHref(path, plan)])
    : publicLinks;
  return (
    <>
      <a className="skip-link" href="#after-menu">
        본문으로 이동
      </a>
      <header className="topbar">
        <nav className="nav-inner" aria-label="주 메뉴">
          <Link className="wordmark" href="/">
            {SERVICE_NAME}
          </Link>
          {links.map(([label, href]) => (
            <Link key={href} href={href}>
              {label}
            </Link>
          ))}
        </nav>
      </header>
      <span id="after-menu" tabIndex={-1} />
    </>
  );
}

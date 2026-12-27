import type { SetAllCookies } from "@supabase/ssr";
import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createCookieClient } from "@/services/supabase";

export async function proxy(request: NextRequest) {
  const changes: Parameters<SetAllCookies>[0] = [];
  const cacheHeaders = new Headers();
  if (/^\/(?:login|consent|dashboard|upload|settings|api)(?:\/|$)/.test(request.nextUrl.pathname)) {
    const client = createCookieClient({
      getAll: () => request.cookies.getAll(),
      setAll(cookies, headers) {
        for (const cookie of cookies) request.cookies.set(cookie.name, cookie.value);
        changes.push(...cookies);
        for (const [name, value] of Object.entries(headers)) cacheHeaders.set(name, value);
      },
    });
    await client?.auth.getClaims();
  }
  const nonce = randomBytes(16).toString("base64");
  const dev = process.env.NODE_ENV === "development";
  const policy = [
    "default-src 'self'", "frame-ancestors 'none'", "object-src 'none'", "base-uri 'none'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "worker-src 'self'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data:",
    dev ? "connect-src 'self' ws: wss:" : "connect-src 'self'",
  ].join("; ");
  const headers = new Headers(request.headers);
  headers.set("Content-Security-Policy", policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", policy);
  for (const { name, value, options } of changes) response.cookies.set(name, value, options);
  cacheHeaders.forEach((value, name) => response.headers.set(name, value));
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|icon\\.svg|favicon\\.ico).*)"],
};

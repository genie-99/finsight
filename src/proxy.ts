import type { SetAllCookies } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { createCookieClient } from "@/services/supabase";

export async function proxy(request: NextRequest) {
  const changes: Parameters<SetAllCookies>[0] = [];
  const cacheHeaders = new Headers();
  const client = createCookieClient({
    getAll: () => request.cookies.getAll(),
    setAll(cookies, headers) {
      for (const cookie of cookies) request.cookies.set(cookie.name, cookie.value);
      changes.push(...cookies);
      for (const [name, value] of Object.entries(headers)) cacheHeaders.set(name, value);
    },
  });
  if (!client) return NextResponse.next();
  await client.auth.getClaims();
  const response = NextResponse.next({ request: { headers: request.headers } });
  for (const { name, value, options } of changes) response.cookies.set(name, value, options);
  cacheHeaders.forEach((value, name) => response.headers.set(name, value));
  return response;
}

export const config = {
  matcher: ["/login", "/consent", "/dashboard", "/upload", "/settings", "/api/:path*"],
};

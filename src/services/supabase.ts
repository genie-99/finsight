import "server-only";
import { createServerClient, type CookieMethodsServer } from "@supabase/ssr";
import { cookies } from "next/headers";

function configuration() {
  const url = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_PUBLISHABLE_KEY?.trim();
  return url && key ? { url, key } : null;
}

export function hasSupabaseConfig() {
  return configuration() !== null;
}

export async function registrationsDisabled(): Promise<boolean> {
  const config = configuration();
  if (!config) return false;
  try {
    const endpoint = new URL("auth/v1/settings", config.url.replace(/\/?$/, "/"));
    const response = await fetch(endpoint.href, {
      headers: { apikey: config.key },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    });
    return response.ok && (await response.json()).disable_signup === true;
  } catch {
    return false;
  }
}

export function createCookieClient(methods: CookieMethodsServer) {
  const config = configuration();
  if (!config) return null;
  return createServerClient(config.url, config.key, {
    cookies: methods,
    cookieOptions: { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" },
  });
}

export async function createRequestClient(mode: "read" | "write" = "read") {
  if (!hasSupabaseConfig()) return null;
  const store = await cookies();
  return createCookieClient({
    getAll: () => store.getAll(),
    setAll(changes) {
      // 읽기 전용 Server Component에서는 proxy가 이미 세션 쿠키를 갱신했다.
      if (mode === "write") {
        for (const { name, value, options } of changes) store.set(name, value, options);
      }
    },
  });
}

import "server-only";
import { createServerClient, type CookieMethodsServer } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";

function configuration() {
  const url = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_PUBLISHABLE_KEY?.trim();
  return url && key ? { url, key } : null;
}

export function hasSupabaseConfig() {
  return configuration() !== null;
}

// 발급자가 role=authenticated, app_metadata.finsight_card_worker=true로 서명한 작업 JWT를 사용한다.
export function createCardWorkerClient() {
  const config = configuration();
  const token = process.env.FINSIGHT_CARD_WORKER_JWT?.trim();
  if (!config || !token) throw new Error("정기 수집 자격 증명을 확인해 주세요.");
  return createClient(config.url, config.key, { accessToken: async () => token });
}

// 구독을 해지하기 전에 탈퇴 설정을 확인하고, 검증된 회원 한 명의 삭제만 허용한다.
export function prepareAccountDeletion(userId: string) {
  const config = configuration();
  const key = process.env.SUPABASE_SECRET_KEY?.trim();
  if (!config || !key) throw new Error("계정을 삭제하지 못했어요.");
  const endpoint = new URL("auth/v1/admin/users/" + encodeURIComponent(userId), config.url.replace(/\/?$/, "/"));
  return async () => {
    const response = await fetch(endpoint, {
      method: "DELETE",
      headers: { apikey: key, Authorization: "Bearer " + key },
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error("계정을 삭제하지 못했어요.");
  };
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

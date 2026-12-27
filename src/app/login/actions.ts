"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { isServiceOpen } from "@/services/config";
import { createRequestClient, registrationsDisabled } from "@/services/supabase";

async function callbackUrl() {
  const requestHeaders = await headers();
  const origin = requestHeaders.get("origin");
  const expectedHost = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host");
  if (!origin || !URL.canParse(origin)) return null;
  const url = new URL(origin);
  if (url.origin !== origin || url.host !== expectedHost) return null;
  const localHttp = url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (!localHttp && url.protocol !== "https:") return null;
  return new URL("/auth/callback", url).href;
}

export async function signIn(provider: string): Promise<never> {
  if (provider !== "google" && provider !== "kakao") redirect("/login?error=auth");
  const redirectTo = await callbackUrl();
  if (!redirectTo) redirect("/login?error=auth");
  if (!isServiceOpen() && !await registrationsDisabled()) redirect("/login?error=closed");
  const client = await createRequestClient("write");
  if (!client) redirect("/login?error=auth");
  const { data, error } = await client.auth.signInWithOAuth({
    provider, options: { redirectTo, skipBrowserRedirect: true },
  });
  if (error || !data.url) redirect("/login?error=auth");
  redirect(data.url);
}

export async function signOut(): Promise<never> {
  const client = await createRequestClient("write");
  if (client) {
    const { error } = await client.auth.signOut({ scope: "local" });
    if (error) throw new Error("로그아웃하지 못했어요. 다시 시도해 주세요.");
  }
  redirect("/");
}

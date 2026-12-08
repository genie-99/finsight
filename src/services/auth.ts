import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { TERMS_VERSION, requiredAgreements } from "@/lib/consent";
import { isServiceOpen } from "./config";
import { createRequestClient } from "./supabase";

export type MemberSession = { client: SupabaseClient; userId: string };
type Access =
  | { status: "closed" | "unconfigured" | "anonymous" | "consent" }
  | ({ status: "ready" } & MemberSession);

async function verifiedMember(client: SupabaseClient): Promise<MemberSession | null> {
  const { data, error } = await client.auth.getUser();
  if (error) {
    if (error.name === "AuthSessionMissingError" || [400, 401, 403].includes(error.status ?? 0)) return null;
    throw new Error("로그인 상태를 확인하지 못했어요.");
  }
  if (!data.user || data.user.is_anonymous) return null;
  return { client, userId: data.user.id };
}

export async function getMemberSession(): Promise<MemberSession | null> {
  const client = await createRequestClient();
  return client ? verifiedMember(client) : null;
}

export async function getAccess(): Promise<Access> {
  if (!isServiceOpen()) return { status: "closed" };
  const client = await createRequestClient();
  if (!client) return { status: "unconfigured" };
  const member = await verifiedMember(client);
  if (!member) return { status: "anonymous" };
  const { data, error } = await client.from("profiles").select("terms_version")
    .eq("user_id", member.userId).maybeSingle();
  if (error) throw new Error("가입 동의를 확인하지 못했어요.");
  if (data?.terms_version !== TERMS_VERSION) return { status: "consent" };
  return { status: "ready", ...member };
}

export async function getMemberPageAccess() {
  const access = await getAccess();
  switch (access.status) {
    case "closed":
      return { redirectTo: (await getMemberSession()) ? "/settings" : "/sample" };
    case "anonymous":
      return { redirectTo: "/login" };
    case "consent":
      return { redirectTo: "/consent" };
    case "ready":
      return { ...access };
    case "unconfigured":
      return { status: access.status };
  }
}

export async function saveAgreements(form: FormData): Promise<"closed" | "anonymous" | "invalid" | "saved"> {
  if (!isServiceOpen()) return "closed";
  const member = await getMemberSession();
  if (!member) return "anonymous";
  if (form.get("termsVersion") !== TERMS_VERSION || !requiredAgreements.every(({ id }) => form.get(id) === "on")) {
    return "invalid";
  }
  const { error } = await member.client.from("profiles").upsert({
    user_id: member.userId, terms_version: TERMS_VERSION, agreed_at: new Date().toISOString(),
  }, { onConflict: "user_id" });
  if (error) throw new Error("가입 동의를 저장하지 못했어요.");
  return "saved";
}

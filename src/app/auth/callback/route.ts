import { isServiceOpen } from "@/services/config";
import { createRequestClient } from "@/services/supabase";

export const dynamic = "force-dynamic";

function redirectTo(path: string) {
  return new Response(null, {
    status: 303,
    headers: { Location: path, "Cache-Control": "private, no-store", Pragma: "no-cache", Expires: "0" },
  });
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const code = params.get("code");
  if (!code || params.has("error")) return redirectTo("/login?error=auth");
  const client = await createRequestClient("write");
  if (!client) return redirectTo("/login?error=auth");
  const { data, error } = await client.auth.exchangeCodeForSession(code);
  if (error || !data.session) return redirectTo("/login?error=auth");
  return redirectTo(isServiceOpen() ? "/dashboard" : "/settings");
}

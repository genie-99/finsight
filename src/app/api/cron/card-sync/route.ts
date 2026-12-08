import { createHash, timingSafeEqual } from "node:crypto";
import { runCardSync } from "@/services/card-sync";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  const digest = (value: string) => createHash("sha256").update(value).digest();
  const options = { headers: { "Cache-Control": "private, no-store" } };
  if (!secret || !timingSafeEqual(digest(request.headers.get("authorization") ?? ""), digest("Bearer " + secret))) {
    return new Response(null, { ...options, status: 401 });
  }
  try {
    const result = await runCardSync();
    return Response.json(result, { ...options, status: result.failed ? 503 : 200 });
  } catch {
    return new Response(null, { ...options, status: 503 });
  }
}

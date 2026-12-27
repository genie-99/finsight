import { isUtf8 } from "node:buffer";
import { BillingError, verifyPolarWebhook } from "@/services/billing";

export const dynamic = "force-dynamic";

const maxBodyBytes = 1_048_576;

function emptyResponse(status: number) {
  return new Response(null, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request): Promise<Response> {
  try {
    const chunks: Uint8Array[] = [];
    let size = 0;
    const reader = request.body?.getReader();
    if (reader) {
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          size += value.byteLength;
          if (size > maxBodyBytes) {
            void reader.cancel().catch(() => {});
            return emptyResponse(413);
          }
          if (value.byteLength) chunks.push(value);
        }
      } finally {
        reader.releaseLock();
      }
    }

    const body = Buffer.concat(chunks, size);
    if (!isUtf8(body)) return emptyResponse(400);
    verifyPolarWebhook(body.toString("utf8"), request.headers);
    return emptyResponse(200);
  } catch (error) {
    return emptyResponse(error instanceof BillingError ? error.status : 500);
  }
}

import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { TERMS_VERSION } from "@/lib/consent";
import type { MemberSession } from "./auth";
import { collectionRows, virtualCollection, virtualProviderEnabled, type CardJob, type CardPage } from "./card-provider";
import { isServiceOpen } from "./config";
import { storageProof } from "./data";
import { createCardWorkerClient } from "./supabase";

export async function readMemberCards({ client, userId }: MemberSession) {
  const { data, error } = await client.from("card_connections")
    .select("id,card_ref,expires_at,revoked_at,last_collected_at,scope").eq("user_id", userId)
    .eq("provider", "virtual").order("agreed_at");
  if (error || !data) throw new Error("카드 연결 상태를 확인하지 못했어요.");
  return data.map(row => ({
    id: String(row.id), ref: String(row.card_ref), expiresAt: String(row.expires_at),
    lastCollectedAt: row.last_collected_at as string | null,
    active: !row.revoked_at && Date.parse(row.expires_at) > Date.now() &&
      ["approvals", "cancellations"].every(scope => row.scope.includes(scope)),
  }));
}

type Collector = {
  current: (id: string) => Promise<CardJob | null>;
  read: (job: CardJob) => CardPage | Promise<CardPage>;
  apply: (job: CardJob, page: CardPage) => Promise<boolean>;
};

export async function collectCard(id: string, collector: Collector): Promise<boolean> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const job = await collector.current(id);
    if (!job) return false;
    let page: CardPage;
    try {
      page = await collector.read(job);
    } catch (error) {
      if (attempt === 0) continue;
      throw error;
    }
    return collector.apply(job, page);
  }
  return false;
}

async function workerRpc(client: SupabaseClient, name: string, params: Record<string, unknown>) {
  const { data, error } = await client.rpc(name, { ...params, p_terms: TERMS_VERSION })
    .setHeader("x-finsight-storage", storageProof());
  if (error) throw new Error("정기 수집을 마치지 못했어요.");
  return data;
}

export async function runCardSync() {
  if (!isServiceOpen() || !virtualProviderEnabled()) throw new Error("카드 제공자를 사용할 수 없어요.");
  const client = createCardWorkerClient();
  const collector: Collector = {
    async current(id) {
      const rows: CardJob[] = await workerRpc(client, "read_sync_card", { p_id: id });
      return rows[0] ?? null;
    },
    read: virtualCollection,
    async apply(job, page) {
      return await workerRpc(client, "apply_card_collection", {
        p_id: job.id, p_cursor: job.cursor, p_status: page.status,
        p_next: page.status === "active" ? page.next : job.cursor,
        p_rows: page.status === "active" ? collectionRows(page.events) : [],
      }) === true;
    },
  };

  let after: string | null = null;
  let collected = 0;
  let failed = 0;
  for (;;) {
    const cards: { id: string }[] = await workerRpc(client, "list_sync_cards", { p_after: after });
    for (const { id } of cards) {
      try {
        if (await collectCard(id, collector)) collected++;
      } catch {
        // 다른 카드 수집은 계속하고, 실패한 카드는 다음 실행에서 저장된 커서부터 다시 읽는다.
        failed++;
      }
    }
    if (cards.length < 100) break;
    after = cards[cards.length - 1].id;
  }
  return { collected, failed };
}

"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { TERMS_VERSION } from "@/lib/consent";
import { virtualCards, virtualProviderEnabled } from "@/services/card-provider";
import { getAccess, getMemberSession } from "@/services/auth";
import { BillingError, cancelSubscriptionsBeforeDeletion, createCheckoutSession, createPortalSession } from "@/services/billing";
import { deleteAllData, StorageError, storageProof } from "@/services/data";
import { prepareAccountDeletion } from "@/services/supabase";
import { signOut } from "../login/actions";

async function openSession(create: (origin: string) => Promise<string>): Promise<never> {
  const request = await headers();
  const origin = request.get("origin");
  const host = request.get("x-forwarded-host") ?? request.get("host");
  if (!origin || !URL.canParse(origin)) redirect("/settings?billing=error");
  const url = new URL(origin);
  const localHttp = url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (url.origin !== origin || url.host !== host || (!localHttp && url.protocol !== "https:")) {
    redirect("/settings?billing=error");
  }

  let destination: string;
  try {
    destination = await create(origin);
  } catch (error) {
    if (!(error instanceof BillingError)) throw error;
    const routes: Partial<Record<BillingError["reason"], string>> = {
      anonymous: "/login", consent: "/consent", closed: "/settings",
      unconfigured: "/settings?billing=unconfigured",
      existing_subscription: "/settings?billing=existing",
    };
    destination = routes[error.reason] ?? "/settings?billing=error";
  }
  redirect(destination);
}

export async function openCheckout(): Promise<never> {
  return openSession(createCheckoutSession);
}

export async function openPortal(): Promise<never> {
  return openSession(createPortalSession);
}

export async function deleteSavedData(): Promise<never> {
  try {
    await deleteAllData();
  } catch (error) {
    if (error instanceof StorageError && error.reason === "anonymous") redirect("/login");
    redirect("/settings?account=data-error");
  }
  revalidatePath("/", "layout");
  redirect("/settings?account=data-deleted");
}

export async function withdrawAccount(): Promise<never> {
  const member = await getMemberSession();
  if (!member) redirect("/login");
  try {
    const deleteAccount = prepareAccountDeletion(member.userId);
    await cancelSubscriptionsBeforeDeletion(member);
    await deleteAccount();
  } catch (error) {
    if (error instanceof BillingError) redirect("/settings?account=cancel-error");
    redirect("/settings?account=withdraw-error");
  }
  revalidatePath("/", "layout");
  return signOut();
}

export async function connectVirtualCard(form: FormData): Promise<never> {
  if (form.get("recurring") !== "on") redirect("/settings?card=consent");
  if (!virtualProviderEnabled()) redirect("/settings?card=unavailable");
  const access = await getAccess();
  if (access.status === "consent") redirect("/consent");
  if (access.status === "anonymous") redirect("/login");
  if (access.status !== "ready") redirect("/settings?card=unavailable");
  const card = virtualCards.find(({ ref }) => ref === form.get("card_ref"));
  if (!card) redirect("/settings?card=error");
  try {
    const { error } = await access.client.rpc("connect_virtual_card", { p_terms: TERMS_VERSION, p_card_ref: card.ref })
      .setHeader("x-finsight-storage", storageProof());
    if (error) throw new Error();
  } catch {
    redirect("/settings?card=error");
  }
  revalidatePath("/settings");
  redirect("/settings?card=connected");
}

export async function disconnectCard(form: FormData): Promise<never> {
  const member = await getMemberSession();
  if (!member) redirect("/login");
  const id = z.uuid().safeParse(form.get("connection"));
  if (!id.success) redirect("/settings?card=error");
  const { data, error } = await member.client.rpc("disconnect_card", { p_id: id.data });
  if (error || data !== true) redirect("/settings?card=error");
  revalidatePath("/settings");
  redirect("/settings?card=disconnected");
}

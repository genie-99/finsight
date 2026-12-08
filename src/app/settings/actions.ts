"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { BillingError, createCheckoutSession, createPortalSession } from "@/services/billing";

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
    const routes = {
      anonymous: "/login", consent: "/consent", closed: "/settings",
      unconfigured: "/settings?billing=unconfigured", unavailable: "/settings?billing=error",
      existing_subscription: "/settings?billing=existing",
    };
    destination = routes[error.reason];
  }
  redirect(destination);
}

export async function openCheckout(): Promise<never> {
  return openSession(createCheckoutSession);
}

export async function openPortal(): Promise<never> {
  return openSession(createPortalSession);
}

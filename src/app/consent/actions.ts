"use server";

import { redirect } from "next/navigation";
import { saveAgreements } from "@/services/auth";

export async function acceptTerms(form: FormData): Promise<never> {
  const result = await saveAgreements(form);
  const destinations = {
    closed: "/settings", anonymous: "/login", invalid: "/consent?error=agreements", saved: "/dashboard",
  };
  redirect(destinations[result]);
}

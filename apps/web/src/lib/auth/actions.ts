"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { ActionResult } from "@/lib/action-result";
import { getTexts } from "@/lib/i18n/server";
import { createClient } from "@/lib/supabase/server";
import {
  createCompanySchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  signInSchema,
} from "./schemas";
import { findInvitation } from "./invitations";
import { requireUser } from "./session";

export async function signIn(input: unknown): Promise<ActionResult> {
  const t = await getTexts();
  const values = signInSchema(t).safeParse(input);
  if (!values.success) return { error: t.errors.check };
  const supabase = await createClient();
  if (!supabase) return { error: t.auth.errors.notConnected };

  const { error } = await supabase.auth.signInWithPassword(values.data);
  if (error) {
    if (error.status === 429) return { error: t.auth.errors.tooMany };
    if (error.status && error.status >= 400 && error.status < 500) {
      return { error: t.auth.errors.wrong };
    }
    console.error("Sign-in failed", error.code ?? error.name);
    return { error: t.errors.failed };
  }
  redirect("/overview");
}

export async function requestPasswordReset(
  input: unknown,
): Promise<ActionResult> {
  const t = await getTexts();
  const values = forgotPasswordSchema(t).safeParse(input);
  if (!values.success) return { error: t.errors.check };
  const supabase = await createClient();
  if (!supabase) return { error: t.auth.errors.notConnected };

  // Supabase ignores this address unless the project allows it, so a forged origin
  // cannot send the link to another site.
  const origin = (await headers()).get("origin");
  const { error } = await supabase.auth.resetPasswordForEmail(
    values.data.email,
    origin ? { redirectTo: `${origin}/auth/confirm` } : undefined,
  );
  if (error) {
    console.error("Password reset request failed", error.code ?? error.name);
    // No answer from Supabase at all, so the address makes no difference.
    if (!error.status) return { error: t.errors.failed };
  }
  // The same answer for every address, so nobody can test who has an account. Only an
  // existing account can fail to get its email, so that is not shown either.
  return { success: t.auth.linkSent };
}

// The person behind an invitation proves that the address is theirs, then chooses a
// password. The email goes only to the invited address, whoever opened the page.
export async function requestAccount(token: string): Promise<ActionResult> {
  const t = await getTexts();
  const invitation = await findInvitation(token);
  if (!invitation) return { error: t.invite.invalid };
  const supabase = await createClient();
  if (!supabase) return { error: t.auth.errors.notConnected };
  const origin = (await headers()).get("origin");
  const { error } = await supabase.auth.signInWithOtp({
    email: invitation.email,
    options: origin ? { emailRedirectTo: `${origin}/auth/confirm` } : undefined,
  });
  if (error) {
    if (error.status === 429) return { error: t.auth.errors.tooMany };
    console.error(
      "Sending an invitation link failed",
      error.code ?? error.name,
    );
    return { error: t.invite.notSent };
  }
  return { success: t.invite.sent(invitation.email) };
}

export async function joinCompany(invitation: string): Promise<ActionResult> {
  const t = await getTexts();
  if (!z.uuid().safeParse(invitation).success) return { error: t.errors.check };
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc("join_company", { invitation });
  if (error) {
    if (error.code === "23505") return { error: t.auth.errors.hasCompany };
    if (error.code === "P0002") return { error: t.invite.invalid };
    console.error("Joining a company failed", error.code);
    return { error: t.errors.failed };
  }
  redirect("/overview");
}

export async function resetPassword(input: unknown): Promise<ActionResult> {
  const t = await getTexts();
  const values = resetPasswordSchema(t).safeParse(input);
  if (!values.success) return { error: t.errors.check };
  const { supabase } = await requireUser();

  const { error } = await supabase.auth.updateUser({
    password: values.data.password,
  });
  if (error) {
    if (error.code === "same_password") {
      return { error: t.auth.errors.samePassword };
    }
    if (error.code === "weak_password") {
      return { error: t.auth.errors.weakPassword };
    }
    if (error.code === "reauthentication_needed") {
      return { error: t.auth.errors.newLink };
    }
    console.error("Password change failed", error.code ?? error.name);
    return { error: t.errors.failed };
  }
  // Whoever knew the old password loses access.
  await supabase.auth.signOut({ scope: "others" });
  redirect("/overview");
}

export async function createCompany(input: unknown): Promise<ActionResult> {
  const t = await getTexts();
  const values = createCompanySchema(t).safeParse(input);
  if (!values.success) return { error: t.errors.check };
  const { supabase } = await requireUser();

  const { error } = await supabase.rpc("create_organization", {
    company_name: values.data.companyName,
    owner_name: values.data.ownerName,
  });
  if (error) {
    if (error.code === "23505") {
      return { error: t.auth.errors.hasCompany };
    }
    console.error("Creating a company failed", error.code);
    return { error: t.errors.failed };
  }
  redirect("/overview");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase?.auth.signOut({ scope: "local" });
  redirect("/sign-in");
}

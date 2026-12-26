"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  createCompanySchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  signInSchema,
} from "./schemas";
import { requireUser } from "./session";

export type ActionResult = { error?: string; success?: string };

const invalid = { error: "Check the form and try again." };
const notConnected = {
  error: "The app is not connected to a database yet, so this cannot work.",
};
const unavailable = {
  error: "Something went wrong on our side. Try again in a moment.",
};
const tooMany = { error: "Too many attempts. Wait a few minutes." };

export async function signIn(input: unknown): Promise<ActionResult> {
  const values = signInSchema.safeParse(input);
  if (!values.success) return invalid;
  const supabase = await createClient();
  if (!supabase) return notConnected;

  const { error } = await supabase.auth.signInWithPassword(values.data);
  if (error) {
    if (error.status === 429) return tooMany;
    if (error.status && error.status >= 400 && error.status < 500) {
      return { error: "The email or password is not correct." };
    }
    console.error("Sign-in failed", error.code ?? error.name);
    return unavailable;
  }
  redirect("/overview");
}

export async function requestPasswordReset(
  input: unknown,
): Promise<ActionResult> {
  const values = forgotPasswordSchema.safeParse(input);
  if (!values.success) return invalid;
  const supabase = await createClient();
  if (!supabase) return notConnected;

  // Supabase ignores this address unless the project allows it, so a forged origin
  // cannot send the link to another site.
  const origin = (await headers()).get("origin");
  const { error } = await supabase.auth.resetPasswordForEmail(
    values.data.email,
    origin ? { redirectTo: `${origin}/auth/confirm` } : undefined,
  );
  if (error) {
    if (error.status === 429) return tooMany;
    console.error("Password reset request failed", error.code ?? error.name);
    return unavailable;
  }
  // The same answer for every address, so nobody can test who has an account.
  return {
    success:
      "If an account uses this address, a link to choose a new password is on its way.",
  };
}

export async function resetPassword(input: unknown): Promise<ActionResult> {
  const values = resetPasswordSchema.safeParse(input);
  if (!values.success) return invalid;
  const { supabase } = await requireUser();

  const { error } = await supabase.auth.updateUser({
    password: values.data.password,
  });
  if (error) {
    if (error.code === "same_password") {
      return { error: "Choose a password you have not used before." };
    }
    if (error.code === "weak_password") {
      return { error: "This password is too weak. Choose a longer one." };
    }
    if (error.code === "reauthentication_needed") {
      return { error: "Request a new link and try again." };
    }
    console.error("Password change failed", error.code ?? error.name);
    return unavailable;
  }
  // Whoever knew the old password loses access.
  await supabase.auth.signOut({ scope: "others" });
  redirect("/overview");
}

export async function createCompany(input: unknown): Promise<ActionResult> {
  const values = createCompanySchema.safeParse(input);
  if (!values.success) return invalid;
  const { supabase } = await requireUser();

  const { error } = await supabase.rpc("create_organization", {
    company_name: values.data.companyName,
    owner_name: values.data.ownerName,
  });
  if (error) {
    if (error.code === "23505") {
      return { error: "Your account already belongs to a company." };
    }
    console.error("Creating a company failed", error.code);
    return unavailable;
  }
  redirect("/overview");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase?.auth.signOut({ scope: "local" });
  redirect("/sign-in");
}

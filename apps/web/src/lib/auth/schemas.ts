import { z } from "zod";
import { text } from "@/lib/form-schemas";
import type { StaffTexts } from "@/lib/i18n/staff";

// Keep in step with minimum_password_length in supabase/config.jsonc.
export const MIN_PASSWORD_LENGTH = 10;

const email = (t: StaffTexts) => z.email(t.auth.errors.email).trim();

export const signInSchema = (t: StaffTexts) =>
  z.object({
    email: email(t),
    password: z.string().min(1, t.auth.errors.password),
  });

export const forgotPasswordSchema = (t: StaffTexts) =>
  z.object({ email: email(t) });

export const resetPasswordSchema = (t: StaffTexts) =>
  z
    .object({
      password: z
        .string()
        .min(MIN_PASSWORD_LENGTH, t.auth.errors.short(MIN_PASSWORD_LENGTH))
        .max(72, t.errors.tooLong(72)),
      confirmation: z.string(),
    })
    .refine((value) => value.password === value.confirmation, {
      path: ["confirmation"],
      message: t.auth.errors.different,
    });

export const createCompanySchema = (t: StaffTexts) =>
  z.object({
    ownerName: text(t, 2, 120, t.auth.errors.fullName),
    companyName: text(t, 2, 120, t.auth.errors.companyName),
  });

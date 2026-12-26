import { z } from "zod";

// Keep in step with minimum_password_length in supabase/config.jsonc.
export const MIN_PASSWORD_LENGTH = 10;

const email = z.email("Enter a valid email address").trim();

export const signInSchema = z.object({
  email,
  password: z.string().min(1, "Enter your password"),
});

export const forgotPasswordSchema = z.object({ email });

export const resetPasswordSchema = z
  .object({
    password: z
      .string()
      .min(
        MIN_PASSWORD_LENGTH,
        `Use at least ${MIN_PASSWORD_LENGTH} characters`,
      )
      .max(72, "Use at most 72 characters"),
    confirmation: z.string(),
  })
  .refine((value) => value.password === value.confirmation, {
    path: ["confirmation"],
    message: "The passwords are not the same",
  });

const name = (message: string) =>
  z.string().trim().min(2, message).max(120, "Use at most 120 characters");

export const createCompanySchema = z.object({
  ownerName: name("Enter your full name"),
  companyName: name("Enter the company name"),
});

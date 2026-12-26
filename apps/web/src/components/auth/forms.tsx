"use client";

import {
  createCompany,
  requestPasswordReset,
  resetPassword,
  signIn,
} from "@/lib/auth/actions";
import {
  createCompanySchema,
  forgotPasswordSchema,
  MIN_PASSWORD_LENGTH,
  resetPasswordSchema,
  signInSchema,
} from "@/lib/auth/schemas";
import { ActionForm } from "./action-form";

export function SignInForm() {
  return (
    <ActionForm
      schema={signInSchema}
      action={signIn}
      submitLabel="Sign in"
      fields={[
        { name: "email", label: "Email", type: "email", autoComplete: "email" },
        {
          name: "password",
          label: "Password",
          type: "password",
          autoComplete: "current-password",
        },
      ]}
    />
  );
}

export function ForgotPasswordForm() {
  return (
    <ActionForm
      schema={forgotPasswordSchema}
      action={requestPasswordReset}
      submitLabel="Send the link"
      fields={[
        { name: "email", label: "Email", type: "email", autoComplete: "email" },
      ]}
    />
  );
}

export function ResetPasswordForm() {
  return (
    <ActionForm
      schema={resetPasswordSchema}
      action={resetPassword}
      submitLabel="Save new password"
      fields={[
        {
          name: "password",
          label: "New password",
          type: "password",
          autoComplete: "new-password",
          hint: `At least ${MIN_PASSWORD_LENGTH} characters`,
        },
        {
          name: "confirmation",
          label: "Repeat the new password",
          type: "password",
          autoComplete: "new-password",
        },
      ]}
    />
  );
}

export function CreateCompanyForm() {
  return (
    <ActionForm
      schema={createCompanySchema}
      action={createCompany}
      submitLabel="Create company"
      fields={[
        { name: "ownerName", label: "Your full name", autoComplete: "name" },
        {
          name: "companyName",
          label: "Company name",
          autoComplete: "organization",
        },
      ]}
    />
  );
}

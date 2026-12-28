"use client";

import { z } from "zod";
import {
  createCompany,
  joinCompany,
  requestAccount,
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
import { useTexts } from "@/lib/i18n/client";
import { ActionForm } from "@/components/ui/action-form";

export function SignInForm() {
  const t = useTexts();
  return (
    <ActionForm
      schema={signInSchema(t)}
      action={signIn}
      submitLabel={t.auth.signIn}
      fields={[
        {
          name: "email",
          label: t.auth.email,
          type: "email",
          autoComplete: "email",
        },
        {
          name: "password",
          label: t.auth.password,
          type: "password",
          autoComplete: "current-password",
        },
      ]}
    />
  );
}

export function ForgotPasswordForm() {
  const t = useTexts();
  return (
    <ActionForm
      schema={forgotPasswordSchema(t)}
      action={requestPasswordReset}
      submitLabel={t.auth.sendLink}
      fields={[
        {
          name: "email",
          label: t.auth.email,
          type: "email",
          autoComplete: "email",
        },
      ]}
    />
  );
}

export function ResetPasswordForm() {
  const t = useTexts();
  return (
    <ActionForm
      schema={resetPasswordSchema(t)}
      action={resetPassword}
      submitLabel={t.auth.savePassword}
      fields={[
        {
          name: "password",
          label: t.auth.newPassword,
          type: "password",
          autoComplete: "new-password",
          hint: t.auth.atLeast(MIN_PASSWORD_LENGTH),
        },
        {
          name: "confirmation",
          label: t.auth.repeatPassword,
          type: "password",
          autoComplete: "new-password",
        },
      ]}
    />
  );
}

export function CreateCompanyForm() {
  const t = useTexts();
  return (
    <ActionForm
      schema={createCompanySchema(t)}
      action={createCompany}
      submitLabel={t.auth.createCompany}
      fields={[
        { name: "ownerName", label: t.auth.fullName, autoComplete: "name" },
        {
          name: "companyName",
          label: t.auth.companyName,
          autoComplete: "organization",
        },
      ]}
    />
  );
}

export function InvitationForm({ token }: { token: string }) {
  return (
    <ActionForm
      schema={z.object({})}
      action={requestAccount.bind(null, token)}
      submitLabel={useTexts().auth.sendLink}
      fields={[]}
    />
  );
}

export function JoinForm({ id, company }: { id: string; company: string }) {
  return (
    <ActionForm
      schema={z.object({})}
      action={joinCompany.bind(null, id)}
      submitLabel={useTexts().invite.join(company)}
      fields={[]}
    />
  );
}

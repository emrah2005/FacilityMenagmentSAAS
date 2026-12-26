import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthHeading } from "@/components/auth/auth-heading";
import { ResetPasswordForm } from "@/components/auth/forms";
import { Skeleton } from "@/components/ui/states";
import { requireUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "New password" };

export default function ResetPasswordPage() {
  return (
    <>
      <AuthHeading
        title="Choose a new password"
        text="You will be signed out on your other devices."
      />
      <Suspense fallback={<Skeleton className="h-52" />}>
        <SignedInForm />
      </Suspense>
    </>
  );
}

async function SignedInForm() {
  await requireUser();
  return <ResetPasswordForm />;
}

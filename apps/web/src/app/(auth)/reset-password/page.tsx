import { Suspense } from "react";
import { AuthHeading } from "@/components/auth/auth-heading";
import { ResetPasswordForm } from "@/components/auth/forms";
import { Skeleton } from "@/components/ui/states";
import { requireUser } from "@/lib/auth/session";
import { getTexts, titleIn } from "@/lib/i18n/server";

export const generateMetadata = titleIn((t) => t.auth.newPasswordTitle);

export default async function ResetPasswordPage() {
  const t = await getTexts();
  return (
    <>
      <AuthHeading title={t.auth.choosePassword} text={t.auth.otherDevices} />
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

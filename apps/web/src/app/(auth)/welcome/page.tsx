import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthHeading } from "@/components/auth/auth-heading";
import { CreateCompanyForm } from "@/components/auth/forms";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { Skeleton } from "@/components/ui/states";
import { getWorkspace } from "@/lib/auth/session";
import { getTexts, titleIn } from "@/lib/i18n/server";

export const generateMetadata = titleIn((t) => t.auth.createTitle);

export default async function WelcomePage() {
  const t = await getTexts();
  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <AuthHeading title={t.auth.createTitle} text={t.auth.createText} />
        <SignOutButton />
      </div>
      <Suspense fallback={<Skeleton className="h-52" />}>
        <NewCompany />
      </Suspense>
    </>
  );
}

async function NewCompany() {
  if (await getWorkspace()) redirect("/overview");
  return <CreateCompanyForm />;
}

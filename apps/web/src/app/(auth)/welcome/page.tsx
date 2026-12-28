import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthHeading } from "@/components/auth/auth-heading";
import { CreateCompanyForm, JoinForm } from "@/components/auth/forms";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { Skeleton } from "@/components/ui/states";
import { listMyInvitations } from "@/lib/auth/invitations";
import { getWorkspace, isAccessOff } from "@/lib/auth/session";
import { getTexts, titleIn } from "@/lib/i18n/server";

export const generateMetadata = titleIn((t) => t.auth.createTitle);

export default function WelcomePage() {
  return (
    <Suspense fallback={<Skeleton className="h-52" />}>
      <Welcome />
    </Suspense>
  );
}

async function Welcome() {
  const t = await getTexts();
  if (await getWorkspace()) redirect("/overview");
  if (await isAccessOff()) redirect("/no-access");
  const invitations = await listMyInvitations();
  const isInvited = invitations.length > 0;
  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <AuthHeading
          title={isInvited ? t.invite.title : t.auth.createTitle}
          text={isInvited ? t.invite.accept : t.auth.createText}
        />
        <SignOutButton />
      </div>
      {isInvited ? (
        <>
          <div className="grid gap-3">
            {invitations.map(({ id, company }) => (
              <JoinForm key={id} id={id} company={company} />
            ))}
          </div>
          {/* Anybody can send an invitation, so it must not block the other way. */}
          <details className="mt-6">
            <summary className="cursor-pointer py-2 text-primary">
              {t.invite.ownCompany}
            </summary>
            <div className="mt-3">
              <CreateCompanyForm />
            </div>
          </details>
        </>
      ) : (
        <CreateCompanyForm />
      )}
    </>
  );
}

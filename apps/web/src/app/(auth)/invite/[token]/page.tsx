import Link from "next/link";
import { Suspense } from "react";
import { AuthHeading } from "@/components/auth/auth-heading";
import { InvitationForm } from "@/components/auth/forms";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/states";
import { findInvitation } from "@/lib/auth/invitations";
import { getTexts, titleIn } from "@/lib/i18n/server";

export const generateMetadata = titleIn((t) => t.invite.title);

export default function InvitePage({ params }: PageProps<"/invite/[token]">) {
  return (
    <Suspense fallback={<Skeleton className="h-52" />}>
      <Invitation params={params} />
    </Suspense>
  );
}

async function Invitation({
  params,
}: Pick<PageProps<"/invite/[token]">, "params">) {
  const [{ token }, t] = await Promise.all([params, getTexts()]);
  const invitation = await findInvitation(token);
  if (!invitation) {
    return (
      <>
        <AuthHeading title={t.invite.invalidTitle} text={t.invite.invalid} />
        <Link
          href="/sign-in"
          className={buttonVariants({ className: "w-full" })}
        >
          {t.auth.signIn}
        </Link>
      </>
    );
  }
  return (
    <>
      <AuthHeading
        title={t.invite.join(invitation.company)}
        text={t.invite.hello(invitation.name)}
      />
      <p className="mb-5 break-words">{t.invite.steps(invitation.email)}</p>
      <InvitationForm token={token} />
      <p className="mt-5 text-center">
        <Link href="/sign-in" className="text-primary hover:underline">
          {t.invite.hasAccount}
        </Link>
      </p>
    </>
  );
}

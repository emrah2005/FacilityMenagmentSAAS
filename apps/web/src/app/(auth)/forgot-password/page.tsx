import Link from "next/link";
import { Suspense } from "react";
import { AuthHeading } from "@/components/auth/auth-heading";
import { ForgotPasswordForm } from "@/components/auth/forms";
import { Notice } from "@/components/ui/form";
import { getTexts, titleIn } from "@/lib/i18n/server";

export const generateMetadata = titleIn((t) => t.auth.forgotTitle);

export default async function ForgotPasswordPage({
  searchParams,
}: PageProps<"/forgot-password">) {
  const t = await getTexts();
  return (
    <>
      <AuthHeading title={t.auth.choosePassword} text={t.auth.linkText} />
      <Suspense fallback={null}>
        <InvalidLinkNotice searchParams={searchParams} />
      </Suspense>
      <ForgotPasswordForm />
      <p className="mt-5 text-center">
        <Link href="/sign-in" className="text-primary hover:underline">
          {t.auth.backToSignIn}
        </Link>
      </p>
    </>
  );
}

async function InvalidLinkNotice({
  searchParams,
}: Pick<PageProps<"/forgot-password">, "searchParams">) {
  if ((await searchParams).link !== "invalid") return null;
  return (
    <div className="mb-4">
      <Notice tone="danger">{(await getTexts()).auth.invalidLink}</Notice>
    </div>
  );
}

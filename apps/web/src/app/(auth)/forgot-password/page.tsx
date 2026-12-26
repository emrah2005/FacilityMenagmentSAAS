import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AuthHeading } from "@/components/auth/auth-heading";
import { ForgotPasswordForm } from "@/components/auth/forms";
import { Notice } from "@/components/ui/form";

export const metadata: Metadata = { title: "Forgot password" };

export default function ForgotPasswordPage({
  searchParams,
}: PageProps<"/forgot-password">) {
  return (
    <>
      <AuthHeading
        title="Choose a new password"
        text="We send a link to your email address."
      />
      <Suspense fallback={null}>
        <InvalidLinkNotice searchParams={searchParams} />
      </Suspense>
      <ForgotPasswordForm />
      <p className="mt-5 text-center">
        <Link href="/sign-in" className="text-primary hover:underline">
          Back to sign in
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
      <Notice tone="danger">
        This link was already used or has expired. Request a new one and open it
        in this browser.
      </Notice>
    </div>
  );
}

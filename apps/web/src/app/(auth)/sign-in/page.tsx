import Link from "next/link";
import { AuthHeading } from "@/components/auth/auth-heading";
import { SignInForm } from "@/components/auth/forms";
import { Notice } from "@/components/ui/form";
import { getTexts, titleIn } from "@/lib/i18n/server";
import { getSupabaseConfig } from "@/lib/supabase/config";

export const generateMetadata = titleIn((t) => t.auth.signInTitle);

export default async function SignInPage() {
  const t = await getTexts();
  return (
    <>
      <AuthHeading title={t.auth.signInTitle} text={t.auth.signInText} />
      {process.env.NODE_ENV === "development" && !getSupabaseConfig() && (
        <div className="mb-4">
          <Notice tone="warning">
            {t.auth.noDatabase}{" "}
            <Link href="/preview/overview" className="font-medium underline">
              {t.auth.samples}
            </Link>
          </Notice>
        </div>
      )}
      <SignInForm />
      <p className="mt-5 text-center">
        <Link href="/forgot-password" className="text-primary hover:underline">
          {t.auth.forgot}
        </Link>
      </p>
    </>
  );
}

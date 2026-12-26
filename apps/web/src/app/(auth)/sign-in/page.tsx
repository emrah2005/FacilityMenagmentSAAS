import type { Metadata } from "next";
import Link from "next/link";
import { AuthHeading } from "@/components/auth/auth-heading";
import { SignInForm } from "@/components/auth/forms";
import { Notice } from "@/components/ui/form";
import { getSupabaseConfig } from "@/lib/supabase/config";

export const metadata: Metadata = { title: "Sign in" };

export default function SignInPage() {
  return (
    <>
      <AuthHeading
        title="Sign in"
        text="Use the email address your company registered."
      />
      {process.env.NODE_ENV === "development" && !getSupabaseConfig() && (
        <div className="mb-4">
          <Notice tone="warning">
            No database is connected, so nobody can sign in yet.{" "}
            <Link href="/preview/overview" className="font-medium underline">
              See the screens with sample data
            </Link>
          </Notice>
        </div>
      )}
      <SignInForm />
      <p className="mt-5 text-center">
        <Link href="/forgot-password" className="text-primary hover:underline">
          Forgot your password?
        </Link>
      </p>
    </>
  );
}

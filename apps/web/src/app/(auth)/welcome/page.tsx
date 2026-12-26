import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthHeading } from "@/components/auth/auth-heading";
import { CreateCompanyForm } from "@/components/auth/forms";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { Skeleton } from "@/components/ui/states";
import { getWorkspace } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Create your company" };

export default function WelcomePage() {
  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <AuthHeading title="Create your company" text="You become its owner." />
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

import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthHeading } from "@/components/auth/auth-heading";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/states";
import { signOut } from "@/lib/auth/actions";
import { isAccessOff } from "@/lib/auth/session";
import { getTexts, titleIn } from "@/lib/i18n/server";

export const generateMetadata = titleIn((t) => t.auth.accessOffTitle);

// For somebody who was deactivated, or whose company was closed.
export default function NoAccessPage() {
  return (
    <Suspense fallback={<Skeleton className="h-52" />}>
      <AccessOff />
    </Suspense>
  );
}

async function AccessOff() {
  const t = await getTexts();
  if (!(await isAccessOff())) redirect("/overview");
  return (
    <>
      <AuthHeading title={t.auth.accessOffTitle} text={t.auth.accessOffText} />
      <form action={signOut}>
        <Button className="w-full">{t.signOut}</Button>
      </form>
    </>
  );
}

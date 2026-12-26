import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { signOut } from "@/lib/auth/actions";
import { getTexts } from "@/lib/i18n/server";

export async function SignOutButton() {
  const t = await getTexts();
  return (
    <form action={signOut}>
      <Button variant="ghost" size="icon" aria-label={t.signOut}>
        <LogOut aria-hidden />
      </Button>
    </form>
  );
}

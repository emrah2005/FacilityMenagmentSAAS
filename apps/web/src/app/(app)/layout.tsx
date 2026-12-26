import { Suspense } from "react";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { Account } from "@/components/shell/account";
import { AppShell } from "@/components/shell/app-shell";
import { LanguageSwitch } from "@/components/shell/language-switch";
import type { NavigationItem } from "@/components/shell/navigation";
import { Skeleton } from "@/components/ui/states";
import { requireWorkspace } from "@/lib/auth/session";
import { getTexts } from "@/lib/i18n/server";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const t = await getTexts();
  // Add an item only when its page works from screen to database.
  const navigation: NavigationItem[] = [
    {
      label: t.overview.title,
      icon: "overview",
      section: t.workspace,
      href: "/overview",
    },
    {
      label: t.properties.title,
      icon: "properties",
      section: t.workspace,
      href: "/properties",
      covers: ["/buildings", "/units"],
    },
    {
      label: t.workOrders.title,
      icon: "workOrders",
      section: t.workspace,
      href: "/work-orders",
    },
  ];
  return (
    <AppShell
      navigation={navigation}
      account={
        <div className="space-y-2">
          <Suspense fallback={<Skeleton className="h-12" />}>
            <CurrentAccount />
          </Suspense>
          <LanguageSwitch />
        </div>
      }
    >
      {children}
    </AppShell>
  );
}

async function CurrentAccount() {
  const [{ name, role, organization }, t] = await Promise.all([
    requireWorkspace(),
    getTexts(),
  ]);
  return (
    <Account
      name={name ?? t.unnamed}
      role={t.roles[role] ?? role}
      company={organization.name}
    >
      <SignOutButton />
    </Account>
  );
}

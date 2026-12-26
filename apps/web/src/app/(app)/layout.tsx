import { Suspense } from "react";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { Account } from "@/components/shell/account";
import { AppShell } from "@/components/shell/app-shell";
import type { NavigationItem } from "@/components/shell/navigation";
import { Skeleton } from "@/components/ui/states";
import { requireWorkspace } from "@/lib/auth/session";

// Add an item only when its page works from screen to database.
const navigation: NavigationItem[] = [
  {
    label: "Overview",
    icon: "overview",
    section: "Workspace",
    href: "/overview",
  },
];

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <AppShell
      navigation={navigation}
      account={
        <Suspense fallback={<Skeleton className="h-12" />}>
          <CurrentAccount />
        </Suspense>
      }
    >
      {children}
    </AppShell>
  );
}

async function CurrentAccount() {
  const { name, role, organization } = await requireWorkspace();
  return (
    <Account name={name} role={role} company={organization.name}>
      <SignOutButton />
    </Account>
  );
}

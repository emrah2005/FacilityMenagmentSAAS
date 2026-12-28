import { Suspense } from "react";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { NotificationBell } from "@/components/notifications/bell";
import { Account } from "@/components/shell/account";
import { AppShell } from "@/components/shell/app-shell";
import { LanguageSwitch } from "@/components/shell/language-switch";
import type { NavigationItem } from "@/components/shell/navigation";
import { Skeleton } from "@/components/ui/states";
import { requireWorkspace } from "@/lib/auth/session";
import { getTexts } from "@/lib/i18n/server";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const t = await getTexts();
  const { can } = await requireWorkspace();
  // Technicians see only their own work, so a second list of all work would be the same.
  const seesAllWork = can("work_orders.read");
  // Add an item only when its page works from screen to database.
  const navigation: NavigationItem[] = [
    {
      label: t.overview.title,
      icon: "overview",
      section: t.workspace,
      href: "/overview",
    },
    {
      label: t.tasks.title,
      icon: "tasks",
      section: t.workspace,
      href: "/tasks",
      covers: seesAllWork ? [] : ["/work-orders"],
    },
    {
      label: t.properties.title,
      icon: "properties",
      section: t.workspace,
      href: "/properties",
      covers: ["/buildings", "/units"],
    },
  ];
  if (seesAllWork) {
    navigation.push({
      label: t.workOrders.title,
      icon: "workOrders",
      section: t.workspace,
      href: "/work-orders",
    });
  }
  if (can("assets.read")) {
    navigation.push({
      label: t.assets.title,
      icon: "assets",
      section: t.workspace,
      href: "/assets",
    });
  }
  if (can("maintenance.read")) {
    navigation.push({
      label: t.maintenance.title,
      icon: "maintenance",
      section: t.workspace,
      href: "/maintenance",
    });
  }
  if (can("contractors.read")) {
    navigation.push({
      label: t.contractors.title,
      icon: "contractors",
      section: t.workspace,
      href: "/contractors",
    });
  }
  if (can("members.read")) {
    navigation.push({
      label: t.employees.title,
      icon: "people",
      section: t.workspace,
      href: "/employees",
      covers: ["/departments"],
    });
  }
  return (
    <AppShell
      navigation={navigation}
      tools={<NotificationBell />}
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

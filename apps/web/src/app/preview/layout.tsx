import { Bell, Search } from "lucide-react";
import type { Metadata } from "next";
import { Account } from "@/components/shell/account";
import { AppShell } from "@/components/shell/app-shell";
import type { NavigationItem } from "@/components/shell/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { controlClass } from "@/components/ui/form";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Design preview" };

const workspace = "Workspace" as const;

const navigation: NavigationItem[] = [
  {
    label: "Overview",
    icon: "overview",
    section: workspace,
    href: "/preview/overview",
  },
  { label: "Work orders", icon: "workOrders", section: workspace },
  {
    label: "Properties",
    icon: "properties",
    section: workspace,
    href: "/preview/properties",
  },
  { label: "Assets", icon: "assets", section: workspace },
  { label: "Maintenance", icon: "maintenance", section: workspace },
  { label: "Contracts", icon: "contracts", section: workspace },
  { label: "Contractors", icon: "contractors", section: workspace },
  { label: "People", icon: "people", section: workspace },
  { label: "Finance", icon: "finance", section: workspace },
  { label: "Reports", icon: "reports", section: workspace },
  { label: "Settings", icon: "settings", section: "Administration" },
];

// Shows the design with invented data. proxy.ts returns 404 for it outside development.
export default function PreviewLayout({ children }: LayoutProps<"/preview">) {
  return (
    <AppShell
      navigation={navigation}
      account={
        <Account name="Sample Owner" role="Owner" company="Sample Company" />
      }
      tools={
        <>
          <div className="relative hidden w-72 md:block">
            <Search
              className="absolute top-3 left-3 size-4 text-muted"
              aria-hidden
            />
            <input
              disabled
              aria-label="Search, not available yet"
              placeholder="Search comes later"
              className={cn(controlClass, "pl-9")}
            />
          </div>
          <div className="ml-auto flex items-center gap-3">
            <Badge tone="warning">Sample data</Badge>
            <Button
              variant="ghost"
              size="icon"
              disabled
              aria-label="Notifications, not available yet"
            >
              <Bell aria-hidden />
            </Button>
          </div>
        </>
      }
    >
      {children}
    </AppShell>
  );
}

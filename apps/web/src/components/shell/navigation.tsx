"use client";

import {
  Building2,
  ChartColumn,
  ClipboardList,
  ListChecks,
  FileText,
  HardHat,
  LayoutDashboard,
  Menu,
  Package,
  Settings,
  Users,
  Wallet,
  Wrench,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import { Suspense, useState, type ComponentProps, type ReactNode } from "react";
import { useTexts } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";
import { Brand } from "./brand";

const icons = {
  overview: LayoutDashboard,
  tasks: ListChecks,
  workOrders: ClipboardList,
  properties: Building2,
  assets: Package,
  maintenance: Wrench,
  contracts: FileText,
  contractors: HardHat,
  people: Users,
  finance: Wallet,
  reports: ChartColumn,
  settings: Settings,
};

export type NavigationItem = {
  label: string;
  icon: keyof typeof icons;
  section: string;
  // Without an address the item is shown as planned and cannot be clicked.
  href?: string;
  // Other addresses that belong to this item.
  covers?: string[];
};

const rowClass = "flex h-10 items-center gap-3 rounded-control px-3";

// The menu shows at once; the current page is marked when its address is known.
export function Navigation(props: {
  items: NavigationItem[];
  onNavigate?: () => void;
}) {
  return (
    <Suspense fallback={<NavigationList {...props} pathname="" />}>
      <CurrentNavigation {...props} />
    </Suspense>
  );
}

function CurrentNavigation(props: ComponentProps<typeof Navigation>) {
  return <NavigationList {...props} pathname={usePathname()} />;
}

function NavigationList({
  items,
  onNavigate,
  pathname,
}: ComponentProps<typeof Navigation> & { pathname: string }) {
  const t = useTexts();
  const sections = [...new Set(items.map((item) => item.section))];

  return (
    <nav aria-label={t.mainMenu} className="overflow-y-auto px-3 pb-4">
      {sections.map((section) => (
        <div key={section} className="mb-5">
          <h2 className="mb-1.5 px-3 font-sans text-xs font-semibold tracking-wide text-muted uppercase">
            {section}
          </h2>
          <ul className="space-y-0.5">
            {items
              .filter((item) => item.section === section)
              .map(({ label, icon, href, covers = [] }) => {
                const Icon = icons[icon];
                if (!href) {
                  return (
                    <li key={label} className={cn(rowClass, "text-muted")}>
                      <Icon className="size-4.5" aria-hidden />
                      {label}
                      <span className="ml-auto text-xs">{t.later}</span>
                    </li>
                  );
                }
                const active = [href, ...covers].some(
                  (path) =>
                    pathname === path || pathname.startsWith(`${path}/`),
                );
                return (
                  <li key={label}>
                    <Link
                      href={href}
                      onClick={onNavigate}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        rowClass,
                        active
                          ? "bg-primary-soft font-medium shadow-[inset_3px_0_0_var(--color-accent)]"
                          : "hover:bg-canvas",
                      )}
                    >
                      <Icon className="size-4.5" aria-hidden />
                      {label}
                    </Link>
                  </li>
                );
              })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export function MobileNavigation({
  items,
  children,
}: {
  items: NavigationItem[];
  children: ReactNode;
}) {
  const t = useTexts();
  const [open, setOpen] = useState(false);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger
        className="grid size-10 place-items-center rounded-control hover:bg-canvas lg:hidden"
        aria-label={t.openMenu}
      >
        <Menu className="size-5" aria-hidden />
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-30 bg-ink/40" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed inset-y-0 left-0 z-40 flex w-72 flex-col on-dark bg-surface text-ink"
        >
          <Dialog.Title className="sr-only">{t.menu}</Dialog.Title>
          <div className="flex items-center justify-between p-4">
            <Brand />
            <Dialog.Close
              className="grid size-10 place-items-center rounded-control hover:bg-canvas"
              aria-label={t.closeMenu}
            >
              <X className="size-5" aria-hidden />
            </Dialog.Close>
          </div>
          <Navigation items={items} onNavigate={() => setOpen(false)} />
          <div className="mt-auto border-t border-line p-4">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

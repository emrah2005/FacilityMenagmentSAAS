import type { ReactNode } from "react";
import {
  MobileNavigation,
  Navigation,
  type NavigationItem,
} from "./navigation";
import { getTexts } from "@/lib/i18n/server";
import { Brand } from "./brand";

export async function AppShell({
  navigation,
  account,
  tools,
  children,
}: {
  navigation: NavigationItem[];
  account: ReactNode;
  tools?: ReactNode;
  children: ReactNode;
}) {
  const t = await getTexts();
  return (
    <div className="flex min-h-dvh">
      <a
        href="#content"
        className="sr-only z-50 rounded-control bg-brand px-4 py-2 text-white focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        {t.skipToContent}
      </a>
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-line on-dark bg-surface text-ink lg:flex print:hidden">
        <div className="px-5 py-6">
          <Brand />
        </div>
        <Navigation items={navigation} />
        <div className="mt-auto border-t border-line p-4">{account}</div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-line bg-surface px-4 sm:px-6 print:hidden">
          <MobileNavigation items={navigation}>{account}</MobileNavigation>
          {tools}
        </header>
        <main
          id="content"
          className="mx-auto w-full max-w-[90rem] flex-1 p-4 sm:p-6"
        >
          {children}
        </main>
      </div>
    </div>
  );
}

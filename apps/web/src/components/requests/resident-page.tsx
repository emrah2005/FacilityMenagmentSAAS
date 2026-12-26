import Link from "next/link";
import type { ReactNode } from "react";
import { Brand } from "@/components/shell/brand";
import {
  languageNames,
  residentTexts,
  type Language,
} from "@/lib/i18n/resident";

export function ResidentPage({
  language,
  path,
  company,
  title,
  children,
}: {
  language: Language;
  path: string;
  company?: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <div lang={language} className="flex min-h-dvh flex-col">
      <header className="on-dark brand-grid bg-surface text-ink">
        <div className="mx-auto flex w-full max-w-lg flex-wrap items-center justify-between gap-3 px-4 py-3">
          <p className="font-semibold">{company}</p>
          <nav
            aria-label={residentTexts(language).language}
            className="flex gap-3"
          >
            {Object.entries(languageNames).map(([key, name]) => (
              <Link
                key={key}
                href={`${path}?lang=${key}`}
                lang={key}
                aria-current={key === language ? "true" : undefined}
                className={
                  key === language
                    ? "py-2 font-medium"
                    : "py-2 text-primary hover:underline"
                }
              >
                {name}
              </Link>
            ))}
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-lg flex-1 px-4 py-6">
        <h1 className="mb-4 text-2xl font-bold tracking-tight">{title}</h1>
        {children}
      </main>
      <footer className="mx-auto w-full max-w-lg px-4 pb-8">
        <Brand />
      </footer>
    </div>
  );
}

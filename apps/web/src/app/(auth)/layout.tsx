import { Brand, BrandPath } from "@/components/shell/brand";
import { LanguageSwitch } from "@/components/shell/language-switch";
import { getTexts } from "@/lib/i18n/server";

export default async function AuthLayout({ children }: LayoutProps<"/">) {
  const t = await getTexts();
  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      <header className="on-dark brand-grid flex flex-col justify-between gap-10 bg-surface p-6 text-ink lg:w-1/2 lg:p-14">
        <div className="lg:hidden">
          <Brand />
        </div>
        <div className="my-auto hidden lg:block">
          <Brand large />
          <p className="mt-10 font-display text-2xl font-medium">{t.tagline}</p>
          <BrandPath className="mt-16 w-full max-w-md" />
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 p-4">
        <div className="rounded-card border border-line bg-surface p-6 sm:p-8">
          {children}
        </div>
        <LanguageSwitch />
      </main>
    </div>
  );
}

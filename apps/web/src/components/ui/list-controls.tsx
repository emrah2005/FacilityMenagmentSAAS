import { Search } from "lucide-react";
import Link from "next/link";
import { getTexts } from "@/lib/i18n/server";
import { cn } from "@/lib/utils";
import { buttonVariants } from "./button";
import { controlClass } from "./form";

export function SearchBox({
  label,
  placeholder,
  value,
}: {
  label: string;
  placeholder: string;
  value: string;
}) {
  return (
    <div className="relative min-w-48 flex-1">
      <Search
        className="pointer-events-none absolute top-3 left-3 size-4 text-muted"
        aria-hidden
      />
      <input
        type="search"
        name="search"
        maxLength={100}
        defaultValue={value}
        aria-label={label}
        placeholder={placeholder}
        className={cn(controlClass, "pl-9")}
      />
    </div>
  );
}

export function Choice({
  name,
  label,
  value,
  options,
}: {
  name: string;
  label: string;
  value: string;
  options: Record<string, string> | [string, string][];
}) {
  return (
    <select
      name={name}
      aria-label={label}
      defaultValue={value}
      className={cn(controlClass, "lg:w-44")}
    >
      {(Array.isArray(options) ? options : Object.entries(options)).map(
        ([key, text]) => (
          <option key={key} value={key}>
            {text}
          </option>
        ),
      )}
    </select>
  );
}

export async function Pages({
  page,
  pages,
  href,
}: {
  page: number;
  pages: number;
  href: (page: number) => string;
}) {
  if (pages < 2) return null;
  const t = await getTexts();
  const linkClass = buttonVariants({ variant: "outline" });
  return (
    <nav
      aria-label={t.pages}
      className="mt-6 flex items-center justify-center gap-4"
    >
      {page > 1 && (
        <Link href={href(page - 1)} className={linkClass}>
          {t.previous}
        </Link>
      )}
      <span className="text-muted">{t.pageOf(page, pages)}</span>
      {page < pages && (
        <Link href={href(page + 1)} className={linkClass}>
          {t.next}
        </Link>
      )}
    </nav>
  );
}

import type { ReactNode } from "react";

export function Account({
  name,
  role,
  company,
  children,
}: {
  name: string;
  role: string;
  company: string;
  children?: ReactNode;
}) {
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join("")
    .toUpperCase();

  return (
    <div className="flex items-center gap-3">
      <span
        aria-hidden
        className="grid size-9 shrink-0 place-items-center rounded-full bg-primary-soft text-xs font-semibold text-primary-hover"
      >
        {initials}
      </span>
      <div className="min-w-0 flex-1 leading-tight">
        <p className="truncate font-medium">{name}</p>
        <p className="truncate text-xs text-muted">{role}</p>
        <p className="truncate text-xs text-muted">{company}</p>
      </div>
      {children}
    </div>
  );
}

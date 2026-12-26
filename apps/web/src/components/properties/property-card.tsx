import { Building2 } from "lucide-react";
import Link from "next/link";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import type { StaffTexts } from "@/lib/i18n/staff";
import { cn } from "@/lib/utils";

const headers: Record<keyof StaffTexts["properties"]["types"], string> = {
  residential: "bg-primary-soft text-primary",
  commercial: "bg-success-soft text-success",
  mixed: "bg-progress-soft text-progress",
  industrial: "bg-warning-soft text-warning",
};

export function PropertyCard({
  property,
  summary,
  badge,
  figures,
  href,
}: {
  property: {
    name: string;
    address: string;
    type: keyof StaffTexts["properties"]["types"];
  };
  summary: string;
  badge: { label: string; tone: BadgeTone };
  figures: Record<string, string | number>;
  href?: string;
}) {
  return (
    <li className="relative overflow-hidden rounded-card border border-line bg-surface has-[a:hover]:border-primary">
      <div
        className={cn(
          "flex h-24 items-start justify-between p-4",
          headers[property.type],
        )}
      >
        <Building2 className="size-7" aria-hidden />
        <span className="flex rounded-full ring-2 ring-surface">
          <Badge tone={badge.tone}>{badge.label}</Badge>
        </span>
      </div>
      <div className="p-5">
        <h2 className="text-base font-semibold">
          {href ? (
            // The link covers the whole card.
            <Link href={href} className="after:absolute after:inset-0">
              {property.name}
            </Link>
          ) : (
            property.name
          )}
        </h2>
        <p className="mt-0.5 text-muted">{property.address}</p>
        <p className="mt-2 text-xs text-muted">{summary}</p>
        <dl className="mt-4 grid grid-cols-3 gap-3 border-t border-line pt-4">
          {Object.entries(figures).map(([label, value]) => (
            <div key={label} className="flex flex-col-reverse justify-end">
              <dt className="text-xs text-muted">{label}</dt>
              <dd className="text-base font-semibold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </li>
  );
}

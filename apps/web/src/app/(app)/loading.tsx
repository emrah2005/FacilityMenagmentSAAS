"use client";

import { Skeleton } from "@/components/ui/states";
import { useTexts } from "@/lib/i18n/client";

export default function Loading() {
  const t = useTexts();
  return (
    <div role="status" aria-label={t.loading} className="space-y-4">
      <Skeleton className="h-14 max-w-sm" />
      <Skeleton className="h-64" />
    </div>
  );
}

"use client";

import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";
import { readLanguage, residentTexts } from "@/lib/i18n/resident";

export default function ResidentError({ retry }: { retry: () => void }) {
  const t = residentTexts(readLanguage(useSearchParams().get("lang")));
  return (
    <EmptyState title={t.errors.failed}>
      <Button className="mt-4" onClick={() => retry()}>
        {t.tryAgain}
      </Button>
    </EmptyState>
  );
}

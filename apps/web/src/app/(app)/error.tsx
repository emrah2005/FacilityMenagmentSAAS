"use client";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";
import { useTexts } from "@/lib/i18n/client";

export default function AppError({ retry }: { retry: () => void }) {
  const t = useTexts();
  return (
    <EmptyState title={t.loadFailedTitle}>
      <p>{t.loadFailed}</p>
      <Button className="mt-4" onClick={() => retry()}>
        {t.tryAgain}
      </Button>
    </EmptyState>
  );
}

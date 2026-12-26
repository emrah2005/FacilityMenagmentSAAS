"use client";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";

export default function AppError({ retry }: { retry: () => void }) {
  return (
    <EmptyState title="This page could not be loaded">
      <p>Your data is safe. Try again, and contact us if it keeps happening.</p>
      <Button className="mt-4" onClick={() => retry()}>
        Try again
      </Button>
    </EmptyState>
  );
}

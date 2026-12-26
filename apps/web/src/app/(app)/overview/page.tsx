import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState, Skeleton } from "@/components/ui/states";
import { requireWorkspace } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Overview" };

export default function OverviewPage() {
  return (
    <Suspense fallback={<Skeleton className="h-64" />}>
      <CompanyOverview />
    </Suspense>
  );
}

async function CompanyOverview() {
  const { organization } = await requireWorkspace();
  return (
    <>
      <PageHeader
        title="Overview"
        description={`What needs attention at ${organization.name}`}
      />
      <EmptyState title="Your company is ready">
        Figures appear here once properties and work orders are available.
      </EmptyState>
    </>
  );
}

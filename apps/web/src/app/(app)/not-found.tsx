import Link from "next/link";
import { EmptyState } from "@/components/ui/states";
import { getTexts } from "@/lib/i18n/server";

export default async function NotFound() {
  const t = await getTexts();
  return (
    <EmptyState title={t.notFoundTitle}>
      {t.notFound}{" "}
      <Link href="/overview" className="text-primary hover:underline">
        {t.goToOverview}
      </Link>
    </EmptyState>
  );
}

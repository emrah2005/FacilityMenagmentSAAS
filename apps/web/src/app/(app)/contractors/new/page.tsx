import { notFound } from "next/navigation";
import { ContractorForm } from "@/components/contractors/forms";
import { BackLink } from "@/components/ui/back-link";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { requireWorkspace } from "@/lib/auth/session";
import { getTexts, titleIn } from "@/lib/i18n/server";

export const generateMetadata = titleIn((t) => t.contractors.add);

export default async function NewContractorPage() {
  const t = await getTexts();
  const { can } = await requireWorkspace();
  if (!can("contractors.manage")) notFound();
  return (
    <div className="max-w-3xl">
      <BackLink href="/contractors">{t.contractors.title}</BackLink>
      <PageHeader
        title={t.contractors.add}
        description={t.contractors.addText}
      />
      <Card>
        <ContractorForm />
      </Card>
    </div>
  );
}

import { notFound } from "next/navigation";
import { ContractorForm } from "@/components/contractors/forms";
import { BackLink } from "@/components/ui/back-link";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { requireWorkspace } from "@/lib/auth/session";
import { findContractor } from "@/lib/contractors/queries";
import { getTexts, titleIn } from "@/lib/i18n/server";

export const generateMetadata = titleIn((t) => t.contractors.edit);

export default async function EditContractorPage({
  params,
}: PageProps<"/contractors/[id]/edit">) {
  const t = await getTexts();
  const { id } = await params;
  const { can } = await requireWorkspace();
  if (!can("contractors.manage")) notFound();
  const contractor = await findContractor(id);
  return (
    <div className="max-w-3xl">
      <BackLink href={`/contractors/${id}`}>{contractor.name}</BackLink>
      <PageHeader title={t.contractors.edit} description={contractor.name} />
      <Card>
        <ContractorForm
          target={{ id, version: contractor.updated_at }}
          values={{
            name: contractor.name,
            contactName: contractor.contact_name ?? "",
            phone: contractor.phone ?? "",
            email: contractor.email ?? "",
            address: contractor.address ?? "",
            specialties: contractor.specialties,
            startsOn: contractor.contract_starts_on ?? "",
            endsOn: contractor.contract_ends_on ?? "",
            notes: contractor.notes ?? "",
          }}
        />
      </Card>
    </div>
  );
}

import { notFound } from "next/navigation";
import { CreateBuildingForm } from "@/components/properties/forms";
import { BackLink } from "@/components/ui/back-link";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { requireWorkspace } from "@/lib/auth/session";
import { getTexts, titleIn } from "@/lib/i18n/server";
import { findProperty } from "@/lib/properties/queries";

export const generateMetadata = titleIn((t) => t.buildings.add);

export default async function NewBuildingPage({
  params,
}: PageProps<"/properties/[id]/buildings/new">) {
  const t = await getTexts();
  const { id } = await params;
  const { can } = await requireWorkspace();
  if (!can("properties.manage")) notFound();
  const property = await findProperty(id);
  return (
    <div className="max-w-3xl">
      <BackLink href={`/properties/${id}`}>{property.name}</BackLink>
      <PageHeader
        title={t.buildings.add}
        description={t.buildings.addIn(property.name)}
      />
      <Card>
        <CreateBuildingForm propertyId={id} />
      </Card>
    </div>
  );
}

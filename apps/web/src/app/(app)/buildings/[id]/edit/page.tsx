import { notFound } from "next/navigation";
import { EditBuildingForm } from "@/components/properties/forms";
import { BackLink } from "@/components/ui/back-link";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { requireWorkspace } from "@/lib/auth/session";
import { getTexts, titleIn } from "@/lib/i18n/server";
import { findBuilding } from "@/lib/properties/queries";

export const generateMetadata = titleIn((t) => t.buildings.edit);

export default async function EditBuildingPage({
  params,
}: PageProps<"/buildings/[id]/edit">) {
  const t = await getTexts();
  const { id } = await params;
  const { can } = await requireWorkspace();
  if (!can("properties.manage")) notFound();
  const building = await findBuilding(id);
  return (
    <div className="max-w-3xl">
      <BackLink href={`/buildings/${id}`}>{building.name}</BackLink>
      <PageHeader title={t.buildings.edit} description={building.name} />
      <Card>
        <EditBuildingForm
          id={id}
          version={building.updated_at}
          values={{
            name: building.name,
            address: building.address ?? "",
            constructionYear: building.construction_year?.toString() ?? "",
            description: building.description ?? "",
          }}
        />
      </Card>
    </div>
  );
}

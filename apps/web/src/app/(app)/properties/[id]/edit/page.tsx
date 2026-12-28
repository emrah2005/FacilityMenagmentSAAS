import { notFound } from "next/navigation";
import { EditPropertyForm } from "@/components/properties/forms";
import { BackLink } from "@/components/ui/back-link";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { requireWorkspace } from "@/lib/auth/session";
import { getTexts, titleIn } from "@/lib/i18n/server";
import { findProperty } from "@/lib/properties/queries";

export const generateMetadata = titleIn((t) => t.properties.edit);

export default async function EditPropertyPage({
  params,
}: PageProps<"/properties/[id]/edit">) {
  const t = await getTexts();
  const { id } = await params;
  const { can } = await requireWorkspace();
  if (!can("properties.manage")) notFound();
  const property = await findProperty(id);
  return (
    <div className="max-w-3xl">
      <BackLink href={`/properties/${id}`}>{property.name}</BackLink>
      <PageHeader title={t.properties.edit} description={property.name} />
      <Card>
        <EditPropertyForm
          id={id}
          version={property.updated_at}
          values={{
            name: property.name,
            type: property.type,
            address: property.address,
            city: property.city,
            postalCode: property.postal_code ?? "",
            country: property.country,
            description: property.description ?? "",
          }}
        />
      </Card>
    </div>
  );
}

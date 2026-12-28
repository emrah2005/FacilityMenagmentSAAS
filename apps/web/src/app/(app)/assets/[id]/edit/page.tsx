import { notFound } from "next/navigation";
import { AssetForm } from "@/components/assets/forms";
import { BackLink } from "@/components/ui/back-link";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { placeOptions } from "@/components/work-orders/format";
import { findAsset } from "@/lib/assets/queries";
import { requireWorkspace } from "@/lib/auth/session";
import { listContractorChoices } from "@/lib/contractors/queries";
import { getTexts, titleIn } from "@/lib/i18n/server";
import { listPlaces } from "@/lib/properties/queries";

export const generateMetadata = titleIn((t) => t.assets.edit);

export default async function EditAssetPage({
  params,
}: PageProps<"/assets/[id]/edit">) {
  const t = await getTexts();
  const { id } = await params;
  const { can } = await requireWorkspace();
  if (!can("assets.manage")) notFound();
  const asset = await findAsset(id);
  const [places, contractors] = await Promise.all([
    listPlaces(asset.property_id),
    listContractorChoices(asset.contractor_id),
  ]);
  return (
    <div className="max-w-3xl">
      <BackLink href={`/assets/${id}`}>{asset.name}</BackLink>
      <PageHeader
        title={t.assets.edit}
        description={[asset.name, asset.property_name]
          .filter(Boolean)
          .join(" · ")}
      />
      <Card>
        <AssetForm
          target={{ id, version: asset.updated_at }}
          places={placeOptions(t, places)}
          contractors={contractors}
          values={{
            name: asset.name,
            category: asset.category,
            location: [asset.building_id, asset.space_id]
              .filter(Boolean)
              .join(":"),
            contractor: asset.contractor_id ?? "",
            manufacturer: asset.manufacturer ?? "",
            model: asset.model ?? "",
            serialNumber: asset.serial_number ?? "",
            installedOn: asset.installed_on ?? "",
            warrantyUntil: asset.warranty_until ?? "",
            lastMaintainedOn: asset.last_maintained_on ?? "",
            notes: asset.notes ?? "",
          }}
        />
      </Card>
    </div>
  );
}

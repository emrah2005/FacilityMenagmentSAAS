import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ChooseProperty,
  chosenProperty,
} from "@/components/properties/choose-property";
import { BackLink } from "@/components/ui/back-link";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { placeOptions } from "@/components/work-orders/format";
import { CreateWorkOrderForm } from "@/components/work-orders/forms";
import { listAssetChoices } from "@/lib/assets/queries";
import { workCategories } from "@/lib/assets/schemas";
import { requireWorkspace } from "@/lib/auth/session";
import { getTexts, titleIn } from "@/lib/i18n/server";
import { listPlaces, listPropertyNames } from "@/lib/properties/queries";

export const generateMetadata = titleIn((t) => t.workOrders.add);

export default async function NewWorkOrderPage({
  searchParams,
}: PageProps<"/work-orders/new">) {
  const t = await getTexts();
  const [{ property: wanted, asset: wantedAsset }, { can }, properties] =
    await Promise.all([searchParams, requireWorkspace(), listPropertyNames()]);
  if (!can("work_orders.create")) notFound();
  const property = chosenProperty(properties, wanted);
  const [places, assets] = property
    ? await Promise.all([
        listPlaces(property.id),
        listAssetChoices(property.id),
      ])
    : [[], []];
  const asset = assets.find(({ id }) => id === wantedAsset);

  return (
    <div className="max-w-3xl">
      <BackLink href="/work-orders">{t.workOrders.title}</BackLink>
      <PageHeader
        title={t.workOrders.add}
        description={property ? property.name : t.workOrders.chooseProperty}
      >
        {property && properties.length > 1 && (
          <Link
            href="/work-orders/new"
            className="text-primary hover:underline"
          >
            {t.workOrders.otherProperty}
          </Link>
        )}
      </PageHeader>
      {property ? (
        <Card>
          <CreateWorkOrderForm
            key={`${property.id} ${asset?.id}`}
            propertyId={property.id}
            places={placeOptions(t, places)}
            assets={assets.map(({ id, name }) => [id, name])}
            values={
              asset && {
                asset: asset.id,
                category: workCategories[asset.category],
                location: [asset.building_id, asset.space_id]
                  .filter(Boolean)
                  .join(":"),
              }
            }
          />
        </Card>
      ) : (
        <ChooseProperty
          properties={properties}
          action="/work-orders/new"
          reason={t.workOrders.needsProperty}
        />
      )}
    </div>
  );
}

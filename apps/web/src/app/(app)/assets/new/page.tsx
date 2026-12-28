import Link from "next/link";
import { notFound } from "next/navigation";
import { AssetForm } from "@/components/assets/forms";
import {
  ChooseProperty,
  chosenProperty,
} from "@/components/properties/choose-property";
import { BackLink } from "@/components/ui/back-link";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { placeOptions } from "@/components/work-orders/format";
import { requireWorkspace } from "@/lib/auth/session";
import { listContractorChoices } from "@/lib/contractors/queries";
import { getTexts, titleIn } from "@/lib/i18n/server";
import { listPlaces, listPropertyNames } from "@/lib/properties/queries";

export const generateMetadata = titleIn((t) => t.assets.add);

export default async function NewAssetPage({
  searchParams,
}: PageProps<"/assets/new">) {
  const t = await getTexts();
  const { property: wanted } = await searchParams;
  const { can } = await requireWorkspace();
  if (!can("assets.manage")) notFound();
  const properties = await listPropertyNames();
  const property = chosenProperty(properties, wanted);
  const [places, contractors] = property
    ? await Promise.all([listPlaces(property.id), listContractorChoices()])
    : [[], []];

  return (
    <div className="max-w-3xl">
      <BackLink href="/assets">{t.assets.title}</BackLink>
      <PageHeader
        title={t.assets.add}
        description={property ? property.name : t.workOrders.chooseProperty}
      >
        {property && properties.length > 1 && (
          <Link href="/assets/new" className="text-primary hover:underline">
            {t.workOrders.otherProperty}
          </Link>
        )}
      </PageHeader>
      {property ? (
        <Card>
          <AssetForm
            key={property.id}
            target={{ property: property.id }}
            places={placeOptions(t, places)}
            contractors={contractors}
          />
        </Card>
      ) : (
        <ChooseProperty
          properties={properties}
          action="/assets/new"
          reason={t.assets.needsProperty}
        />
      )}
    </div>
  );
}

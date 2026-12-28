import Link from "next/link";
import { notFound } from "next/navigation";
import { PlanForm } from "@/components/maintenance/forms";
import {
  ChooseProperty,
  chosenProperty,
} from "@/components/properties/choose-property";
import { BackLink } from "@/components/ui/back-link";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { workCategories } from "@/lib/assets/schemas";
import { requireWorkspace } from "@/lib/auth/session";
import { getTexts, titleIn } from "@/lib/i18n/server";
import { planOptions } from "@/lib/maintenance/options";
import { assetTarget } from "@/lib/maintenance/schemas";
import { listPropertyNames } from "@/lib/properties/queries";

export const generateMetadata = titleIn((t) => t.maintenance.add);

export default async function NewPlanPage({
  searchParams,
}: PageProps<"/maintenance/new">) {
  const t = await getTexts();
  const { property: wanted, asset: wantedAsset } = await searchParams;
  const { can } = await requireWorkspace();
  if (!can("maintenance.manage")) notFound();
  const properties = await listPropertyNames();
  const property = chosenProperty(properties, wanted);
  const { assets, ...options } = property
    ? await planOptions(t, property.id)
    : { assets: [], targets: [], departments: [], people: [], contractors: [] };
  const asset = assets.find(({ id }) => id === wantedAsset);

  return (
    <div className="max-w-3xl">
      <BackLink href="/maintenance">{t.maintenance.title}</BackLink>
      <PageHeader
        title={t.maintenance.add}
        description={property ? property.name : t.workOrders.chooseProperty}
      >
        {property && properties.length > 1 && (
          <Link
            href="/maintenance/new"
            className="text-primary hover:underline"
          >
            {t.workOrders.otherProperty}
          </Link>
        )}
      </PageHeader>
      {property ? (
        <Card>
          <PlanForm
            key={`${property.id} ${asset?.id}`}
            target={{ property: property.id }}
            {...options}
            values={
              asset && {
                target: assetTarget(asset.id),
                category: workCategories[asset.category],
              }
            }
          />
        </Card>
      ) : (
        <ChooseProperty
          properties={properties}
          action="/maintenance/new"
          reason={t.maintenance.needsProperty}
        />
      )}
    </div>
  );
}

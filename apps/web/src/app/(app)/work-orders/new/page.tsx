import Link from "next/link";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/ui/back-link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SelectField } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/states";
import { placeOptions } from "@/components/work-orders/format";
import { CreateWorkOrderForm } from "@/components/work-orders/forms";
import { requireWorkspace } from "@/lib/auth/session";
import { getTexts, titleIn } from "@/lib/i18n/server";
import { listPlaces, listPropertyNames } from "@/lib/properties/queries";

export const generateMetadata = titleIn((t) => t.workOrders.add);

export default async function NewWorkOrderPage({
  searchParams,
}: PageProps<"/work-orders/new">) {
  const t = await getTexts();
  const [{ property: wanted }, { can }, properties] = await Promise.all([
    searchParams,
    requireWorkspace(),
    listPropertyNames(),
  ]);
  if (!can("work_orders.create")) notFound();
  const property =
    properties.length === 1
      ? properties[0]
      : properties.find(({ id }) => id === wanted);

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
            key={property.id}
            propertyId={property.id}
            places={placeOptions(t, await listPlaces(property.id))}
          />
        </Card>
      ) : properties.length === 0 ? (
        <EmptyState title={t.properties.none.active}>
          {t.workOrders.needsProperty}{" "}
          {can("properties.manage") && (
            <Link
              href="/properties/new"
              className="text-primary hover:underline"
            >
              {t.workOrders.addPropertyFirst}
            </Link>
          )}
        </EmptyState>
      ) : (
        <Card>
          <form action="/work-orders/new" className="grid gap-4">
            <SelectField
              label={t.properties.one}
              name="property"
              options={properties.map(({ id, name }): [string, string] => [
                id,
                name,
              ])}
            />
            <div>
              <Button type="submit">{t.workOrders.continue}</Button>
            </div>
          </form>
        </Card>
      )}
    </div>
  );
}

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SelectField } from "@/components/ui/form";
import { EmptyState } from "@/components/ui/states";
import { requireWorkspace } from "@/lib/auth/session";
import { getTexts } from "@/lib/i18n/server";

type Property = { id: string; name: string };

export const chosenProperty = (
  properties: Property[],
  wanted: string | string[] | undefined,
) =>
  properties.length === 1
    ? properties[0]
    : properties.find(({ id }) => id === wanted);

// The first step of adding something that belongs to a property.
export async function ChooseProperty({
  properties,
  action,
  reason,
}: {
  properties: Property[];
  action: string;
  reason: string;
}) {
  const t = await getTexts();
  const { can } = await requireWorkspace();
  if (properties.length === 0) {
    return (
      <EmptyState title={t.properties.none.active}>
        {reason}{" "}
        {can("properties.manage") && (
          <Link href="/properties/new" className="text-primary hover:underline">
            {t.workOrders.addPropertyFirst}
          </Link>
        )}
      </EmptyState>
    );
  }
  return (
    <Card>
      <form action={action} className="grid gap-4">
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
  );
}

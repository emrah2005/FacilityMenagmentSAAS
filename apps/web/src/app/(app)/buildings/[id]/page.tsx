import Link from "next/link";
import { AddFloorForm, AddUnitsForm } from "@/components/properties/forms";
import { BackLink } from "@/components/ui/back-link";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { PageHeader } from "@/components/ui/page-header";
import { SavedNotice } from "@/components/ui/saved-notice";
import { EmptyState } from "@/components/ui/states";
import { requireWorkspace } from "@/lib/auth/session";
import { getTexts, titleIn } from "@/lib/i18n/server";
import { deleteBuilding, deleteSpace } from "@/lib/properties/actions";
import {
  findBuilding,
  findProperty,
  listSpaces,
  type Space,
} from "@/lib/properties/queries";

export const generateMetadata = titleIn((t) => t.buildings.one);

export default async function BuildingPage({
  params,
  searchParams,
}: PageProps<"/buildings/[id]">) {
  const t = await getTexts();
  const [{ id }, { saved }] = await Promise.all([params, searchParams]);
  const [{ can }, building] = await Promise.all([
    requireWorkspace(),
    findBuilding(id),
  ]);
  const [property, { floors, units }] = await Promise.all([
    findProperty(building.property_id),
    listSpaces(id),
  ]);
  const canManage = can("properties.manage");
  const withoutFloor = units.filter((unit) => !unit.parent_id);

  return (
    <>
      <BackLink href={`/properties/${property.id}`}>{property.name}</BackLink>
      <SavedNotice saved={saved} />
      <PageHeader
        title={building.name}
        description={[
          building.address ?? property.address,
          building.construction_year &&
            t.buildings.builtIn(building.construction_year),
          t.units.count(units.length),
        ]
          .filter(Boolean)
          .join(" · ")}
      >
        {canManage && (
          <div className="flex flex-wrap gap-3">
            <Link
              href={`/buildings/${id}/edit`}
              className={buttonVariants({ variant: "outline" })}
            >
              {t.edit}
            </Link>
            <ConfirmButton
              label={t.delete}
              title={t.deleteTitle(building.name)}
              description={t.buildings.deleteText}
              action={deleteBuilding.bind(null, id)}
            />
          </div>
        )}
      </PageHeader>
      {building.description && (
        <p className="mb-6 max-w-3xl whitespace-pre-line">
          {building.description}
        </p>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {floors.length + units.length === 0 && (
            <EmptyState title={t.units.noneYetTitle}>
              {canManage ? t.units.noneYetManage : t.units.noneYet}
            </EmptyState>
          )}
          {floors.map((floor) => {
            const name = t.floors.name(floor.level ?? 0);
            const inside = units.filter((unit) => unit.parent_id === floor.id);
            return (
              <Card key={floor.id}>
                <CardHeader title={name}>
                  {canManage && inside.length === 0 && (
                    <ConfirmButton
                      label={t.floors.delete}
                      title={t.deleteTitle(name)}
                      description={t.floors.deleteText}
                      action={deleteSpace.bind(null, floor.id)}
                    />
                  )}
                </CardHeader>
                <Units units={inside} />
              </Card>
            );
          })}
          {withoutFloor.length > 0 && (
            <Card>
              <CardHeader title={t.floors.notSet} />
              <Units units={withoutFloor} />
            </Card>
          )}
        </div>
        {canManage && (
          <div className="space-y-4">
            <Card>
              <CardHeader title={t.units.add} />
              <AddUnitsForm
                buildingId={id}
                floors={floors.map((floor) => [
                  floor.id,
                  t.floors.name(floor.level ?? 0),
                ])}
              />
            </Card>
            <Card>
              <CardHeader title={t.floors.addTitle} />
              <AddFloorForm buildingId={id} />
            </Card>
          </div>
        )}
      </div>
    </>
  );
}

async function Units({ units }: { units: Space[] }) {
  const t = await getTexts();
  if (units.length === 0) return <p className="text-muted">{t.units.none}</p>;
  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
      {units.map((unit) => (
        <li key={unit.id}>
          <Link
            href={`/units/${unit.id}`}
            className="block rounded-control border border-line px-3 py-2 hover:border-primary"
          >
            <span className="block truncate font-medium">{unit.label}</span>
            <span className="block truncate text-xs text-muted">
              {unit.unit_type && t.units.types[unit.unit_type]}
              {unit.floor_area &&
                ` · ${unit.floor_area.toLocaleString(t.locale)} m²`}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

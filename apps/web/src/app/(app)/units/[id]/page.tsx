import { notFound } from "next/navigation";
import { EditUnitForm } from "@/components/properties/forms";
import { BackLink } from "@/components/ui/back-link";
import { Card } from "@/components/ui/card";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { PageHeader } from "@/components/ui/page-header";
import { requireWorkspace } from "@/lib/auth/session";
import { getTexts, titleIn } from "@/lib/i18n/server";
import { deleteSpace } from "@/lib/properties/actions";
import { findBuilding, findSpace, listSpaces } from "@/lib/properties/queries";

export const generateMetadata = titleIn((t) => t.units.one);

export default async function UnitPage({ params }: PageProps<"/units/[id]">) {
  const t = await getTexts();
  const { id } = await params;
  const [{ can }, unit] = await Promise.all([
    requireWorkspace(),
    findSpace(id),
  ]);
  if (unit.kind !== "unit" || !unit.unit_type) notFound();
  const [building, { floors }] = await Promise.all([
    findBuilding(unit.building_id),
    listSpaces(unit.building_id),
  ]);
  const floor = floors.find(({ id }) => id === unit.parent_id);
  const area = unit.floor_area?.toString().replace(".", ",") ?? "";

  return (
    <div className="max-w-3xl">
      <BackLink href={`/buildings/${building.id}`}>{building.name}</BackLink>
      <PageHeader
        title={t.units.name(unit.label ?? "")}
        description={[
          t.units.types[unit.unit_type],
          floor ? t.floors.name(floor.level ?? 0) : t.floors.notSet,
        ].join(" · ")}
      >
        {can("properties.manage") && (
          <ConfirmButton
            label={t.delete}
            title={t.units.deleteTitle(unit.label ?? "")}
            description={t.cannotUndo}
            action={deleteSpace.bind(null, id)}
          />
        )}
      </PageHeader>
      <Card>
        {can("properties.manage") ? (
          <EditUnitForm
            id={id}
            version={unit.updated_at}
            floors={floors.map((floor) => [
              floor.id,
              t.floors.name(floor.level ?? 0),
            ])}
            values={{
              label: unit.label ?? "",
              floorId: unit.parent_id ?? "",
              unitType: unit.unit_type,
              floorArea: area,
              notes: unit.notes ?? "",
            }}
          />
        ) : (
          <dl className="space-y-3">
            <div>
              <dt className="text-muted">{t.units.area}</dt>
              <dd>{area ? `${area} m²` : t.notSet}</dd>
            </div>
            <div>
              <dt className="text-muted">{t.units.notes}</dt>
              <dd className="whitespace-pre-line">
                {unit.notes ?? t.units.noNotes}
              </dd>
            </div>
          </dl>
        )}
      </Card>
    </div>
  );
}

import Link from "next/link";
import { BackLink } from "@/components/ui/back-link";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { PageHeader } from "@/components/ui/page-header";
import { SavedNotice } from "@/components/ui/saved-notice";
import { requireWorkspace } from "@/lib/auth/session";
import { getTexts, titleIn } from "@/lib/i18n/server";
import { deleteProperty, setPropertyStatus } from "@/lib/properties/actions";
import { findProperty, listBuildings } from "@/lib/properties/queries";

export const generateMetadata = titleIn((t) => t.properties.one);

export default async function PropertyPage({
  params,
  searchParams,
}: PageProps<"/properties/[id]">) {
  const t = await getTexts();
  const [{ id }, { saved }] = await Promise.all([params, searchParams]);
  const [{ can }, property] = await Promise.all([
    requireWorkspace(),
    findProperty(id),
  ]);
  const buildings = await listBuildings(id);
  const canManage = can("properties.manage");
  const archived = property.status === "archived";
  const { countries } = t.properties;
  const country =
    countries[property.country as keyof typeof countries] ?? property.country;

  return (
    <>
      <BackLink href="/properties">{t.properties.title}</BackLink>
      <SavedNotice saved={saved} />
      <PageHeader
        title={property.name}
        description={[
          property.address,
          [property.postal_code, property.city].filter(Boolean).join(" "),
          country,
        ].join(", ")}
      >
        <div className="flex flex-wrap gap-3">
          {can("work_orders.create") && !archived && (
            <Link
              href={`/work-orders/new?property=${id}`}
              className={buttonVariants({ variant: "outline" })}
            >
              {t.workOrders.add}
            </Link>
          )}
          {can("assets.read") && (
            <Link
              href={`/assets?property=${id}`}
              className={buttonVariants({ variant: "outline" })}
            >
              {t.assets.title}
            </Link>
          )}
          {can("qr_codes.manage") && (
            <Link
              href={`/properties/${id}/qr-codes`}
              className={buttonVariants({ variant: "outline" })}
            >
              {t.qrCodes.title}
            </Link>
          )}
          {canManage && (
            <>
              <Link
                href={`/properties/${id}/edit`}
                className={buttonVariants({ variant: "outline" })}
              >
                {t.edit}
              </Link>
              {archived ? (
                <ConfirmButton
                  label={t.properties.restore}
                  title={t.properties.restoreTitle(property.name)}
                  description={t.properties.restoreText}
                  danger={false}
                  action={setPropertyStatus.bind(null, id, "active")}
                />
              ) : (
                <ConfirmButton
                  label={t.properties.archive}
                  title={t.properties.archiveTitle(property.name)}
                  description={t.properties.archiveText}
                  danger={false}
                  action={setPropertyStatus.bind(null, id, "archived")}
                />
              )}
              <ConfirmButton
                label={t.delete}
                title={t.deleteTitle(property.name)}
                description={t.properties.deleteText}
                action={deleteProperty.bind(null, id)}
              />
            </>
          )}
        </div>
      </PageHeader>

      <div className="mb-6 flex flex-wrap gap-2">
        <Badge tone="info">{t.properties.types[property.type]}</Badge>
        <Badge tone={archived ? "neutral" : "success"}>
          {t.properties.statuses[property.status]}
        </Badge>
      </div>
      {property.description && (
        <p className="mb-6 max-w-3xl whitespace-pre-line">
          {property.description}
        </p>
      )}

      <Card>
        <CardHeader title={t.buildings.title}>
          {canManage && (
            <Link
              href={`/properties/${id}/buildings/new`}
              className={buttonVariants({ variant: "outline" })}
            >
              {t.buildings.add}
            </Link>
          )}
        </CardHeader>
        {buildings.length === 0 ? (
          <p className="text-muted">{t.buildings.none}</p>
        ) : (
          <ul className="divide-y divide-line">
            {buildings.map((building) => (
              <li key={building.id}>
                <Link
                  href={`/buildings/${building.id}`}
                  className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 py-3 hover:text-primary"
                >
                  <span className="font-medium">{building.name}</span>
                  <span className="text-muted tabular-nums">
                    {t.floors.count(building.floors)} ·{" "}
                    {t.units.count(building.units)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}

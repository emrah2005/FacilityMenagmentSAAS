import Link from "next/link";
import { notFound } from "next/navigation";
import { Documents } from "@/components/documents/documents";
import { PlanList } from "@/components/maintenance/plan-list";
import { BackLink } from "@/components/ui/back-link";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Fact } from "@/components/ui/fact";
import { PageHeader } from "@/components/ui/page-header";
import { SavedNotice } from "@/components/ui/saved-notice";
import { formatDate, placeName } from "@/components/work-orders/format";
import { WorkOrderList } from "@/components/work-orders/work-order-list";
import { setAssetActive } from "@/lib/assets/actions";
import { findAsset } from "@/lib/assets/queries";
import { requireWorkspace } from "@/lib/auth/session";
import { listDocuments } from "@/lib/documents/queries";
import { getTexts, titleIn } from "@/lib/i18n/server";
import { listPlansOf } from "@/lib/maintenance/queries";
import { listWorkOf } from "@/lib/work-orders/queries";

export const generateMetadata = titleIn((t) => t.assets.one);

export default async function AssetPage({
  params,
  searchParams,
}: PageProps<"/assets/[id]">) {
  const t = await getTexts();
  const a = t.assets;
  const [{ id }, { saved }] = await Promise.all([params, searchParams]);
  const { can } = await requireWorkspace();
  if (!can("assets.read")) notFound();
  const asset = await findAsset(id);
  const canManage = can("assets.manage");
  const [plans, documents, work] = await Promise.all([
    can("maintenance.read") ? listPlansOf(id) : [],
    listDocuments({ type: "asset", id }),
    listWorkOf("asset_id", id),
  ]);
  const query = `?property=${asset.property_id}&asset=${id}`;
  const day = (value: string | null) =>
    value ? formatDate(t, value) : t.notSet;

  return (
    <>
      <BackLink href="/assets">{a.title}</BackLink>
      <SavedNotice saved={saved} />
      <PageHeader
        title={asset.name}
        description={[
          a.categories[asset.category],
          asset.property_name,
          placeName(t, asset),
        ]
          .filter(Boolean)
          .join(" · ")}
      >
        <div className="flex flex-wrap gap-3">
          {asset.is_active && can("work_orders.create") && (
            <Link
              href={`/work-orders/new${query}`}
              className={buttonVariants()}
            >
              {a.report}
            </Link>
          )}
          {canManage && (
            <>
              <Link
                href={`/assets/${id}/edit`}
                className={buttonVariants({ variant: "outline" })}
              >
                {t.edit}
              </Link>
              {asset.is_active ? (
                <ConfirmButton
                  label={a.switchOff}
                  title={a.switchOffTitle(asset.name)}
                  description={a.switchOffText}
                  action={setAssetActive.bind(null, id, false)}
                />
              ) : (
                <ConfirmButton
                  label={a.switchOn}
                  title={a.switchOnTitle(asset.name)}
                  description={a.switchOnText}
                  danger={false}
                  action={setAssetActive.bind(null, id, true)}
                />
              )}
            </>
          )}
        </div>
      </PageHeader>

      <div className="mb-6 flex flex-wrap gap-2 empty:hidden">
        {!asset.is_active && <Badge tone="neutral">{a.off}</Badge>}
        {asset.is_overdue && <Badge tone="danger">{a.overdue}</Badge>}
        {asset.warranty_state !== "none" && (
          <Badge
            tone={asset.warranty_state === "active" ? "success" : "neutral"}
          >
            {asset.warranty_state === "active"
              ? a.warrantyActive
              : a.warrantyExpired}
          </Badge>
        )}
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title={a.details} />
          <dl className="grid gap-4 sm:grid-cols-2">
            <Fact label={a.lastMaintained}>{day(asset.last_done_on)}</Fact>
            <Fact label={a.nextMaintenance}>{day(asset.next_due_on)}</Fact>
            <Fact label={t.properties.one}>
              {asset.property_name && can("properties.read") ? (
                <Link
                  href={`/properties/${asset.property_id}`}
                  className="text-primary hover:underline"
                >
                  {asset.property_name}
                </Link>
              ) : (
                t.workOrders.hiddenProperty
              )}
            </Fact>
            <Fact label={t.workOrders.place}>
              {placeName(t, asset) ||
                (asset.building_id
                  ? t.places.wholeBuilding
                  : t.places.wholeProperty)}
            </Fact>
            <Fact label={a.manufacturer}>{asset.manufacturer ?? t.notSet}</Fact>
            <Fact label={a.model}>{asset.model ?? t.notSet}</Fact>
            <Fact label={a.serialNumber}>
              {asset.serial_number ?? t.notSet}
            </Fact>
            <Fact label={a.contractor}>
              {asset.contractor_name && can("contractors.read") ? (
                <Link
                  href={`/contractors/${asset.contractor_id}`}
                  className="text-primary hover:underline"
                >
                  {asset.contractor_name}
                </Link>
              ) : (
                (asset.contractor_name ?? t.notSet)
              )}
            </Fact>
            <Fact label={a.installedOn}>{day(asset.installed_on)}</Fact>
            <Fact label={a.warrantyUntil}>{day(asset.warranty_until)}</Fact>
            {asset.notes && (
              <div className="col-span-full">
                <Fact label={a.notes}>
                  <span className="whitespace-pre-line">{asset.notes}</span>
                </Fact>
              </div>
            )}
          </dl>
        </Card>
        <div className="grid gap-4">
          {can("maintenance.read") && (
            <Card>
              <CardHeader title={t.maintenance.forAsset}>
                {asset.is_active && can("maintenance.manage") && (
                  <Link
                    href={`/maintenance/new${query}`}
                    className={buttonVariants({ variant: "outline" })}
                  >
                    {t.maintenance.add}
                  </Link>
                )}
              </CardHeader>
              {plans.length === 0 ? (
                <p className="text-muted">{t.maintenance.noPlans}</p>
              ) : (
                <PlanList plans={plans} />
              )}
            </Card>
          )}
          <Card>
            <CardHeader title={t.documents.withPhotos} />
            <Documents
              owner={{ type: "asset", id }}
              documents={documents}
              canManage={canManage}
            />
          </Card>
        </div>
        <Card className="lg:col-span-full">
          <CardHeader
            title={a.history}
            description={
              work.total > work.rows.length
                ? a.latest(work.rows.length, work.total)
                : undefined
            }
          />
          {work.rows.length === 0 ? (
            <p className="text-muted">{a.noHistory}</p>
          ) : (
            <WorkOrderList rows={work.rows} />
          )}
        </Card>
      </div>
    </>
  );
}

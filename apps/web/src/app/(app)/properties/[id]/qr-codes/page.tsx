import { notFound } from "next/navigation";
import { renderSVG } from "uqr";
import { CreateQrCodeForm, PrintButton } from "@/components/qr-codes/controls";
import { BackLink } from "@/components/ui/back-link";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Notice } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page-header";
import { SavedNotice } from "@/components/ui/saved-notice";
import { EmptyState } from "@/components/ui/states";
import { formatDateTime, placeOptions } from "@/components/work-orders/format";
import { requireWorkspace } from "@/lib/auth/session";
import { getTexts, titleIn } from "@/lib/i18n/server";
import { residentTexts } from "@/lib/i18n/resident";
import { findProperty, listPlaces } from "@/lib/properties/queries";
import {
  renewQrCode,
  setQrCodeActive,
  setReporting,
} from "@/lib/qr-codes/actions";
import {
  isReportingEnabled,
  listQrCodes,
  siteOrigin,
  type QrCode,
} from "@/lib/qr-codes/queries";
import { isLocalAddress } from "@/lib/qr-codes/schemas";
import { cn } from "@/lib/utils";
import { spaceName } from "@/lib/work-orders/schemas";

export const generateMetadata = titleIn((t) => t.qrCodes.title);

export default async function QrCodesPage({
  params,
  searchParams,
}: PageProps<"/properties/[id]/qr-codes">) {
  const t = await getTexts();
  const [{ id }, { saved }, { can, organization }] = await Promise.all([
    params,
    searchParams,
    requireWorkspace(),
  ]);
  if (!can("qr_codes.manage")) notFound();
  const [property, places, codes, enabled, origin] = await Promise.all([
    findProperty(id),
    listPlaces(id),
    listQrCodes(id),
    isReportingEnabled(),
    siteOrigin(),
  ]);
  const q = t.qrCodes;
  const working = enabled && property.status === "active";

  return (
    <>
      <div className="print:hidden">
        <BackLink href={`/properties/${id}`}>{property.name}</BackLink>
        <SavedNotice saved={saved} />
        <PageHeader title={q.title} description={q.description}>
          <div className="flex flex-wrap gap-3">
            {codes.some((code) => code.is_active) && <PrintButton />}
            {can("company.manage") &&
              (enabled ? (
                <ConfirmButton
                  label={q.stop}
                  title={q.stopTitle}
                  description={q.stopText}
                  action={setReporting.bind(null, id, false)}
                />
              ) : (
                <ConfirmButton
                  label={q.allow}
                  title={q.allowTitle}
                  description={q.allowText}
                  danger={false}
                  variant="primary"
                  action={setReporting.bind(null, id, true)}
                />
              ))}
          </div>
        </PageHeader>
        <div className="mb-4 grid gap-3">
          {!enabled && <Notice tone="warning">{q.stopped}</Notice>}
          {property.status === "archived" && (
            <Notice tone="warning">{q.archived}</Notice>
          )}
          {isLocalAddress(origin) && (
            <Notice tone="warning">{q.testOnly(origin)}</Notice>
          )}
        </div>
        <div className="mb-4">
          <Card>
            <CreateQrCodeForm
              propertyId={id}
              places={placeOptions(t, places)}
            />
          </Card>
        </div>
      </div>

      {codes.length === 0 ? (
        <EmptyState title={q.noneTitle}>{q.none}</EmptyState>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 print:grid-cols-2">
          {codes.map((code) => (
            <li
              key={code.id}
              className={cn(
                "break-inside-avoid",
                !code.is_active && "print:hidden",
              )}
            >
              <QrCodeCard
                code={code}
                propertyId={id}
                propertyName={property.name}
                company={organization.name}
                address={`${origin}/report/${code.token}`}
                working={working}
              />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

async function QrCodeCard({
  code,
  propertyId,
  propertyName,
  company,
  address,
  working,
}: {
  code: QrCode;
  propertyId: string;
  propertyName: string;
  company: string;
  address: string;
  working: boolean;
}) {
  const t = await getTexts();
  const q = t.qrCodes;
  const place =
    [
      code.building_name !== propertyName && code.building_name,
      code.space_kind &&
        spaceName(t, {
          kind: code.space_kind,
          label: code.space_label,
          level: code.space_level,
        }),
    ]
      .filter(Boolean)
      .join(" · ") || propertyName;
  const image = `data:image/svg+xml;utf8,${encodeURIComponent(
    renderSVG(address, { ecc: "M", border: 4 }),
  )}`;

  return (
    <Card>
      <CardHeader title={place} description={`${company} · ${propertyName}`} />
      {/* eslint-disable-next-line @next/next/no-img-element -- made here, nothing to optimise */}
      <img
        src={image}
        alt={q.alt(place)}
        className={cn(
          "mx-auto aspect-square w-full max-w-56",
          !code.is_active && "opacity-20",
        )}
      />
      <p className="mt-3 text-center font-semibold">
        {residentTexts("mk").reportTitle}
        <span className="block font-normal text-muted">
          {residentTexts("en").reportTitle}
        </span>
      </p>
      <div className="mt-4 print:hidden">
        <div className="flex flex-wrap items-center gap-3">
          <Badge tone={code.is_active && working ? "success" : "neutral"}>
            {!code.is_active ? q.off : working ? q.active : q.notWorking}
          </Badge>
          <span className="text-muted">
            {q.reports(code.reports)}
            {code.last_report_at &&
              `, ${q.last(formatDateTime(t, code.last_report_at))}`}
          </span>
        </div>
        <div className="mt-4 flex flex-wrap gap-3">
          {code.is_active && (
            <>
              <a
                href={address}
                target="_blank"
                rel="noreferrer"
                className={buttonVariants({ variant: "outline" })}
              >
                {q.open}
              </a>
              <a
                href={image}
                download="qr-code.svg"
                className={buttonVariants({ variant: "outline" })}
              >
                {q.download}
              </a>
            </>
          )}
          <ConfirmButton
            label={code.is_active ? q.switchOff : q.switchOn}
            title={code.is_active ? q.switchOffTitle : q.switchOnTitle}
            description={code.is_active ? q.switchOffText : q.switchOnText}
            danger={code.is_active}
            action={setQrCodeActive.bind(
              null,
              propertyId,
              code.id,
              !code.is_active,
            )}
          />
          <ConfirmButton
            label={q.replace}
            title={q.replaceTitle}
            description={q.replaceText}
            action={renewQrCode.bind(null, propertyId, code.id)}
          />
        </div>
      </div>
    </Card>
  );
}

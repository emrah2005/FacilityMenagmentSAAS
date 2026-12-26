import type { Metadata } from "next";
import { Card } from "@/components/ui/card";
import { Notice } from "@/components/ui/form";
import { RequestForm } from "@/components/requests/forms";
import { ResidentPage } from "@/components/requests/resident-page";
import {
  readLanguage,
  residentTexts,
  type ResidentTexts,
} from "@/lib/i18n/resident";
import { findReportPlace, type ReportPlace } from "@/lib/requests/queries";

export const metadata: Metadata = {
  title: { absolute: "Пријави проблем | Report a problem" },
};

export default async function ReportPage({
  params,
  searchParams,
}: PageProps<"/report/[token]">) {
  const [{ token }, { lang }] = await Promise.all([params, searchParams]);
  const language = readLanguage(lang);
  const t = residentTexts(language);
  const place = await findReportPlace(token);
  const path = `/report/${token}`;

  if (!place) {
    return (
      <ResidentPage language={language} path={path} title={t.notActiveTitle}>
        <p>{t.notActive}</p>
      </ResidentPage>
    );
  }
  return (
    <ResidentPage
      language={language}
      path={path}
      company={place.company}
      title={t.reportTitle}
    >
      <p className="text-muted">{t.reportHint}</p>
      <p className="mt-4 mb-4">
        <span className="text-muted">{t.place}: </span>
        <span className="font-medium">{describePlace(place, t)}</span>
      </p>
      <div className="mb-4">
        <Notice tone="warning">{t.emergency}</Notice>
      </div>
      <Card>
        <RequestForm key={language} token={token} language={language} />
      </Card>
    </ResidentPage>
  );
}

function describePlace(place: ReportPlace, t: ResidentTexts) {
  const level = place.space_level ?? 0;
  const space = {
    floor:
      level === 0 ? t.ground : level < 0 ? t.basement : `${t.floor} ${level}`,
    unit: `${t.unit} ${place.space_label}`,
    common_area: place.space_label,
  };
  return [
    place.property,
    place.building !== place.property && place.building,
    place.space_kind && space[place.space_kind],
  ]
    .filter(Boolean)
    .join(", ");
}

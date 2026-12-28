import type { Metadata } from "next";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Card, CardHeader } from "@/components/ui/card";
import { Notice } from "@/components/ui/form";
import { PhotoGrid } from "@/components/photos/photo-grid";
import { AddPhotos, ReplyForm } from "@/components/requests/forms";
import { ResidentPage } from "@/components/requests/resident-page";
import {
  readLanguage,
  residentTexts,
  type PublicStatus,
} from "@/lib/i18n/resident";
import { findRequest } from "@/lib/requests/queries";

export const metadata: Metadata = {
  title: { absolute: "Пријава | Report" },
};

const tones: Partial<Record<PublicStatus, BadgeTone>> = {
  question: "warning",
  in_progress: "progress",
  resolved: "success",
  closed: "success",
  declined: "danger",
};

export default async function TrackPage({
  params,
  searchParams,
}: PageProps<"/track/[key]">) {
  const [{ key }, { lang, saved }] = await Promise.all([params, searchParams]);
  const language = readLanguage(lang);
  const t = residentTexts(language);
  const request = await findRequest(key);
  const path = `/track/${key}`;

  if (!request) {
    return (
      <ResidentPage language={language} path={path} title={t.notFoundTitle}>
        <p>{t.notFound}</p>
      </ResidentPage>
    );
  }
  const time = new Intl.DateTimeFormat(language === "mk" ? "mk-MK" : "en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Europe/Skopje",
  });

  return (
    <ResidentPage
      language={language}
      path={path}
      company={request.company}
      title={`${t.number} ${request.number}`}
    >
      {(saved === "sent" || saved === "answered") && (
        <div className="mb-4">
          <Notice tone="success">{t[saved]}</Notice>
        </div>
      )}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Badge tone={tones[request.status] ?? "info"}>
          {t.statuses[request.status]}
        </Badge>
        <span className="text-muted">{request.property}</span>
      </div>
      <div className="grid gap-4">
        <Card>
          <CardHeader title={t.yourReport} />
          <p className="break-words whitespace-pre-line">
            {request.description}
          </p>
        </Card>
        {(request.photos.length > 0 || request.can_reply) && (
          <Card>
            <CardHeader title={t.photos.title} />
            <PhotoGrid
              photos={request.photos.map(({ id, from_you, at }) => ({
                id,
                href: `${path}/photos/${id}`,
                label: `${t.photos.title}: ${from_you ? t.you : t.manager}`,
                details: (
                  <>
                    {from_you ? t.you : t.manager},{" "}
                    <time dateTime={at}>{time.format(new Date(at))}</time>
                  </>
                ),
              }))}
            />
            {request.can_reply && (
              <AddPhotos requestKey={key} language={language} />
            )}
          </Card>
        )}
        <Card>
          <CardHeader title={t.progress} />
          <ol className="space-y-4">
            {request.updates.map((update, index) => (
              <li key={index} className="border-l-2 border-line pl-4">
                {update.status ? (
                  <p className="font-medium">{t.statuses[update.status]}</p>
                ) : (
                  <>
                    <p className="font-medium">
                      {update.from_you ? t.you : t.manager}
                    </p>
                    <p className="mt-1 break-words whitespace-pre-line">
                      {update.message}
                    </p>
                  </>
                )}
                <time
                  dateTime={update.at}
                  className="mt-0.5 block text-xs text-muted"
                >
                  {time.format(new Date(update.at))}
                </time>
              </li>
            ))}
          </ol>
        </Card>
        {request.can_reply && (
          <Card>
            {/* A new key after each message empties the form. */}
            <ReplyForm
              key={`${language}-${request.updates.length}`}
              requestKey={key}
              language={language}
            />
          </Card>
        )}
      </div>
    </ResidentPage>
  );
}

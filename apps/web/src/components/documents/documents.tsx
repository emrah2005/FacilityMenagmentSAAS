import { FileText } from "lucide-react";
import { PhotoGrid } from "@/components/photos/photo-grid";
import { Badge } from "@/components/ui/badge";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { formatDate, formatDateTime } from "@/components/work-orders/format";
import { removeDocument } from "@/lib/documents/actions";
import type { Document } from "@/lib/documents/queries";
import type { DocumentOwner } from "@/lib/documents/schemas";
import { today } from "@/lib/employees/queries";
import { getTexts } from "@/lib/i18n/server";
import { DocumentUpload } from "./upload";

export async function Documents({
  owner,
  documents,
  canManage,
}: {
  owner: DocumentOwner;
  documents: Document[];
  canManage: boolean;
}) {
  const t = await getTexts();
  const d = t.documents;
  const day = today();
  const details = (document: Document) => (
    <div className="flex min-w-0 flex-col items-start gap-1.5 text-xs text-muted">
      <span className="max-w-full break-words">
        {d.kinds[document.kind]} ·{" "}
        {d.addedBy(
          document.uploader_name ?? t.workOrders.unknownPerson,
          formatDateTime(t, document.created_at),
        )}
      </span>
      {document.expires_on && (
        <Badge tone={document.expires_on < day ? "danger" : "neutral"}>
          {(document.expires_on < day ? d.expiredOn : d.validUntil)(
            formatDate(t, document.expires_on),
          )}
        </Badge>
      )}
    </div>
  );
  const remove = (document: Document) =>
    canManage && (
      <ConfirmButton
        label={d.remove}
        title={d.removeTitle(document.title)}
        description={d.removeText}
        action={removeDocument.bind(null, owner, document.id)}
      />
    );
  const files = documents.filter(({ mime_type }) => mime_type !== "image/jpeg");
  const photos = documents.filter(
    ({ mime_type }) => mime_type === "image/jpeg",
  );

  return (
    <>
      {documents.length === 0 && <p className="mb-5 text-muted">{d.none}</p>}
      {files.length > 0 && (
        <ul className="mb-5 divide-y divide-line">
          {files.map((document) => (
            <li
              key={document.id}
              className="flex flex-wrap items-center justify-between gap-3 py-3"
            >
              <div className="min-w-0 flex-1">
                <a
                  href={`/documents/${document.id}`}
                  className="mb-1 flex items-start gap-2 font-medium text-primary hover:underline"
                >
                  <FileText className="mt-0.5 size-4 shrink-0" aria-hidden />
                  <span className="min-w-0 break-words">{document.title}</span>
                </a>
                {details(document)}
              </div>
              {remove(document)}
            </li>
          ))}
        </ul>
      )}
      <PhotoGrid
        photos={photos.map((document) => ({
          id: document.id,
          href: `/documents/${document.id}`,
          label: document.title,
          details: (
            <div className="flex flex-col items-start gap-1.5">
              <span className="max-w-full font-medium break-words text-ink">
                {document.title}
              </span>
              {details(document)}
              {remove(document)}
            </div>
          ),
        }))}
      />
      {canManage && <DocumentUpload owner={owner} />}
    </>
  );
}

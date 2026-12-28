import { PhotoGrid } from "@/components/photos/photo-grid";
import { Badge } from "@/components/ui/badge";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { getTexts } from "@/lib/i18n/server";
import { removePhoto } from "@/lib/work-orders/actions";
import type { Photo } from "@/lib/work-orders/queries";
import { formatDateTime } from "./format";
import { PhotoForm } from "./forms";

export async function Photos({
  id,
  photos,
  hasReporter,
  canRemove,
}: {
  id: string;
  photos: Photo[];
  hasReporter: boolean;
  canRemove: (photo: Photo) => boolean;
}) {
  const t = await getTexts();
  const w = t.workOrders;
  return (
    <>
      <PhotoGrid
        photos={photos.map((photo) => {
          const name = photo.request_id
            ? w.resident
            : (photo.uploader_name ?? w.unknownPerson);
          return {
            id: photo.id,
            href: `/work-orders/${id}/photos/${photo.id}`,
            label: w.photos.one(name),
            details: (
              <div className="flex flex-col items-start gap-1.5">
                <span className="max-w-full break-words">
                  {name},{" "}
                  <time dateTime={photo.created_at}>
                    {formatDateTime(t, photo.created_at)}
                  </time>
                </span>
                {hasReporter && !photo.request_id && (
                  <Badge tone={photo.is_public ? "warning" : "neutral"}>
                    {photo.is_public
                      ? w.photos.residentSees
                      : w.visibilities.staff}
                  </Badge>
                )}
                {canRemove(photo) && (
                  <ConfirmButton
                    label={w.photos.remove}
                    title={w.photos.removeTitle}
                    description={w.photos.removeText}
                    action={removePhoto.bind(null, id, photo.id)}
                  />
                )}
              </div>
            ),
          };
        })}
      />
      <PhotoForm id={id} hasReporter={hasReporter} />
    </>
  );
}

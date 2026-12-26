import { Badge } from "@/components/ui/badge";
import { getTexts } from "@/lib/i18n/server";
import type { Comment } from "@/lib/work-orders/queries";
import { formatDateTime } from "./format";

export async function Messages({ comments }: { comments: Comment[] }) {
  if (comments.length === 0) return null;
  const t = await getTexts();
  return (
    <ul className="mt-5 divide-y divide-line border-t border-line">
      {comments.map((comment) => (
        <li key={comment.id} className="py-3">
          <div className="mb-1 flex flex-wrap items-center gap-2">
            <span className="font-medium">
              {comment.author_name ??
                (comment.from_reporter
                  ? t.workOrders.resident
                  : t.workOrders.unknownPerson)}
            </span>
            <Badge
              tone={
                comment.from_reporter
                  ? "info"
                  : comment.is_public
                    ? "warning"
                    : "neutral"
              }
            >
              {comment.from_reporter
                ? t.workOrders.fromResident
                : comment.is_public
                  ? t.workOrders.residentReads
                  : t.workOrders.visibilities.staff}
            </Badge>
            <time className="text-xs text-muted" dateTime={comment.created_at}>
              {formatDateTime(t, comment.created_at)}
            </time>
          </div>
          <p className="break-words whitespace-pre-line">{comment.body}</p>
        </li>
      ))}
    </ul>
  );
}

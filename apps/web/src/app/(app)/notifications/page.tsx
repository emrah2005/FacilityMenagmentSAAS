import Link from "next/link";
import { z } from "zod";
import { TellBell } from "@/components/notifications/bell";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Pages } from "@/components/ui/list-controls";
import { PageHeader } from "@/components/ui/page-header";
import { SavedNotice } from "@/components/ui/saved-notice";
import { EmptyState } from "@/components/ui/states";
import { formatDateTime } from "@/components/work-orders/format";
import { getTexts, titleIn } from "@/lib/i18n/server";
import { markAllRead, openNotification } from "@/lib/notifications/actions";
import {
  countUnread,
  listNotifications,
  PAGE_SIZE,
} from "@/lib/notifications/queries";
import { cn } from "@/lib/utils";

export const generateMetadata = titleIn((t) => t.notifications.title);

const pageSchema = z.coerce.number().int().min(1).max(10_000).catch(1);

export default async function NotificationsPage({
  searchParams,
}: PageProps<"/notifications">) {
  const [t, query] = await Promise.all([getTexts(), searchParams]);
  const page = pageSchema.parse(query.page);
  const [{ notifications, total }, unread] = await Promise.all([
    listNotifications(page),
    countUnread(),
  ]);
  const n = t.notifications;

  return (
    <>
      <PageHeader title={n.title} description={n.description}>
        <Link
          href="/notifications/settings"
          className={buttonVariants({ variant: "outline" })}
        >
          {n.settings}
        </Link>
      </PageHeader>
      <SavedNotice saved={query.saved} />
      <TellBell count={unread} />

      {total === 0 ? (
        <EmptyState title={n.none}>{n.noneText}</EmptyState>
      ) : (
        <>
          <div className="mb-4 flex min-h-10 flex-wrap items-center justify-between gap-3">
            <p className="text-muted" role="status">
              {unread ? n.unread(unread) : n.allRead}
            </p>
            {unread > 0 && (
              <form action={markAllRead}>
                <Button variant="outline">{n.markAll}</Button>
              </form>
            )}
          </div>
          <Card className="py-1">
            <ul className="divide-y divide-line">
              {notifications.map((item) => {
                const text = (
                  <>
                    <span className="flex flex-wrap items-center gap-2">
                      <span className={cn(item.is_unread && "font-semibold")}>
                        {n.kinds[item.kind]}
                      </span>
                      {item.is_unread && <Badge tone="info">{n.isNew}</Badge>}
                      {item.kind === "updated" && (
                        <Badge tone="neutral">
                          {t.workOrders.statuses[item.status]}
                        </Badge>
                      )}
                    </span>
                    <span className="mt-0.5 block break-words">
                      WO-{item.number} · {item.title}
                    </span>
                    <span className="mt-0.5 block text-xs text-muted">
                      {[
                        formatDateTime(t, item.created_at),
                        item.actor_name && n.by(item.actor_name),
                        !item.can_open && n.closed,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </>
                );
                return (
                  <li key={item.id}>
                    {item.can_open ? (
                      <form
                        action={openNotification.bind(
                          null,
                          item.id,
                          item.work_order_id,
                        )}
                      >
                        <button className="w-full py-3.5 text-left hover:text-primary">
                          {text}
                        </button>
                      </form>
                    ) : (
                      <div className="py-3.5">{text}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          </Card>
        </>
      )}

      <Pages
        page={page}
        pages={Math.ceil(total / PAGE_SIZE)}
        href={(next) => `/notifications?page=${next}`}
      />
    </>
  );
}

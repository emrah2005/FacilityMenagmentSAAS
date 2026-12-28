import Link from "next/link";
import { z } from "zod";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Pages } from "@/components/ui/list-controls";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/states";
import { formatDate } from "@/components/work-orders/format";
import { WorkOrderList } from "@/components/work-orders/work-order-list";
import { getTexts, titleIn } from "@/lib/i18n/server";
import {
  listEarlierWork,
  listMyTasks,
  PAGE_SIZE,
} from "@/lib/work-orders/queries";

export const generateMetadata = titleIn((t) => t.tasks.title);

const filterSchema = z.object({
  show: z.enum(["open", "done", "earlier"]).catch("open"),
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
});

export default async function TasksPage({ searchParams }: PageProps<"/tasks">) {
  const t = await getTexts();
  const { show, page } = filterSchema.parse(await searchParams);
  return (
    <>
      <PageHeader title={t.tasks.title} description={t.tasks.description} />
      <nav aria-label={t.status} className="mb-4 flex flex-wrap gap-2">
        {filterSchema.shape.show.unwrap().options.map((value) => (
          <Link
            key={value}
            href={`/tasks?show=${value}`}
            aria-current={value === show ? "page" : undefined}
            className={buttonVariants({
              variant: value === show ? "primary" : "outline",
            })}
          >
            {t.tasks.filter[value]}
          </Link>
        ))}
      </nav>
      {show === "earlier" ? <EarlierWork /> : <Tasks show={show} page={page} />}
    </>
  );
}

async function Tasks({ show, page }: { show: "open" | "done"; page: number }) {
  const t = await getTexts();
  const { tasks, total } = await listMyTasks(show === "open", page);
  return (
    <>
      {tasks.length === 0 ? (
        <EmptyState title={t.tasks.none[show]}>
          {t.tasks.noneText[show]}
        </EmptyState>
      ) : (
        <>
          <p className="mb-4 text-muted" role="status">
            {t.tasks.count(total)}
          </p>
          <Card className="py-1">
            <WorkOrderList rows={tasks} withDetails />
          </Card>
        </>
      )}
      <Pages
        page={page}
        pages={Math.ceil(total / PAGE_SIZE)}
        href={(next) => `/tasks?show=${show}&page=${next}`}
      />
    </>
  );
}

async function EarlierWork() {
  const t = await getTexts();
  const work = await listEarlierWork();
  if (work.length === 0) {
    return (
      <EmptyState title={t.tasks.none.earlier}>
        {t.tasks.noneText.earlier}
      </EmptyState>
    );
  }
  return (
    <>
      <p className="mb-4 text-muted">{t.tasks.earlierText}</p>
      <Card className="py-1">
        <ul className="divide-y divide-line">
          {work.map((item) => (
            <li
              key={`${item.work_order_id}-${item.assigned_at}`}
              className="py-3.5"
            >
              <p className="font-medium break-words">{item.title}</p>
              <p className="mt-0.5 text-xs text-muted">
                {[
                  `WO-${item.number}`,
                  item.property_name,
                  t.tasks.period(
                    formatDate(t, item.assigned_at),
                    formatDate(t, item.ended_at),
                  ),
                ].join(" · ")}
              </p>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}

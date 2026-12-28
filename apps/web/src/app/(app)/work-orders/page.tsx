import Link from "next/link";
import { notFound } from "next/navigation";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Choice, Pages, SearchBox } from "@/components/ui/list-controls";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/states";
import { WorkOrderList } from "@/components/work-orders/work-order-list";
import { requireWorkspace } from "@/lib/auth/session";
import { listDepartments } from "@/lib/employees/queries";
import { getTexts, titleIn } from "@/lib/i18n/server";
import { listPropertyNames } from "@/lib/properties/queries";
import {
  listFilterSchema,
  listWorkOrders,
  PAGE_SIZE,
} from "@/lib/work-orders/queries";

export const generateMetadata = titleIn((t) => t.workOrders.title);

export default async function WorkOrdersPage({
  searchParams,
}: PageProps<"/work-orders">) {
  const t = await getTexts();
  const filter = listFilterSchema.parse(await searchParams);
  const { can } = await requireWorkspace();
  if (!can("work_orders.read") && !can("work_orders.work")) notFound();
  const [{ workOrders, total }, properties, departments] = await Promise.all([
    listWorkOrders(filter),
    listPropertyNames(),
    listDepartments(),
  ]);
  const filtered =
    Boolean(
      filter.search ||
      filter.priority ||
      filter.assignee ||
      filter.property ||
      filter.department,
    ) ||
    filter.status !== "open" ||
    filter.page > 1;

  return (
    <>
      <PageHeader
        title={t.workOrders.title}
        description={t.workOrders.description}
      >
        {can("work_orders.create") && (
          <Link href="/work-orders/new" className={buttonVariants()}>
            {t.workOrders.add}
          </Link>
        )}
      </PageHeader>

      {/* A plain form keeps the filters in the address, so a list can be shared. */}
      <form
        key={JSON.stringify(filter)}
        action="/work-orders"
        className="mb-4 flex flex-col gap-3 lg:flex-row lg:flex-wrap"
      >
        <SearchBox
          label={t.workOrders.search}
          placeholder={t.workOrders.searchHint}
          value={filter.search}
        />
        <Choice
          name="status"
          label={t.status}
          value={filter.status}
          options={{
            ...t.workOrders.statusFilter,
            ...t.workOrders.statuses,
          }}
        />
        <Choice
          name="priority"
          label={t.workOrders.priority}
          value={filter.priority}
          options={{
            "": t.workOrders.allPriorities,
            ...t.workOrders.priorities,
          }}
        />
        <Choice
          name="property"
          label={t.properties.one}
          value={filter.property}
          options={[
            ["", t.workOrders.allProperties],
            ...properties.map(({ id, name }): [string, string] => [id, name]),
          ]}
        />
        <Choice
          name="department"
          label={t.departments.one}
          value={filter.department}
          options={[
            ["", t.employees.allDepartments],
            ...departments.map(({ id, name }): [string, string] => [id, name]),
          ]}
        />
        <Choice
          name="assignee"
          label={t.workOrders.assignedTo}
          value={filter.assignee}
          options={t.workOrders.assignees}
        />
        <Choice
          name="sort"
          label={t.sortBy}
          value={filter.sort}
          options={{
            newest: t.newestFirst,
            ...t.workOrders.sorts,
          }}
        />
        <Button type="submit" variant="outline">
          {t.apply}
        </Button>
      </form>

      {workOrders.length === 0 ? (
        <EmptyState
          title={filtered ? t.workOrders.noMatch : t.workOrders.noneOpen}
        >
          {filtered ? (
            <Link href="/work-orders" className="text-primary hover:underline">
              {t.clearFilters}
            </Link>
          ) : (
            t.workOrders.none
          )}
        </EmptyState>
      ) : (
        <>
          <p className="mb-4 text-muted" role="status">
            {t.workOrders.count(total)}
          </p>
          <Card className="py-1">
            <WorkOrderList rows={workOrders} />
          </Card>
        </>
      )}

      <Pages
        page={filter.page}
        pages={Math.ceil(total / PAGE_SIZE)}
        href={(page) =>
          `/work-orders?${new URLSearchParams({ ...filter, page: String(page) })}`
        }
      />
    </>
  );
}

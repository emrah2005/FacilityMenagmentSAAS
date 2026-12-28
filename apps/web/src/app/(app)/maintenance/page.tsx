import Link from "next/link";
import { notFound } from "next/navigation";
import { PlanList } from "@/components/maintenance/plan-list";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Choice, Pages, SearchBox } from "@/components/ui/list-controls";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/states";
import { requireWorkspace } from "@/lib/auth/session";
import { getTexts, titleIn } from "@/lib/i18n/server";
import { listFilterSchema, listPlans } from "@/lib/maintenance/queries";
import { listPropertyNames } from "@/lib/properties/queries";

export const generateMetadata = titleIn((t) => t.maintenance.title);

export default async function MaintenancePage({
  searchParams,
}: PageProps<"/maintenance">) {
  const t = await getTexts();
  const m = t.maintenance;
  const filter = listFilterSchema.parse(await searchParams);
  const { can } = await requireWorkspace();
  if (!can("maintenance.read")) notFound();
  const [{ rows, total, pages }, properties] = await Promise.all([
    listPlans(filter),
    listPropertyNames(),
  ]);
  const filtered =
    Boolean(filter.search || filter.property) ||
    filter.status !== "active" ||
    filter.page > 1;

  return (
    <>
      <PageHeader title={m.title} description={m.description}>
        {can("maintenance.manage") && (
          <Link
            href={`/maintenance/new${filter.property && `?property=${filter.property}`}`}
            className={buttonVariants()}
          >
            {m.add}
          </Link>
        )}
      </PageHeader>

      <form
        key={JSON.stringify(filter)}
        action="/maintenance"
        className="mb-4 flex flex-col gap-3 lg:flex-row"
      >
        <SearchBox
          label={m.search}
          placeholder={m.searchHint}
          value={filter.search}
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
          name="status"
          label={t.status}
          value={filter.status}
          options={m.statusFilter}
        />
        <Button type="submit" variant="outline">
          {t.apply}
        </Button>
      </form>

      {rows.length === 0 ? (
        <EmptyState title={m.noMatch}>
          {filtered ? (
            <Link href="/maintenance" className="text-primary hover:underline">
              {t.clearFilters}
            </Link>
          ) : (
            m.none
          )}
        </EmptyState>
      ) : (
        <>
          <p className="mb-4 text-muted" role="status">
            {m.count(total)}
          </p>
          <Card className="py-1">
            <PlanList plans={rows} />
          </Card>
        </>
      )}

      <Pages
        page={filter.page}
        pages={pages}
        href={(page) =>
          `/maintenance?${new URLSearchParams({ ...filter, page: String(page) })}`
        }
      />
    </>
  );
}

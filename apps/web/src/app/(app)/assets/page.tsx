import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Choice, Pages, SearchBox } from "@/components/ui/list-controls";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/states";
import { formatDate, placeName } from "@/components/work-orders/format";
import { listAssets, listFilterSchema } from "@/lib/assets/queries";
import { assetCategorySchema } from "@/lib/assets/schemas";
import { requireWorkspace } from "@/lib/auth/session";
import { getTexts, titleIn } from "@/lib/i18n/server";
import { listPropertyNames } from "@/lib/properties/queries";

export const generateMetadata = titleIn((t) => t.assets.title);

export default async function AssetsPage({
  searchParams,
}: PageProps<"/assets">) {
  const t = await getTexts();
  const a = t.assets;
  const filter = listFilterSchema.parse(await searchParams);
  const { can } = await requireWorkspace();
  if (!can("assets.read")) notFound();
  const [{ rows, total, pages }, properties] = await Promise.all([
    listAssets(filter),
    listPropertyNames(),
  ]);
  const filtered =
    Boolean(filter.search || filter.category || filter.property) ||
    filter.status !== "active" ||
    filter.page > 1;

  return (
    <>
      <PageHeader title={a.title} description={a.description}>
        {can("assets.manage") && (
          <Link
            href={`/assets/new${filter.property && `?property=${filter.property}`}`}
            className={buttonVariants()}
          >
            {a.add}
          </Link>
        )}
      </PageHeader>

      <form
        key={JSON.stringify(filter)}
        action="/assets"
        className="mb-4 flex flex-col gap-3 lg:flex-row"
      >
        <SearchBox
          label={a.search}
          placeholder={a.searchHint}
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
          name="category"
          label={a.category}
          value={filter.category}
          options={[
            ["", a.allCategories],
            ...assetCategorySchema.options.map((key): [string, string] => [
              key,
              a.categories[key],
            ]),
          ]}
        />
        <Choice
          name="status"
          label={t.status}
          value={filter.status}
          options={a.statusFilter}
        />
        <Button type="submit" variant="outline">
          {t.apply}
        </Button>
      </form>

      {rows.length === 0 ? (
        <EmptyState title={a.noMatch}>
          {filtered ? (
            <Link href="/assets" className="text-primary hover:underline">
              {t.clearFilters}
            </Link>
          ) : (
            a.none
          )}
        </EmptyState>
      ) : (
        <>
          <p className="mb-4 text-muted" role="status">
            {a.count(total)}
          </p>
          <Card className="py-1">
            <ul className="divide-y divide-line">
              {rows.map((asset) => (
                <li key={asset.id}>
                  <Link
                    href={`/assets/${asset.id}`}
                    className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3 hover:text-primary"
                  >
                    <span className="min-w-0">
                      <span className="block font-medium break-words">
                        {asset.name}
                      </span>
                      <span className="block break-words text-muted">
                        {[
                          a.categories[asset.category],
                          asset.property_name,
                          placeName(t, asset),
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </span>
                    <span className="flex flex-wrap items-center gap-2">
                      {asset.next_due_on && (
                        <span className="text-muted">
                          {a.nextMaintenance}:{" "}
                          {formatDate(t, asset.next_due_on)}
                        </span>
                      )}
                      {asset.is_overdue && (
                        <Badge tone="danger">{a.overdue}</Badge>
                      )}
                      {asset.warranty_state === "active" && (
                        <Badge tone="success">{a.warrantyActive}</Badge>
                      )}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        </>
      )}

      <Pages
        page={filter.page}
        pages={pages}
        href={(page) =>
          `/assets?${new URLSearchParams({ ...filter, page: String(page) })}`
        }
      />
    </>
  );
}

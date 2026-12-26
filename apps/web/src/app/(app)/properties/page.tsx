import Link from "next/link";
import { PropertyCard } from "@/components/properties/property-card";
import { Button, buttonVariants } from "@/components/ui/button";
import { Choice, Pages, SearchBox } from "@/components/ui/list-controls";
import { PageHeader } from "@/components/ui/page-header";
import { SavedNotice } from "@/components/ui/saved-notice";
import { EmptyState } from "@/components/ui/states";
import { requireWorkspace } from "@/lib/auth/session";
import { getTexts, titleIn } from "@/lib/i18n/server";
import {
  listFilterSchema,
  listProperties,
  PAGE_SIZE,
  type ListFilter,
} from "@/lib/properties/queries";

export const generateMetadata = titleIn((t) => t.properties.title);

const tones = { active: "success", archived: "neutral" } as const;

const pageLink = (filter: ListFilter, page: number) =>
  `/properties?${new URLSearchParams({ ...filter, page: String(page) })}`;

export default async function PropertiesPage({
  searchParams,
}: PageProps<"/properties">) {
  const t = await getTexts();
  const params = await searchParams;
  const filter = listFilterSchema.parse(params);
  const [{ can }, { properties, total }] = await Promise.all([
    requireWorkspace(),
    listProperties(filter),
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const filtered = Boolean(filter.search || filter.type) || filter.page > 1;

  return (
    <>
      <SavedNotice saved={params.saved} />
      <PageHeader
        title={t.properties.title}
        description={t.properties.description}
      >
        {can("properties.manage") && (
          <Link href="/properties/new" className={buttonVariants()}>
            {t.properties.add}
          </Link>
        )}
      </PageHeader>

      {/* A plain form keeps the filters in the address, so a list can be shared. */}
      <form
        key={JSON.stringify(filter)}
        action="/properties"
        className="mb-4 flex flex-col gap-3 lg:flex-row"
      >
        <SearchBox
          label={t.properties.search}
          placeholder={t.properties.searchHint}
          value={filter.search}
        />
        <Choice
          name="type"
          label={t.properties.type}
          value={filter.type}
          options={{ "": t.properties.allTypes, ...t.properties.types }}
        />
        <Choice
          name="status"
          label={t.status}
          value={filter.status}
          options={t.properties.statusFilter}
        />
        <Choice
          name="sort"
          label={t.sortBy}
          value={filter.sort}
          options={{
            name: t.properties.sorts.name,
            newest: t.newestFirst,
            units: t.properties.sorts.units,
          }}
        />
        <Button type="submit" variant="outline">
          {t.apply}
        </Button>
      </form>

      {properties.length === 0 ? (
        <EmptyState
          title={
            filtered ? t.properties.noMatch : t.properties.none[filter.status]
          }
        >
          {filtered ? (
            <Link href="/properties" className="text-primary hover:underline">
              {t.clearFilters}
            </Link>
          ) : (
            t.properties.noneText[filter.status]
          )}
        </EmptyState>
      ) : (
        <>
          <p className="mb-4 text-muted" role="status">
            {t.properties.count(total)}
          </p>
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {properties.map((property) => (
              <PropertyCard
                key={property.id}
                href={`/properties/${property.id}`}
                property={{
                  ...property,
                  address: `${property.address}, ${property.city}`,
                }}
                summary={`${t.properties.types[property.type]} · ${t.buildings.count(property.buildings)}`}
                badge={{
                  label: t.properties.statuses[property.status],
                  tone: tones[property.status],
                }}
                figures={{
                  [t.buildings.title]: property.buildings,
                  [t.units.title]: property.units,
                }}
              />
            ))}
          </ul>
        </>
      )}

      <Pages
        page={filter.page}
        pages={pages}
        href={(page) => pageLink(filter, page)}
      />
    </>
  );
}

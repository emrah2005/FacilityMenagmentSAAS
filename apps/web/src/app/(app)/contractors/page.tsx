import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Choice, Pages, SearchBox } from "@/components/ui/list-controls";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/states";
import { requireWorkspace } from "@/lib/auth/session";
import { listContractors, listFilterSchema } from "@/lib/contractors/queries";
import { contractTones, specialtySchema } from "@/lib/contractors/schemas";
import { getTexts, titleIn } from "@/lib/i18n/server";

export const generateMetadata = titleIn((t) => t.contractors.title);

export default async function ContractorsPage({
  searchParams,
}: PageProps<"/contractors">) {
  const t = await getTexts();
  const c = t.contractors;
  const filter = listFilterSchema.parse(await searchParams);
  const { can } = await requireWorkspace();
  if (!can("contractors.read")) notFound();
  const { rows, total, pages } = await listContractors(filter);
  const filtered =
    Boolean(filter.search || filter.specialty || filter.contract) ||
    filter.status !== "active" ||
    filter.page > 1;

  return (
    <>
      <PageHeader title={c.title} description={c.description}>
        {can("contractors.manage") && (
          <Link href="/contractors/new" className={buttonVariants()}>
            {c.add}
          </Link>
        )}
      </PageHeader>

      <form
        key={JSON.stringify(filter)}
        action="/contractors"
        className="mb-4 flex flex-col gap-3 lg:flex-row"
      >
        <SearchBox
          label={c.search}
          placeholder={c.searchHint}
          value={filter.search}
        />
        <Choice
          name="specialty"
          label={c.specialty}
          value={filter.specialty}
          options={[
            ["", c.allSpecialties],
            ...specialtySchema.options.map((key): [string, string] => [
              key,
              c.specialties[key],
            ]),
          ]}
        />
        <Choice
          name="contract"
          label={c.contract}
          value={filter.contract}
          options={c.contractFilter}
        />
        <Choice
          name="status"
          label={t.status}
          value={filter.status}
          options={c.statusFilter}
        />
        <Button type="submit" variant="outline">
          {t.apply}
        </Button>
      </form>

      {rows.length === 0 ? (
        <EmptyState title={c.noMatch}>
          {filtered ? (
            <Link href="/contractors" className="text-primary hover:underline">
              {t.clearFilters}
            </Link>
          ) : (
            c.none
          )}
        </EmptyState>
      ) : (
        <>
          <p className="mb-4 text-muted" role="status">
            {c.count(total)}
          </p>
          <Card className="py-1">
            <ul className="divide-y divide-line">
              {rows.map((contractor) => (
                <li key={contractor.id}>
                  <Link
                    href={`/contractors/${contractor.id}`}
                    className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3 hover:text-primary"
                  >
                    <span className="min-w-0">
                      <span className="block font-medium break-words">
                        {contractor.name}
                      </span>
                      <span className="block break-words text-muted">
                        {[
                          contractor.specialties
                            .map((key) => c.specialties[key])
                            .join(", "),
                          contractor.contact_name,
                          contractor.phone,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </span>
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="text-muted">
                        {c.openWork}: {contractor.open_work}
                      </span>
                      {contractor.contract_state !== "none" && (
                        <Badge tone={contractTones[contractor.contract_state]}>
                          {c.contractStates[contractor.contract_state]}
                        </Badge>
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
          `/contractors?${new URLSearchParams({ ...filter, page: String(page) })}`
        }
      />
    </>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { EmployeeBadges } from "@/components/employees/badges";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Choice, Pages, SearchBox } from "@/components/ui/list-controls";
import { PageHeader } from "@/components/ui/page-header";
import { SavedNotice } from "@/components/ui/saved-notice";
import { EmptyState } from "@/components/ui/states";
import { requireWorkspace } from "@/lib/auth/session";
import {
  listDepartments,
  listEmployees,
  listFilterSchema,
} from "@/lib/employees/queries";
import { getTexts, titleIn } from "@/lib/i18n/server";

export const generateMetadata = titleIn((t) => t.employees.title);

export default async function EmployeesPage({
  searchParams,
}: PageProps<"/employees">) {
  const t = await getTexts();
  const e = t.employees;
  const params = await searchParams;
  const { can } = await requireWorkspace();
  if (!can("members.read")) notFound();
  const filter = listFilterSchema.parse(params);
  const [{ employees, total, pages }, departments] = await Promise.all([
    listEmployees(filter),
    listDepartments(),
  ]);
  const filtered =
    Boolean(filter.search || filter.department) || filter.page > 1;

  return (
    <>
      <SavedNotice saved={params.saved} />
      <PageHeader title={e.title} description={e.description}>
        <div className="flex flex-wrap gap-3">
          <Link
            href="/departments"
            className={buttonVariants({ variant: "outline" })}
          >
            {t.departments.title}
          </Link>
          {can("members.manage") && (
            <Link href="/employees/new" className={buttonVariants()}>
              {e.add}
            </Link>
          )}
        </div>
      </PageHeader>

      <form
        key={JSON.stringify(filter)}
        action="/employees"
        className="mb-4 flex flex-col gap-3 lg:flex-row"
      >
        <SearchBox
          label={e.search}
          placeholder={e.searchHint}
          value={filter.search}
        />
        <Choice
          name="department"
          label={t.departments.one}
          value={filter.department}
          options={[
            ["", e.allDepartments],
            ...departments.map(({ id, name }): [string, string] => [id, name]),
          ]}
        />
        <Choice
          name="status"
          label={t.status}
          value={filter.status}
          options={e.statusFilter}
        />
        <Button type="submit" variant="outline">
          {t.apply}
        </Button>
      </form>

      {employees.length === 0 ? (
        <EmptyState title={e.noMatch}>
          {filtered ? (
            <Link href="/employees" className="text-primary hover:underline">
              {t.clearFilters}
            </Link>
          ) : (
            e.none
          )}
        </EmptyState>
      ) : (
        <>
          <p className="mb-4 text-muted" role="status">
            {e.count(total)}
          </p>
          <Card className="py-1">
            <ul className="divide-y divide-line">
              {employees.map((employee) => (
                <li key={employee.id}>
                  <Link
                    href={`/employees/${employee.id}`}
                    className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3 hover:text-primary"
                  >
                    <span className="min-w-0">
                      <span className="block font-medium break-words">
                        {employee.full_name}
                      </span>
                      <span className="block text-muted">
                        {[
                          employee.job_title,
                          employee.departments
                            .map(({ name }) => name)
                            .join(", ") || t.departments.none,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </span>
                    <EmployeeBadges t={t} employee={employee} />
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
          `/employees?${new URLSearchParams({ ...filter, page: String(page) })}`
        }
      />
    </>
  );
}

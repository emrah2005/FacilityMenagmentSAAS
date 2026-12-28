import Link from "next/link";
import { notFound } from "next/navigation";
import { Expenses } from "@/components/contractors/expenses";
import { ExpenseForm } from "@/components/contractors/forms";
import { Documents } from "@/components/documents/documents";
import { BackLink } from "@/components/ui/back-link";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Fact } from "@/components/ui/fact";
import { PageHeader } from "@/components/ui/page-header";
import { SavedNotice } from "@/components/ui/saved-notice";
import {
  formatDate,
  formatDateTime,
  formatMoney,
} from "@/components/work-orders/format";
import { WorkOrderList } from "@/components/work-orders/work-order-list";
import { requireWorkspace } from "@/lib/auth/session";
import { setContractorActive } from "@/lib/contractors/actions";
import {
  findContractor,
  listActivity,
  listExpenses,
} from "@/lib/contractors/queries";
import { contractTones } from "@/lib/contractors/schemas";
import { listDocuments } from "@/lib/documents/queries";
import { today } from "@/lib/employees/queries";
import { getTexts, titleIn } from "@/lib/i18n/server";
import { listPropertyNames } from "@/lib/properties/queries";
import { listWorkOf } from "@/lib/work-orders/queries";

export const generateMetadata = titleIn((t) => t.contractors.one);

export default async function ContractorPage({
  params,
  searchParams,
}: PageProps<"/contractors/[id]">) {
  const t = await getTexts();
  const c = t.contractors;
  const [{ id }, { saved }] = await Promise.all([params, searchParams]);
  const { can } = await requireWorkspace();
  if (!can("contractors.read")) notFound();
  const contractor = await findContractor(id);
  const canManage = can("contractors.manage");
  const canPay = can("expenses.manage");
  const [work, expenses, documents, activity, properties] = await Promise.all([
    listWorkOf("contractor_id", id, true),
    can("expenses.read") ? listExpenses("contractor_id", id) : [],
    // Contracts are for the people who manage them.
    canManage ? listDocuments({ type: "contractor", id }) : [],
    listActivity(id),
    canPay ? listPropertyNames() : [],
  ]);
  const dates = c.contractDates(
    contractor.contract_starts_on &&
      formatDate(t, contractor.contract_starts_on),
    contractor.contract_ends_on && formatDate(t, contractor.contract_ends_on),
  );

  return (
    <>
      <BackLink href="/contractors">{c.title}</BackLink>
      <SavedNotice saved={saved} />
      <PageHeader
        title={contractor.name}
        description={contractor.specialties
          .map((key) => c.specialties[key])
          .join(", ")}
      >
        {canManage && (
          <div className="flex flex-wrap gap-3">
            <Link
              href={`/contractors/${id}/edit`}
              className={buttonVariants({ variant: "outline" })}
            >
              {t.edit}
            </Link>
            {contractor.is_active ? (
              <ConfirmButton
                label={c.switchOff}
                title={c.switchOffTitle(contractor.name)}
                description={[
                  c.switchOffText,
                  contractor.open_work > 0 &&
                    c.switchOffWork(contractor.open_work),
                ]
                  .filter(Boolean)
                  .join(" ")}
                action={setContractorActive.bind(null, id, false)}
              />
            ) : (
              <ConfirmButton
                label={c.switchOn}
                title={c.switchOnTitle(contractor.name)}
                description={c.switchOnText}
                danger={false}
                action={setContractorActive.bind(null, id, true)}
              />
            )}
          </div>
        )}
      </PageHeader>

      <div className="mb-6 flex flex-wrap gap-2">
        <Badge tone={contractTones[contractor.contract_state]}>
          {c.contractStates[contractor.contract_state]}
        </Badge>
        {!contractor.is_active && <Badge tone="neutral">{c.off}</Badge>}
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-3">
        <div className="grid min-w-0 gap-4 lg:col-span-2">
          <Card>
            <CardHeader title={c.details} />
            <dl className="grid gap-4 sm:grid-cols-2">
              <Fact label={c.contactName}>
                {contractor.contact_name ?? t.notSet}
              </Fact>
              <Fact label={c.phone}>
                {contractor.phone ? (
                  <a
                    href={`tel:${contractor.phone.replace(/[^+\d]/g, "")}`}
                    className="text-primary hover:underline"
                  >
                    {contractor.phone}
                  </a>
                ) : (
                  t.notSet
                )}
              </Fact>
              <Fact label={c.email}>
                {contractor.email ? (
                  <a
                    href={`mailto:${encodeURIComponent(contractor.email)}`}
                    className="text-primary hover:underline"
                  >
                    {contractor.email}
                  </a>
                ) : (
                  t.notSet
                )}
              </Fact>
              <Fact label={c.address}>{contractor.address ?? t.notSet}</Fact>
              <Fact label={c.contract}>{dates || t.notSet}</Fact>
              <Fact label={c.doneWork}>{contractor.done_work}</Fact>
              {contractor.notes && (
                <div className="col-span-full">
                  <Fact label={c.notes}>
                    <span className="whitespace-pre-line">
                      {contractor.notes}
                    </span>
                  </Fact>
                </div>
              )}
            </dl>
          </Card>
          <Card>
            <CardHeader
              title={c.openWork}
              description={
                work.total > work.rows.length
                  ? t.assets.latest(work.rows.length, work.total)
                  : undefined
              }
            />
            {work.rows.length === 0 ? (
              <p className="text-muted">{c.noOpenWork}</p>
            ) : (
              <WorkOrderList rows={work.rows} />
            )}
          </Card>
          {can("expenses.read") && (
            <Card>
              <CardHeader
                title={t.expenses.title}
                description={canPay ? t.expenses.contractorText : undefined}
              />
              <Expenses expenses={expenses} canManage={canPay} linkWork />
              {canPay && properties.length > 0 && (
                <ExpenseForm
                  owner={{ contractor: id }}
                  choices={properties.map(({ id, name }) => [id, name])}
                  today={today()}
                />
              )}
            </Card>
          )}
          {canManage && (
            <Card>
              <CardHeader title={t.documents.title} />
              <Documents
                owner={{ type: "contractor", id }}
                documents={documents}
                canManage
              />
            </Card>
          )}
        </div>

        <Card>
          <CardHeader
            title={c.activity}
            description={
              activity.total > activity.rows.length
                ? t.assets.latest(activity.rows.length, activity.total)
                : undefined
            }
          />
          {activity.rows.length === 0 ? (
            <p className="text-muted">{c.noActivity}</p>
          ) : (
            <ol className="space-y-4">
              {activity.rows.map((entry) => (
                <li
                  key={`${entry.type}-${entry.id}`}
                  className="border-l-2 border-line pl-4"
                >
                  <p className="font-medium">
                    {c.activities[entry.type]}
                    {entry.amount !== null &&
                      `: ${formatMoney(t, entry.amount)}`}
                  </p>
                  <p className="mt-0.5 break-words">
                    {entry.work_order_id ? (
                      <Link
                        href={`/work-orders/${entry.work_order_id}`}
                        className="text-primary hover:underline"
                      >
                        {[entry.number && `WO-${entry.number}`, entry.title]
                          .filter(Boolean)
                          .join(" · ")}
                      </Link>
                    ) : (
                      entry.title
                    )}
                  </p>
                  <p className="mt-0.5 text-xs text-muted">
                    <time dateTime={entry.at}>
                      {formatDateTime(t, entry.at)}
                    </time>
                  </p>
                </li>
              ))}
            </ol>
          )}
        </Card>
      </div>
    </>
  );
}

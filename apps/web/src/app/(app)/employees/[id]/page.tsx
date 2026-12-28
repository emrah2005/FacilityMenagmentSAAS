import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { EmployeeBadges } from "@/components/employees/badges";
import {
  AbsenceForm,
  AccessForm,
  InviteForm,
} from "@/components/employees/forms";
import { BackLink } from "@/components/ui/back-link";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { Notice } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page-header";
import { SavedNotice } from "@/components/ui/saved-notice";
import { formatDate, formatDateTime } from "@/components/work-orders/format";
import { requireWorkspace } from "@/lib/auth/session";
import {
  changeAccess,
  deleteAbsence,
  sendPasswordLink,
  setEmployeeActive,
  withdrawInvitation,
} from "@/lib/employees/actions";
import {
  countOpenWork,
  findAccess,
  findEmployee,
  findOpenInvitation,
  listAbsences,
  listPropertyChoices,
  listRoles,
} from "@/lib/employees/queries";
import { getTexts, titleIn } from "@/lib/i18n/server";

export const generateMetadata = titleIn((t) => t.employees.one);

export default async function EmployeePage({
  params,
  searchParams,
}: PageProps<"/employees/[id]">) {
  const t = await getTexts();
  const e = t.employees;
  const [{ id }, { saved }, { can, role, organization }] = await Promise.all([
    params,
    searchParams,
    requireWorkspace(),
  ]);
  if (!can("members.read")) notFound();
  const employee = await findEmployee(id);
  const memberId = employee.member_id;
  const [absences, work, access, invitation, roles, properties] =
    await Promise.all([
      listAbsences(id),
      memberId ? countOpenWork(memberId) : { open: 0, overdue: 0 },
      memberId ? findAccess(memberId) : null,
      memberId ? null : findOpenInvitation(id),
      listRoles(),
      listPropertyChoices(),
    ]);
  const canManage = can("members.manage");
  const isOwner = roles.some(
    (item) => item.template_key === "owner" && item.name === role,
  );
  const theirRole = roles.find((item) => item.id === access?.roleId);
  // The database refuses the same changes. These buttons would only fail.
  const mayChange =
    canManage &&
    !access?.isOwn &&
    (isOwner || theirRole?.template_key !== "owner");
  const roleName = (name = "") => t.roles[name] ?? name;
  const accessChoices = {
    roles: roles
      .filter((item) => isOwner || item.template_key !== "owner")
      .map((item): [string, string] => [item.id, roleName(item.name)]),
    properties: properties.map(({ id, name }): [string, string] => [id, name]),
  };
  const contact = "text-primary hover:underline break-all";

  return (
    <>
      <BackLink href="/employees">{e.title}</BackLink>
      <SavedNotice saved={saved} />
      <PageHeader
        title={employee.full_name}
        description={employee.job_title ?? e.one}
      >
        {canManage && (
          <div className="flex flex-wrap gap-3">
            <Link
              href={`/employees/${id}/edit`}
              className={buttonVariants({ variant: "outline" })}
            >
              {t.edit}
            </Link>
            {mayChange &&
              (employee.is_active ? (
                <ConfirmButton
                  label={e.deactivate}
                  title={e.deactivateTitle(employee.full_name)}
                  description={[
                    e.deactivateText,
                    work.open > 0 && e.deactivateWork(work.open),
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  action={setEmployeeActive.bind(null, id, false)}
                />
              ) : (
                <ConfirmButton
                  label={e.activate}
                  title={e.activateTitle(employee.full_name)}
                  description={e.activateText}
                  danger={false}
                  variant="primary"
                  action={setEmployeeActive.bind(null, id, true)}
                />
              ))}
          </div>
        )}
      </PageHeader>
      <div className="mb-6">
        <EmployeeBadges t={t} employee={employee} />
      </div>
      {!memberId && employee.is_active && (
        <div className="mb-4">
          <Notice tone="warning">{e.noAccountText}</Notice>
        </div>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title={e.details} />
          <dl className="grid gap-4 sm:grid-cols-2">
            <Detail label={e.phone}>
              {employee.phone ? (
                <a
                  href={`tel:${employee.phone.replace(/[^+\d]/g, "")}`}
                  className={contact}
                >
                  {employee.phone}
                </a>
              ) : (
                t.notSet
              )}
            </Detail>
            <Detail label={e.email}>
              {employee.email ? (
                <a href={`mailto:${employee.email}`} className={contact}>
                  {employee.email}
                </a>
              ) : (
                t.notSet
              )}
            </Detail>
            <Detail label={t.departments.title}>
              {employee.departments.map(({ name }) => name).join(", ") ||
                t.departments.none}
            </Detail>
            <Detail label={e.skills}>
              {employee.skills.join(", ") || t.notSet}
            </Detail>
            <Detail label={e.availability}>
              {employee.availability
                ? e.availabilities[employee.availability]
                : t.notSet}
            </Detail>
            {memberId && (
              <Detail label={e.openWork}>
                {work.open}
                {work.overdue > 0 && ` (${e.overdueWork(work.overdue)})`}
                <span className="block text-muted">{e.openWorkText}</span>
              </Detail>
            )}
          </dl>
        </Card>

        <Card>
          <CardHeader title={e.absences} description={e.absencesHint} />
          {absences.length === 0 ? (
            <p className="text-muted">{e.noAbsences}</p>
          ) : (
            <ul className="divide-y divide-line">
              {absences.map((absence) => (
                <li
                  key={absence.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-2"
                >
                  {formatDate(t, absence.starts_on)} –{" "}
                  {formatDate(t, absence.ends_on)}
                  {canManage && (
                    <ConfirmButton
                      label={t.delete}
                      title={e.deleteAbsenceTitle}
                      description={t.cannotUndo}
                      action={deleteAbsence.bind(null, absence.id)}
                    />
                  )}
                </li>
              ))}
            </ul>
          )}
          {canManage && (
            <div className="mt-4 border-t border-line pt-4">
              <AbsenceForm id={id} />
            </div>
          )}
        </Card>

        {access && (
          <Card className="lg:col-span-2">
            <CardHeader title={e.access} description={e.accessText} />
            {mayChange ? (
              <AccessForm
                action={changeAccess.bind(null, id)}
                {...accessChoices}
                values={{
                  role: access.roleId,
                  scope: access.scope,
                  properties: access.propertyIds,
                }}
              />
            ) : (
              <>
                <dl className="grid gap-4 sm:grid-cols-2">
                  <Detail label={e.role}>{roleName(theirRole?.name)}</Detail>
                  <Detail label={e.scope}>
                    {access.scope === "all"
                      ? e.scopes.all
                      : properties
                          .filter(({ id }) => access.propertyIds.includes(id))
                          .map(({ name }) => name)
                          .join(", ") || e.scopes.assigned}
                  </Detail>
                </dl>
                {canManage && access.isOwn && (
                  <p className="mt-4 text-muted">{e.ownAccess}</p>
                )}
              </>
            )}
            {canManage && employee.is_active && employee.email && (
              <div className="mt-5 border-t border-line pt-5">
                <ConfirmButton
                  label={e.sendPassword}
                  title={e.sendPasswordTitle(employee.full_name)}
                  description={e.sendPasswordText(employee.email)}
                  danger={false}
                  action={sendPasswordLink.bind(null, id)}
                />
              </div>
            )}
          </Card>
        )}

        {!memberId && employee.is_active && canManage && (
          <Card className="lg:col-span-2">
            <CardHeader title={e.inviteTitle} description={e.inviteHint} />
            {invitation && (
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <p>
                  {invitation.isExpired
                    ? e.inviteExpired(formatDateTime(t, invitation.expires_at))
                    : e.inviteOpen(formatDateTime(t, invitation.expires_at))}
                </p>
                <ConfirmButton
                  label={e.withdraw}
                  title={e.withdrawTitle}
                  description={e.withdrawText}
                  action={withdrawInvitation.bind(null, id)}
                />
              </div>
            )}
            {employee.email ? (
              <InviteForm
                id={id}
                company={organization.name}
                hasInvitation={Boolean(invitation)}
                {...accessChoices}
                values={{
                  role:
                    invitation?.role_id ??
                    roles.find((item) => item.template_key === "technician")
                      ?.id ??
                    "",
                  scope: invitation?.property_scope ?? "assigned",
                  properties: invitation?.property_ids ?? [],
                }}
              />
            ) : (
              <p>
                {e.needsEmail}{" "}
                <Link
                  href={`/employees/${id}/edit`}
                  className="text-primary hover:underline"
                >
                  {t.edit}
                </Link>
              </p>
            )}
          </Card>
        )}
      </div>
    </>
  );
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-muted">{label}</dt>
      <dd className="mt-0.5 break-words">{children}</dd>
    </div>
  );
}

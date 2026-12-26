import Link from "next/link";
import type { ReactNode } from "react";
import { BackLink } from "@/components/ui/back-link";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { PageHeader } from "@/components/ui/page-header";
import { SavedNotice } from "@/components/ui/saved-notice";
import {
  formatDate,
  formatDateTime,
  placeName,
} from "@/components/work-orders/format";
import { AssignForm, CommentForm } from "@/components/work-orders/forms";
import { History } from "@/components/work-orders/history";
import { Messages } from "@/components/work-orders/messages";
import { requireWorkspace } from "@/lib/auth/session";
import { getTexts, titleIn } from "@/lib/i18n/server";
import { changeStatus } from "@/lib/work-orders/actions";
import {
  findWorkOrder,
  HISTORY_SIZE,
  listCandidates,
  listComments,
  listEvents,
  listRequests,
  listSteps,
} from "@/lib/work-orders/queries";
import {
  isFinal,
  priorityTones,
  statusTones,
  stepLabel,
  stepNoteLabel,
} from "@/lib/work-orders/schemas";

export const generateMetadata = titleIn((t) => t.workOrders.one);

export default async function WorkOrderPage({
  params,
  searchParams,
}: PageProps<"/work-orders/[id]">) {
  const t = await getTexts();
  const [{ id }, { saved }] = await Promise.all([params, searchParams]);
  const [{ can }, order] = await Promise.all([
    requireWorkspace(),
    findWorkOrder(id),
  ]);
  const w = t.workOrders;
  const canManage = can("work_orders.manage");
  const canAssign =
    canManage && !isFinal(order.status) && order.status !== "resolved";
  const [steps, events, people, comments, requests] = await Promise.all([
    listSteps(id),
    listEvents(id),
    canAssign ? listCandidates(id) : [],
    listComments(id),
    canManage ? listRequests(id) : [],
  ]);

  const hasReporter = events.some(
    (event) => event.type === "created" && event.to_status === "submitted",
  );

  return (
    <>
      <BackLink href="/work-orders">{w.title}</BackLink>
      <SavedNotice saved={saved} />
      <PageHeader
        title={order.title}
        description={[`WO-${order.number}`, order.property_name]
          .filter(Boolean)
          .join(" · ")}
      >
        {canManage && !isFinal(order.status) && (
          <Link
            href={`/work-orders/${id}/edit`}
            className={buttonVariants({ variant: "outline" })}
          >
            {t.edit}
          </Link>
        )}
      </PageHeader>

      <div className="mb-6 flex flex-wrap gap-2">
        <Badge tone={statusTones[order.status]}>
          {w.statuses[order.status]}
        </Badge>
        <Badge tone={priorityTones[order.priority]}>
          {w.priorities[order.priority]}
        </Badge>
        {order.is_overdue && <Badge tone="danger">{w.overdue}</Badge>}
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-3">
        <div className="grid min-w-0 gap-4 lg:col-span-2">
          <Card>
            <CardHeader title={w.details} />
            <p className="mb-5 break-words whitespace-pre-line">
              {order.description ?? (
                <span className="text-muted">{w.noDetails}</span>
              )}
            </p>
            <dl className="grid gap-4 sm:grid-cols-2">
              <Fact label={t.properties.one}>
                {order.property_name && can("properties.read") ? (
                  <Link
                    href={`/properties/${order.property_id}`}
                    className="text-primary hover:underline"
                  >
                    {order.property_name}
                  </Link>
                ) : (
                  w.hiddenProperty
                )}
              </Fact>
              <Fact label={w.place}>
                {placeName(t, order) ||
                  (order.building_id
                    ? t.places.wholeBuilding
                    : t.places.wholeProperty)}
              </Fact>
              <Fact label={w.category}>{w.categories[order.category]}</Fact>
              <Fact label={w.dueDate}>
                {order.due_on ? formatDate(t, order.due_on) : t.notSet}
              </Fact>
              <Fact label={w.assignedTo}>
                {order.assignee_name ?? w.nobody}
              </Fact>
              <Fact label={w.addedOn}>
                {formatDateTime(t, order.created_at)}
              </Fact>
            </dl>
          </Card>
          <Card>
            <CardHeader title={w.messages} />
            {/* A new key after each message empties the form. */}
            <CommentForm
              key={comments[0]?.id ?? 0}
              id={id}
              hasReporter={hasReporter}
            />
            <Messages comments={comments} />
          </Card>
          <Card>
            <CardHeader
              title={w.history}
              description={
                events.length === HISTORY_SIZE
                  ? w.latestChanges(HISTORY_SIZE)
                  : undefined
              }
            />
            <History events={events} />
          </Card>
        </div>

        <div className="order-first grid gap-4 lg:order-none">
          <Card>
            <CardHeader title={w.nextStep} />
            {steps.length === 0 ? (
              <p className="text-muted">
                {canAssign && !order.assignee_id
                  ? w.assignToContinue
                  : w.nothingToDo}
              </p>
            ) : (
              <div className="flex flex-wrap gap-3">
                {steps.map(({ status, needs_note }, index) => {
                  const label = stepLabel(t, order.status, status);
                  const ends = status === "rejected" || status === "cancelled";
                  return (
                    <ConfirmButton
                      key={`${order.status}-${status}`}
                      label={label}
                      title={`${label}: WO-${order.number}`}
                      description={w.stepText(
                        w.statuses[order.status],
                        w.statuses[status],
                      )}
                      variant={index === 0 && !ends ? "primary" : "outline"}
                      danger={ends}
                      note={{
                        label: stepNoteLabel(t, order.status, status),
                        required: needs_note,
                      }}
                      action={changeStatus.bind(null, id, status)}
                    />
                  );
                })}
              </div>
            )}
          </Card>
          {requests.map((request) => (
            <Card key={request.id}>
              <CardHeader
                title={w.reportedBy}
                description={formatDateTime(t, request.created_at)}
              />
              <dl className="grid gap-3">
                <Fact label={w.reporterName}>
                  {request.reporter_name ?? w.notGiven}
                </Fact>
                {request.reporter_phone && (
                  <Fact label={w.phone}>
                    <a
                      href={`tel:${request.reporter_phone.replace(/[^+\d]/g, "")}`}
                      className="text-primary hover:underline"
                    >
                      {request.reporter_phone}
                    </a>
                  </Fact>
                )}
                {request.reporter_email && (
                  <Fact label={w.email}>
                    <a
                      href={`mailto:${encodeURIComponent(request.reporter_email)}`}
                      className="text-primary hover:underline"
                    >
                      {request.reporter_email}
                    </a>
                  </Fact>
                )}
                {request.description !== order.description && (
                  <Fact label={w.originalReport}>{request.description}</Fact>
                )}
              </dl>
            </Card>
          ))}
          {canAssign && (
            <Card>
              <CardHeader title={w.assign} />
              {people.length === 0 ? (
                <p className="text-muted">{w.noCandidates}</p>
              ) : (
                <AssignForm
                  id={id}
                  current={order.assignee_id ?? ""}
                  people={people.map(({ id, name, role }) => [
                    id,
                    `${name} (${t.roles[role] ?? role})`,
                  ])}
                />
              )}
            </Card>
          )}
        </div>
      </div>
    </>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-muted">{label}</dt>
      <dd className="mt-0.5 break-words">{children}</dd>
    </div>
  );
}

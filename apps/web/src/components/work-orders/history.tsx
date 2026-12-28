import { getTexts } from "@/lib/i18n/server";
import type { StaffTexts } from "@/lib/i18n/staff";
import type { WorkOrderEvent } from "@/lib/work-orders/queries";
import { formatDateTime } from "./format";

function describe(t: StaffTexts, event: WorkOrderEvent) {
  const { events, statuses } = t.workOrders;
  const status =
    event.from_status &&
    event.to_status &&
    event.from_status !== event.to_status
      ? `${statuses[event.from_status]} → ${statuses[event.to_status]}`
      : null;
  if (event.type === "created") {
    return event.to_status === "submitted" ? events.reported : events.added;
  }
  if (event.type === "changed") {
    return `${events.changed}: ${(event.changed_fields ?? [])
      .map((field) => events.fields[field] ?? field)
      .join(", ")}`;
  }
  if (event.type === "assigned") {
    return [
      event.assignee_id || !event.department_name
        ? events.assigned(event.assignee_name)
        : null,
      event.department_name && events.department(event.department_name),
      status,
    ]
      .filter(Boolean)
      .join(" · ");
  }
  if (event.type === "contractor") {
    return [t.contractors.event(event.contractor_name), status]
      .filter(Boolean)
      .join(" · ");
  }
  if (event.type === "team_added") return events.joined(event.assignee_name);
  if (event.type === "team_removed") return events.left(event.assignee_name);
  return status;
}

export async function History({
  events,
  isPlanned,
}: {
  events: WorkOrderEvent[];
  isPlanned: boolean;
}) {
  const t = await getTexts();
  const actor = (event: WorkOrderEvent) => {
    if (event.actor_name) return event.actor_name;
    // A maintenance plan does its first steps with nobody signed in.
    if (isPlanned && !event.actor_id) return t.maintenance.automatic;
    return event.type === "created"
      ? t.workOrders.resident
      : t.workOrders.unknownPerson;
  };
  return (
    <ol className="space-y-4">
      {events.map((event) => (
        <li key={event.id} className="border-l-2 border-line pl-4">
          <p className="font-medium">{describe(t, event)}</p>
          {event.note && (
            <p className="mt-1 break-words whitespace-pre-line">{event.note}</p>
          )}
          <p className="mt-0.5 text-xs text-muted">
            {actor(event)} ·{" "}
            <time dateTime={event.created_at}>
              {formatDateTime(t, event.created_at)}
            </time>
          </p>
        </li>
      ))}
    </ol>
  );
}

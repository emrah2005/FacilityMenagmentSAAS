import { z } from "zod";
import type { BadgeTone } from "@/components/ui/badge";
import { keysOf, optional, optionalText, text } from "@/lib/form-schemas";
import { staffTexts, type StaffTexts } from "@/lib/i18n/staff";

const keys = staffTexts("en").workOrders;

export const categorySchema = keysOf(keys.categories);
export const prioritySchema = keysOf(keys.priorities);
export const statusSchema = keysOf(keys.statuses);

export type Category = z.infer<typeof categorySchema>;
export type Priority = z.infer<typeof prioritySchema>;
export type Status = z.infer<typeof statusSchema>;

export const priorityTones: Record<Priority, BadgeTone> = {
  critical: "danger",
  high: "warning",
  normal: "info",
  low: "neutral",
};

export const statusTones: Record<Status, BadgeTone> = {
  new: "neutral",
  submitted: "neutral",
  under_review: "info",
  awaiting_approval: "warning",
  approved: "info",
  assigned: "info",
  in_progress: "progress",
  waiting_for_contractor: "warning",
  waiting_for_parts: "warning",
  waiting_for_resident: "warning",
  resolved: "success",
  closed: "neutral",
  reopened: "warning",
  rejected: "danger",
  cancelled: "neutral",
};

export const isFinal = (status: Status) =>
  ["closed", "rejected", "cancelled"].includes(status);

// What a step is called on its button. Which steps exist is decided by the database.
export function stepLabel(t: StaffTexts, from: Status, to: Status) {
  const { steps, startReview, sendNow, startWork } = t.workOrders;
  if (to === "under_review" && (from === "new" || from === "submitted")) {
    return startReview;
  }
  if (to === "assigned" && from === "under_review") return sendNow;
  if (to === "in_progress" && from === "assigned") return startWork;
  return steps[to];
}

export function stepNoteLabel(t: StaffTexts, from: Status, to: Status) {
  const { notes } = t.workOrders;
  if (to === "resolved") return notes.done;
  if (to === "assigned" && from === "under_review") return notes.urgent;
  if (["rejected", "cancelled", "reopened"].includes(to)) return notes.reason;
  if (to === "waiting_for_resident") return notes.question;
  if (to === "awaiting_approval") return notes.approval;
  return notes.other;
}

export function spaceName(
  t: StaffTexts,
  space: {
    kind: "floor" | "unit" | "common_area";
    label: string | null;
    level: number | null;
  },
) {
  if (space.kind === "floor") return t.floors.name(space.level ?? 0);
  return space.kind === "unit"
    ? t.units.name(space.label ?? "")
    : (space.label ?? "");
}

// "" is the whole property, "building" a building, "building:space" a place inside it.
export const location = (t: StaffTexts) =>
  z
    .string()
    .trim()
    .transform((value, context) => {
      const parts = value ? value.split(":") : [];
      if (
        parts.length > 2 ||
        parts.some((part) => !z.uuid().safeParse(part).success)
      ) {
        context.addIssue({
          code: "custom",
          message: t.workOrders.errors.place,
        });
        return z.NEVER;
      }
      return { building_id: parts[0] ?? null, space_id: parts[1] ?? null };
    });

export const workOrderSchema = (t: StaffTexts) =>
  z.object({
    title: text(t, 3, 160, t.workOrders.errors.title),
    category: categorySchema,
    priority: prioritySchema,
    location: location(t),
    asset: optional(z.uuid(t.workOrders.errors.place)),
    dueOn: optional(z.iso.date(t.workOrders.errors.date)),
    description: optionalText(t, 5000),
  });

export const assignSchema = (t: StaffTexts) =>
  z
    .object({
      department: optional(z.uuid()),
      member: optional(z.uuid()),
      // The people who help. The list is complete: whoever is missing leaves the team.
      team: z.array(z.uuid()).max(50),
      reason: optionalText(t, 2000),
    })
    .refine(({ department, member }) => department || member, {
      error: t.workOrders.errors.choose,
    });
export const commentSchema = (t: StaffTexts) =>
  z.object({
    body: text(t, 1, 2000, t.workOrders.errors.message),
    visibility: keysOf(keys.visibilities),
  });
export const noteSchema = z.string().trim().max(2000);

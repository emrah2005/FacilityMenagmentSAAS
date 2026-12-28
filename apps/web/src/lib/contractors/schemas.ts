import { z } from "zod";
import type { BadgeTone } from "@/components/ui/badge";
import { keysOf, optional, optionalText, text } from "@/lib/form-schemas";
import { staffTexts, type StaffTexts } from "@/lib/i18n/staff";

const keys = staffTexts("en").contractors;

export const specialtySchema = keysOf(keys.specialties);
export const contractStateSchema = keysOf(keys.contractStates);

export const contractTones: Record<
  z.infer<typeof contractStateSchema>,
  BadgeTone
> = {
  none: "neutral",
  upcoming: "info",
  active: "success",
  expiring: "warning",
  expired: "danger",
};

const longText = (t: StaffTexts, min: number, max: number, message: string) =>
  optionalText(t, max).refine(
    (value) => value === null || value.length >= min,
    message,
  );

export const contractorSchema = (t: StaffTexts) => {
  const { errors } = t.contractors;
  return z
    .object({
      name: text(t, 2, 160, errors.name),
      contactName: longText(t, 2, 120, errors.contactName),
      phone: optional(
        z
          .string()
          .trim()
          .regex(/^[+\d][\d\s()/.-]{4,39}$/, errors.phone),
      ),
      email: optional(
        z
          .string()
          .trim()
          .max(254, t.errors.tooLong(254))
          .pipe(z.email(errors.email)),
      ),
      address: longText(t, 3, 240, errors.address),
      specialties: z.array(specialtySchema),
      startsOn: optional(z.iso.date(errors.date)),
      endsOn: optional(z.iso.date(errors.date)),
      notes: optionalText(t, 2000),
    })
    .refine(
      ({ startsOn, endsOn }) => !startsOn || !endsOn || startsOn <= endsOn,
      { path: ["endsOn"], message: errors.dateOrder },
    );
};

// Taking work away from a contractor needs a reason.
export const contractorChoiceSchema = (t: StaffTexts) =>
  z.object({
    contractor: optional(z.uuid()),
    reason: optionalText(t, 2000),
  });

export const expenseSchema = (t: StaffTexts) => {
  const { errors } = t.expenses;
  return z.object({
    // The contractor of a work order, or the property of any other cost.
    who: z.uuid(t.errors.check),
    description: text(t, 2, 300, errors.text),
    // Kept as text, so that no cent is lost on the way to the database. "1.250" is
    // refused, because it could mean 1250 or 1.25.
    amount: z
      .string()
      .trim()
      .regex(/^\d{1,10}([.,]\d{1,2})?$/, errors.amount)
      .transform((value) => value.replace(",", "."))
      .refine((value) => Number(value) > 0, errors.amount),
    spentOn: z.iso.date(errors.date),
    invoice: optionalText(t, 60),
  });
};

import { z } from "zod";
import { keysOf, optional, optionalText, text } from "@/lib/form-schemas";
import { staffTexts, type StaffTexts } from "@/lib/i18n/staff";

const keys = staffTexts("en").employees;

const skillList = (t: StaffTexts) =>
  z
    .string()
    .transform((value) => [
      ...new Set(
        value
          .split(/[,;\n]/)
          .map((skill) => skill.trim())
          .filter(Boolean),
      ),
    ])
    .refine(
      (skills) =>
        skills.length <= 20 && skills.every((skill) => skill.length <= 60),
      t.employees.errors.skills,
    );

export const employeeSchema = (t: StaffTexts, severalDepartments = true) =>
  z.object({
    name: text(t, 2, 120, t.employees.errors.name),
    email: optional(
      z
        .string()
        .trim()
        .max(254, t.errors.tooLong(254))
        .pipe(z.email(t.employees.errors.email)),
    ),
    phone: optional(
      z
        .string()
        .trim()
        .regex(/^[+\d][\d\s()/.-]{4,39}$/, t.employees.errors.phone),
    ),
    jobTitle: optionalText(t, 80).refine(
      (value) => value === null || value.length >= 2,
      t.employees.errors.jobTitle,
    ),
    skills: skillList(t),
    availability: optional(keysOf(keys.availabilities)),
    departments: z
      .array(z.uuid())
      .max(severalDepartments ? 100 : 1, t.employees.errors.oneDepartment),
  });

export const accessSchema = (t: StaffTexts) =>
  z
    .object({
      role: z.uuid(),
      scope: keysOf(keys.scopes),
      properties: z.array(z.uuid()),
    })
    .refine(
      ({ scope, properties }) => scope === "all" || properties.length > 0,
      { path: ["properties"], message: t.employees.errors.properties },
    );

export const absenceSchema = (t: StaffTexts) =>
  z
    .object({
      from: z.iso.date(t.employees.errors.date),
      to: z.iso.date(t.employees.errors.date),
    })
    .refine(({ from, to }) => from <= to, {
      path: ["to"],
      message: t.employees.errors.dateOrder,
    });

export const departmentSchema = (t: StaffTexts) =>
  z.object({ name: text(t, 2, 80, t.departments.errors.name) });

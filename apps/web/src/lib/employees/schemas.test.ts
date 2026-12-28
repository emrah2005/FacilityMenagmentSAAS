import { describe, expect, it } from "vitest";
import { staffTexts } from "@/lib/i18n/staff";
import { absenceSchema, accessSchema, employeeSchema } from "./schemas";

const t = staffTexts("en");
const id = "6f1c1f6e-6a49-4d2b-9a53-0d2f0c6f2b11";
const other = "0c8a1a53-5b0e-4a7e-8f0b-3f4c2f8f9a22";
const person = {
  name: " Tea Test ",
  email: "",
  phone: "",
  jobTitle: "",
  skills: "",
  availability: "",
  departments: [],
};

describe("employee", () => {
  it("needs only a name, and never guesses availability", () => {
    expect(employeeSchema(t).parse(person)).toEqual({
      name: "Tea Test",
      email: null,
      phone: null,
      jobTitle: null,
      skills: [],
      availability: null,
      departments: [],
    });
  });

  it("reads skills separated by commas", () => {
    const { skills } = employeeSchema(t).parse({
      ...person,
      skills: "лифтови, заварување,, лифтови",
    });
    expect(skills).toEqual(["лифтови", "заварување"]);
  });

  it("refuses a wrong email address and phone number", () => {
    const wrong = { ...person, email: "tea@", phone: "abc" };
    const { error } = employeeSchema(t).safeParse(wrong);
    expect(error?.issues.map(({ path }) => path[0])).toEqual([
      "email",
      "phone",
    ]);
  });

  it("allows one department when the company chose that", () => {
    const both = { ...person, departments: [id, other] };
    expect(employeeSchema(t).safeParse(both).success).toBe(true);
    expect(employeeSchema(t, false).safeParse(both).success).toBe(false);
  });
});

it("asks for a property when access is limited", () => {
  const access = { role: id, properties: [] };
  const schema = accessSchema(t);
  expect(schema.safeParse({ ...access, scope: "all" }).success).toBe(true);
  expect(schema.safeParse({ ...access, scope: "assigned" }).success).toBe(
    false,
  );
});

it("refuses an absence that ends before it starts", () => {
  const schema = absenceSchema(t);
  const day = "2027-01-02";
  expect(schema.safeParse({ from: day, to: day }).success).toBe(true);
  expect(schema.safeParse({ from: day, to: "2027-01-01" }).success).toBe(false);
});

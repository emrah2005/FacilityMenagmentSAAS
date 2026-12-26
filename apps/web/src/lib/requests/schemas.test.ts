import { describe, expect, it } from "vitest";
import { residentTexts } from "../i18n/resident";
import { requestSchema } from "./schemas";

const valid = {
  description: "Лифтот не работи",
  category: "elevator",
  name: "",
  email: "",
  phone: "",
};

describe("requestSchema", () => {
  const schema = requestSchema(residentTexts("mk"));

  it("accepts a report without contact details", () => {
    expect(schema.parse(valid)).toMatchObject({ email: null, phone: null });
  });

  it("explains mistakes in the chosen language", () => {
    const result = schema.safeParse({
      ...valid,
      description: "  a  ",
      email: "mira",
      phone: "abc",
    });
    const messages = result.error?.issues.map(({ message }) => message);
    const { errors } = residentTexts("mk");
    expect(messages).toEqual([errors.problem, errors.email, errors.phone]);
  });

  it("refuses an unknown category", () => {
    expect(schema.safeParse({ ...valid, category: "x" }).success).toBe(false);
  });
});

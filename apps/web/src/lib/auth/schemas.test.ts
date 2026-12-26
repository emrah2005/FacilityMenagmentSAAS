import { describe, expect, it } from "vitest";
import { staffTexts } from "../i18n/staff";
import { createCompanySchema, resetPasswordSchema } from "./schemas";

const t = staffTexts("mk");

describe("resetPasswordSchema", () => {
  const check = (password: string, confirmation = password) =>
    resetPasswordSchema(t).safeParse({ password, confirmation }).success;

  it("needs ten characters and a matching repeat", () => {
    expect(check("ten-chars!")).toBe(true);
    expect(check("nine-char")).toBe(false);
    expect(check("ten-chars!", "ten-chars?")).toBe(false);
  });
});

describe("createCompanySchema", () => {
  it("removes outer spaces and refuses empty names", () => {
    expect(
      createCompanySchema(t).parse({ ownerName: " Ana ", companyName: " A1 " }),
    ).toEqual({ ownerName: "Ana", companyName: "A1" });
    expect(
      createCompanySchema(t).safeParse({ ownerName: "Ana", companyName: "   " })
        .success,
    ).toBe(false);
  });
});

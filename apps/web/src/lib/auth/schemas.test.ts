import { describe, expect, it } from "vitest";
import { createCompanySchema, resetPasswordSchema } from "./schemas";

describe("resetPasswordSchema", () => {
  const check = (password: string, confirmation = password) =>
    resetPasswordSchema.safeParse({ password, confirmation }).success;

  it("needs ten characters and a matching repeat", () => {
    expect(check("ten-chars!")).toBe(true);
    expect(check("nine-char")).toBe(false);
    expect(check("ten-chars!", "ten-chars?")).toBe(false);
  });
});

describe("createCompanySchema", () => {
  it("removes outer spaces and refuses empty names", () => {
    expect(
      createCompanySchema.parse({ ownerName: " Ana ", companyName: " A1 " }),
    ).toEqual({ ownerName: "Ana", companyName: "A1" });
    expect(
      createCompanySchema.safeParse({ ownerName: "Ana", companyName: "   " })
        .success,
    ).toBe(false);
  });
});

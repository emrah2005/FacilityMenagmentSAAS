import { describe, expect, it } from "vitest";
import { staffTexts } from "../i18n/staff";
import {
  addUnitsSchema,
  createPropertySchema,
  editUnitSchema,
  floorSchema,
  unitLabels,
} from "./schemas";

const t = staffTexts("mk");
const property = {
  name: " Парк ",
  type: "residential",
  address: "Partizanska 10",
  city: "Skopje",
  postalCode: "",
  country: "MK",
  description: "",
  oneBuilding: "yes",
  floors: "5",
};

describe("property input", () => {
  it("trims text and stores empty fields as null", () => {
    expect(createPropertySchema(t).parse(property)).toMatchObject({
      name: "Парк",
      postalCode: null,
      floors: 5,
    });
  });

  it.each([
    { type: "castle" },
    { floors: "" },
    { floors: "2.5" },
    { name: " " },
  ])("refuses %o", (change) => {
    expect(
      createPropertySchema(t).safeParse({ ...property, ...change }).success,
    ).toBe(false);
  });
});

describe("units", () => {
  const range = (first: string, last: string) => ({
    first,
    last,
    floorId: "",
    unitType: "apartment",
  });

  it("turns a range into labels", () => {
    expect(unitLabels(addUnitsSchema(t).parse(range("9", "11")))).toEqual([
      "9",
      "10",
      "11",
    ]);
    expect(unitLabels(addUnitsSchema(t).parse(range("12A", "")))).toEqual([
      "12A",
    ]);
  });

  it.each([
    ["5", "2"],
    ["1", "201"],
    ["1A", "3"],
  ])("refuses the range %s to %s", (first, last) => {
    expect(addUnitsSchema(t).safeParse(range(first, last)).success).toBe(false);
  });

  it("accepts a decimal comma and refuses zero", () => {
    const unit = { label: "1", floorId: "", unitType: "garage", notes: "" };
    expect(
      editUnitSchema(t).parse({ ...unit, floorArea: "54,5" }).floorArea,
    ).toBe(54.5);
    expect(editUnitSchema(t).parse({ ...unit, floorArea: "" }).floorArea).toBe(
      null,
    );
    expect(
      editUnitSchema(t).safeParse({ ...unit, floorArea: "0" }).success,
    ).toBe(false);
  });
});

it("limits floor numbers", () => {
  expect(floorSchema(t).safeParse({ level: "-21" }).success).toBe(false);
});

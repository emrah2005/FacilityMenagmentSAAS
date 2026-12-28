import { expect, it } from "vitest";
import { staffTexts } from "@/lib/i18n/staff";
import { assetTarget, planSchema } from "./schemas";

const id = "6f1c1f5e-6a5e-4a7e-9d49-0c0f3c0d9b11";
const plan = {
  title: "Преглед на лифт",
  target: "",
  category: "elevator",
  priority: "normal",
  every: "monthly",
  firstDueOn: "2027-01-31",
  daysAhead: "0",
  department: "",
  person: "",
  contractor: "",
  instructions: "",
};
const parse = (changes: Partial<typeof plan>) =>
  planSchema(staffTexts("mk")).safeParse({ ...plan, ...changes });

it("reads equipment and places from one list", () => {
  expect(parse({ target: assetTarget(id) }).data?.target).toEqual({
    asset_id: id,
    building_id: null,
    space_id: null,
  });
  expect(parse({ target: `${id}:${id}` }).data?.target).toEqual({
    asset_id: null,
    building_id: id,
    space_id: id,
  });
  expect(parse({ target: "" }).data?.target).toEqual({
    asset_id: null,
    building_id: null,
    space_id: null,
  });
  expect(parse({ target: "asset:" }).success).toBe(false);
  expect(parse({ target: "asset:1" }).success).toBe(false);
});

it("does not create work before the previous date", () => {
  const allows = (every: string, daysAhead: string) =>
    parse({ every, daysAhead }).success;
  expect(allows("daily", "0")).toBe(true);
  expect(allows("daily", "1")).toBe(false);
  expect(allows("weekly", "6")).toBe(true);
  expect(allows("weekly", "7")).toBe(false);
  expect(allows("monthly", "27")).toBe(true);
  expect(allows("monthly", "28")).toBe(false);
  expect(allows("yearly", "60")).toBe(true);
  expect(allows("yearly", "61")).toBe(false);
  expect(allows("yearly", "-1")).toBe(false);
});

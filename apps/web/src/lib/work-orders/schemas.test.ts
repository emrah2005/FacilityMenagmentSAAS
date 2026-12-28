import { describe, expect, it } from "vitest";
import { staffTexts } from "../i18n/staff";
import { stepLabel, workOrderSchema } from "./schemas";

const t = staffTexts("en");
const building = "3f2b8c1e-5d4a-4b6c-8e7f-9a0b1c2d3e4f";
const space = "7c9e6679-7425-40de-944b-e07fc1f90ae7";
const order = {
  title: " Лифтот не работи ",
  category: "elevator",
  priority: "high",
  location: "",
  asset: "",
  dueOn: "",
  description: "",
};
const place = (location: string) =>
  workOrderSchema(t).safeParse({ ...order, location });

describe("work order input", () => {
  it("trims text and stores empty fields as null", () => {
    expect(workOrderSchema(t).parse(order)).toEqual({
      title: "Лифтот не работи",
      category: "elevator",
      priority: "high",
      location: { building_id: null, space_id: null },
      asset: null,
      dueOn: null,
      description: null,
    });
  });

  it("reads a building, or a place inside it", () => {
    expect(place(building).data?.location).toEqual({
      building_id: building,
      space_id: null,
    });
    expect(place(`${building}:${space}`).data?.location).toEqual({
      building_id: building,
      space_id: space,
    });
  });

  it("refuses broken places and dates", () => {
    expect(place(`:${space}`).success).toBe(false);
    expect(place("somewhere").success).toBe(false);
    expect(place(`${building}:${space}:${space}`).success).toBe(false);
    expect(
      workOrderSchema(t).safeParse({ ...order, dueOn: "2026-02-30" }).success,
    ).toBe(false);
  });
});

describe("step names", () => {
  it("tells a first review from a second one", () => {
    expect(stepLabel(t, "new", "under_review")).toBe("Start review");
    expect(stepLabel(t, "reopened", "under_review")).toBe("Back to review");
  });
});

import { expect, it } from "vitest";
import { staffTexts } from "./i18n/staff";
import { createBuildingSchema, editUnitSchema } from "./properties/schemas";
import { workOrderSchema } from "./work-orders/schemas";

const t = staffTexts("mk");
const messages = (result: {
  error?: { issues: { path: PropertyKey[]; message: string }[] };
}) =>
  Object.fromEntries(
    (result.error?.issues ?? []).map(({ path, message }) => [path[0], message]),
  );

it("explains a wrong value in an optional field in the chosen language", () => {
  expect(
    messages(editUnitSchema(t).safeParse({ floorArea: "abc" })).floorArea,
  ).toBe(t.units.errors.area);
  expect(
    messages(editUnitSchema(t).safeParse({ floorArea: "0" })).floorArea,
  ).toBe(t.units.errors.areaZero);
  expect(
    messages(createBuildingSchema(t).safeParse({ constructionYear: "19" }))
      .constructionYear,
  ).toMatch(/^Внесете цел број од 1000/);
  expect(messages(workOrderSchema(t).safeParse({ dueOn: "soon" })).dueOn).toBe(
    t.workOrders.errors.date,
  );
});

import { describe, expect, it } from "vitest";
import { filterProperties, type Property } from "./filter";

const base: Property = {
  id: "1",
  name: "Парк Резиденс",
  address: "Partizanska 10, Skopje",
  type: "residential",
  status: "active",
  buildings: 1,
  units: 10,
  occupiedUnits: 5,
  openRequests: 0,
};
const office: Property = {
  ...base,
  id: "2",
  name: "Office Centre",
  type: "commercial",
  status: "attention",
};
const ids = (filter: Partial<Parameters<typeof filterProperties>[1]>) =>
  filterProperties([base, office], {
    search: "",
    type: "",
    status: "",
    ...filter,
  }).map((property) => property.id);

describe("filterProperties", () => {
  it("shows everything without a filter", () => {
    expect(ids({ search: "  " })).toEqual(["1", "2"]);
  });

  it("finds Cyrillic names in any letter case and word order", () => {
    expect(ids({ search: "резиденс ПАРК" })).toEqual(["1"]);
  });

  it("searches name and address together", () => {
    expect(ids({ search: "office skopje" })).toEqual(["2"]);
  });

  it("combines type and status", () => {
    expect(ids({ type: "commercial", status: "attention" })).toEqual(["2"]);
    expect(ids({ type: "commercial", status: "active" })).toEqual([]);
  });
});

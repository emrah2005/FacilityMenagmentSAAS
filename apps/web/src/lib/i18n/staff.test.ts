import { describe, expect, it } from "vitest";
import { staffTexts } from "./staff";

const mk = staffTexts("mk");
const en = staffTexts("en");

// Every text with its place in the dictionary. Texts with values are filled with 2.
function list(value: unknown, path = ""): [string, string][] {
  if (typeof value === "string") return [[path, value]];
  if (typeof value === "function") return [[path, String(value(2, 2))]];
  return Object.entries(value as object).flatMap(([key, item]) =>
    list(item, `${path}.${key}`),
  );
}

describe("Macedonian staff texts", () => {
  it("are written in Cyrillic", () => {
    const latin = list(mk)
      .filter(([path]) => path !== ".locale")
      .filter(([, text]) => /[a-z]{2}/i.test(text.replace(/QR/g, "")));
    expect(latin).toEqual([]);
  });

  it("use the singular for 1 and 21, but not for 11", () => {
    expect([1, 2, 11, 21].map(mk.properties.count)).toEqual([
      "1 имот",
      "2 имоти",
      "11 имоти",
      "21 имот",
    ]);
  });

  it("name the confirmation messages like the English ones", () => {
    expect(Object.keys(mk.saved)).toEqual(Object.keys(en.saved));
    expect(Object.keys(mk.workOrders.events.fields)).toEqual(
      Object.keys(en.workOrders.events.fields),
    );
  });
});

it("names floors", () => {
  expect([-1, 0, 3].map(en.floors.name)).toEqual([
    "Basement 1",
    "Ground floor",
    "Floor 3",
  ]);
});

import { describe, expect, it } from "vitest";
import { cleanJpeg } from "./jpeg";

const part = (kind: number, text: string) => [
  0xff,
  kind,
  0,
  text.length + 2,
  ...Buffer.from(text),
];
const start = [0xff, 0xd8];
const picture = [...part(0xda, "scan"), 1, 2, 0xff, 0, 3, 0xff, 0xd9];
const clean = (...bytes: number[]) => cleanJpeg(new Uint8Array(bytes));

describe("cleanJpeg", () => {
  it("removes hidden details and keeps the picture", () => {
    expect(
      clean(
        ...start,
        ...part(0xe0, "JFIF"),
        ...part(0xe1, "Exif GPS"),
        ...part(0xfe, "comment"),
        ...part(0xdb, "table"),
        ...picture,
      ),
    ).toEqual(
      new Uint8Array([
        ...start,
        ...part(0xe0, "JFIF"),
        ...part(0xdb, "table"),
        ...picture,
      ]),
    );
  });

  it("removes everything after the picture", () => {
    expect(clean(...start, ...picture, ...start, ...part(0xe1, "GPS"))).toEqual(
      new Uint8Array([...start, ...picture]),
    );
  });

  it("refuses other and broken files", () => {
    expect(clean()).toBeNull();
    expect(clean(...Buffer.from("<script>alert(1)</script>"))).toBeNull();
    expect(clean(...start)).toBeNull();
    expect(clean(...start, 0xff, 0xe1, 0xff, 0xff, 1)).toBeNull();
    expect(clean(...start, 0xff, 0xdb, 0, 0, 0)).toBeNull();
    expect(clean(...start, ...picture.slice(0, -2))).toBeNull();
  });
});

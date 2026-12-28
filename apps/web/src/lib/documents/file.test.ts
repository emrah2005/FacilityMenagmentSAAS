import { expect, it } from "vitest";
import { readDocument } from "./file";
import { MAX_DOCUMENT_BYTES } from "./schemas";

const bytes = (text: string) => new TextEncoder().encode(text);

it("accepts a PDF by its content", () => {
  expect(readDocument(bytes("%PDF-1.7\n…"))?.type).toBe("application/pdf");
});

it("refuses other content, whatever it is called", () => {
  expect(readDocument(bytes("<script>alert(1)</script>"))).toBeNull();
  expect(readDocument(bytes(" %PDF-1.7"))).toBeNull();
  expect(readDocument(bytes(""))).toBeNull();
});

it("refuses a PDF that is too large", () => {
  const large = new Uint8Array(MAX_DOCUMENT_BYTES + 1);
  large.set(bytes("%PDF-"));
  expect(readDocument(large)).toBeNull();
  expect(readDocument(large.slice(0, MAX_DOCUMENT_BYTES))).not.toBeNull();
});

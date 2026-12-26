import { describe, expect, it } from "vitest";
import { isLocalAddress } from "./schemas";

describe("isLocalAddress", () => {
  it("knows addresses that residents cannot open", () => {
    for (const origin of [
      "http://localhost:3000",
      "http://192.168.1.12:3000",
      "http://172.20.0.1",
    ]) {
      expect(isLocalAddress(origin), origin).toBe(true);
    }
    expect(isLocalAddress("https://app.example.com")).toBe(false);
    expect(isLocalAddress("https://172.example.com")).toBe(false);
  });
});

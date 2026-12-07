import { describe, expect, it } from "vitest";
import { commissionRangeFor } from "./commission-periods";

describe("commission report ranges (UTC+3)", () => {
  it("day starts at local midnight", () => {
    const r = commissionRangeFor("day", new Date("2026-12-07T22:30:00Z"));
    expect(r).toEqual({ from: "2026-12-07T21:00:00.000Z", to: "2026-12-08T21:00:00.000Z" });
  });
  it("week starts Monday", () => {
    const r = commissionRangeFor("week", new Date("2026-12-10T10:00:00Z"));
    expect(r.from).toBe("2026-12-06T21:00:00.000Z");
  });
  it("all has no bounds", () => {
    expect(commissionRangeFor("all", new Date())).toEqual({});
  });
});

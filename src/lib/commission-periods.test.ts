import { describe, test } from "node:test";
import { deepEqual, equal } from "node:assert/strict";
import { commissionRangeFor } from "./commission-periods";

describe("commission report ranges (UTC+3)", () => {
  test("day starts at local midnight", () => {
    const r = commissionRangeFor("day", new Date("2026-12-07T22:30:00Z"));
    deepEqual(r, { from: "2026-12-07T21:00:00.000Z", to: "2026-12-08T21:00:00.000Z" });
  });
  test("week starts Monday", () => {
    equal(commissionRangeFor("week", new Date("2026-12-10T10:00:00Z")).from, "2026-12-06T21:00:00.000Z");
  });
  test("all has no bounds", () => {
    deepEqual(commissionRangeFor("all", new Date()), {});
  });
});

import { expect, test } from "bun:test";
import { deletionIdentityMatches } from "./deletion-request-policy.ts";
test("owner request must verify the current account, not another valid account", () => { expect(deletionIdentityMatches({ status: "ok", email: "owner@example.test" }, "owner@example.test")).toBe(true); expect(deletionIdentityMatches({ status: "ok", email: "other@example.test" }, "owner@example.test")).toBe(false); });
test("wrong password and locked accounts cannot verify a deletion request", () => { for (const status of ["invalid", "locked", "wrong_role"]) expect(deletionIdentityMatches({ status, email: "owner@example.test" }, "owner@example.test")).toBe(false); });

import { test } from "node:test";
import { deepEqual } from "node:assert/strict";
import { parseSuperadminSearch } from "./backup-navigation";

test("backup creation shortcut opens the backup section", () => {
  deepEqual(parseSuperadminSearch({ backupAction: "create" }), { section: "backups", backupAction: "create" });
});
test("restore shortcut opens the backup section without running a restore", () => {
  deepEqual(parseSuperadminSearch({ backupAction: "restore" }), { section: "backups", backupAction: "restore" });
});
test("invalid navigation values fall back safely", () => {
  deepEqual(parseSuperadminSearch({ section: "unknown", backupAction: "wipe" }), { section: "networks", backupAction: undefined });
  deepEqual(parseSuperadminSearch({ section: "backups" }), { section: "backups", backupAction: undefined });
});
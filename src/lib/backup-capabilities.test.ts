import { describe, test } from "node:test";
import { throws, doesNotThrow, equal } from "node:assert/strict";
import { assertBackupAdministrator, BACKUP_CAPABILITIES } from "./backup-capabilities";

describe("full backup boundaries", () => {
  test("only the main administrator can use backup management", () => {
    throws(() => assertBackupAdministrator(false));
    doesNotThrow(() => assertBackupAdministrator(true));
  });
  test("production restore is unavailable during development", () => {
    equal(BACKUP_CAPABILITIES.productionRestoreEnabled, false);
    equal(BACKUP_CAPABILITIES.nativeRestore, false);
  });
  test("does not claim database exports include Storage files", () => {
    equal(BACKUP_CAPABILITIES.exportIncludesAuth, true);
    equal(BACKUP_CAPABILITIES.exportIncludesStorage, false);
    equal(BACKUP_CAPABILITIES.dailySnapshotIncludesStorage, false);
  });
});
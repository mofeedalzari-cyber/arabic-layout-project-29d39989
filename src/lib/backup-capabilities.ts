/** Provider-supported operations, not an inventory or proof of a backup. */
export const BACKUP_CAPABILITIES = {
  nativeInventory: false,
  nativeExport: false,
  nativeRestore: false,
  customScheduling: false,
  remoteStorage: false,
  auditWrites: false,
  dailySnapshotIncludesStorage: false,
  exportIncludesAuth: true,
  exportIncludesStorage: false,
  productionRestoreEnabled: false,
} as const;

export function assertBackupAdministrator(isSuperadmin: boolean): void {
  if (!isSuperadmin) throw new Error("هذه الوظيفة لمدير التطبيق الرئيسي فقط");
}
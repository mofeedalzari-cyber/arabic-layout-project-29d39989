export type BackupAction = "create" | "restore";
export type SuperadminSection = "networks" | "agents" | "packages" | "cards" | "backups";

export function parseSuperadminSearch(search: Record<string, unknown>): {
  section?: SuperadminSection;
  backupAction?: BackupAction | undefined;
} {
  const action = search['backupAction'];
  const backupAction = action === "create" || action === "restore" ? action : undefined;
  const section = search['section'];
  return {
    section: backupAction ? "backups" : section === "agents" || section === "packages" || section === "cards" || section === "backups" ? section : "networks",
    backupAction,
  };
}
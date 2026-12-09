import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertBackupAdministrator, BACKUP_CAPABILITIES } from "./backup-capabilities";

export const getBackupCapabilities = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "superadmin",
    });
    if (error) throw new Error("تعذر التحقق من صلاحيات مدير التطبيق");
    assertBackupAdministrator(data === true);
    return BACKUP_CAPABILITIES;
  });
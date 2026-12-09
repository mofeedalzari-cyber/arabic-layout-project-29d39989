import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { deletionIdentityMatches } from "./deletion-request-policy";

// Read-only account inspection; password verification reuses the atomic login guard.
// This opens a support request; it never deletes records or transfers ownership itself.
export const verifyOwnerDeletionRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ password: z.string().min(1).max(128) }).parse(input))
  .handler(async ({ data, context }) => {
    const admin = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
    const superadmin = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "superadmin" });
    if (admin.error || superadmin.error || (!admin.data && !superadmin.data)) return { ok: false, error: "غير مسموح لهذا الحساب" };
    const profile = await context.supabase.from("profiles").select("username").eq("id", context.userId).single();
    const user = await context.supabase.auth.getUser();
    if (profile.error || !profile.data.username || user.error || user.data.user.id !== context.userId) return { ok: false, error: "تعذر التحقق من الحساب" };
    const verdict = await context.supabase.rpc("login_attempt", { _identifier: profile.data.username, _password: data.password, _account_type: "admin" });
    if (verdict.error || !deletionIdentityMatches(verdict.data, user.data.user.email)) return { ok: false, error: "تعذر التحقق من كلمة المرور؛ تحقق منها وحاول لاحقًا" };
    return { ok: true, error: "" };
  });

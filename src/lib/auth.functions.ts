import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";

function usernameToEmail(u: string) {
  return `${u
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, "")}@wificards.local`;
}

function createServerPublishableClient() {
  const url = process.env["SUPABASE_URL"] ?? process.env["VITE_SUPABASE_URL"] ?? "";
  const key =
    process.env["SUPABASE_PUBLISHABLE_KEY"] ?? process.env["VITE_SUPABASE_PUBLISHABLE_KEY"] ?? "";
  if (!url || !key) {
    throw new Error("إعدادات المصادقة غير مكتملة");
  }
  const customFetch: typeof fetch | undefined = key.startsWith("sb_")
    ? (input, init) => {
        const headers = new Headers(init?.headers);
        if (headers.get("Authorization") === `Bearer ${key}`) {
          headers.delete("Authorization");
        }
        headers.set("apikey", key);
        return fetch(input, { ...init, headers });
      }
    : undefined;

  return createClient<Database>(url, key, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    ...(customFetch ? { global: { fetch: customFetch } } : {}),
  });
}

export const signInWithPhoneOrUsername = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) =>
    z
      .object({
        identifier: z.string().trim().min(1).max(60),
        password: z.string().min(1).max(128),
        accountType: z.enum(["agent", "admin"]),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    // External hosts do not have Lovable's managed service role secret.
    // Call only the dedicated login function on the configured project's API origin.
    if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
      const url = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL;
      const key = process.env.SUPABASE_PUBLISHABLE_KEY ?? process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
      const unavailable = { ok: false as const, error: "خدمة تسجيل الدخول غير متاحة مؤقتًا، أعد المحاولة" };
      if (!url || !key) return unavailable;
      try {
        const endpoint = new URL("/functions/v1/karti-login", url);
        if (endpoint.protocol !== "https:") return unavailable;
        const headers: Record<string, string> = { "Content-Type": "application/json", apikey: key };
        if (!key.startsWith("sb_")) headers.Authorization = `Bearer ${key}`;
        const response = await fetch(endpoint, {
          method: "POST", headers, body: JSON.stringify(data),
          redirect: "error", cache: "no-store", signal: AbortSignal.timeout(15000),
        });
        if (!response.ok) return unavailable;
        const result = z.discriminatedUnion("ok", [
          z.object({ ok: z.literal(true), access_token: z.string().min(1), refresh_token: z.string().min(1) }),
          z.object({ ok: z.literal(false), error: z.string().max(300) }),
        ]).safeParse(await response.json());
        return result.success ? result.data : unavailable;
      } catch {
        return unavailable;
      }
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const identifier = data.identifier.trim();
    const digits = identifier.replace(/\D/g, "");

    if (digits) {
      const { data: lock } = await (supabaseAdmin.rpc as any)("login_guard_check", {
        _phone: digits,
      });
      const secs = typeof lock === "number" ? lock : 0;
      if (secs > 0) {
        return {
          ok: false as const,
          error: `تم إيقاف المحاولات مؤقتًا بسبب محاولات دخول خاطئة. أعد المحاولة بعد ${Math.ceil(secs / 60)} دقيقة`,
        };
      }
    }

    const recordFailure = async (message: string) => {
      if (digits) {
        await (supabaseAdmin.rpc as any)("login_guard_record", { _phone: digits, _ok: false });
      }
      return { ok: false as const, error: message };
    };

    let loginName: string | null = null;
    if (digits) {
      const { data: resolved, error: lookupError } = await (supabaseAdmin.rpc as any)(
        "username_from_phone",
        { _phone: digits },
      );
      if (lookupError) {
        console.error("[auth] username_from_phone failed:", lookupError.message);
        return { ok: false as const, error: "تعذر تسجيل الدخول، أعد المحاولة" };
      }
      loginName = typeof resolved === "string" && resolved ? resolved : null;
    } else if (/^[a-zA-Z0-9._-]{3,30}$/.test(identifier)) {
      loginName = identifier;
    }

    if (!loginName) {
      return recordFailure("رقم الجوال أو كلمة المرور غير صحيحة");
    }

    const authClient = createServerPublishableClient();
    const { data: signIn, error } = await authClient.auth.signInWithPassword({
      email: usernameToEmail(loginName),
      password: data.password,
    });

    if (error || !signIn.user || !signIn.session) {
      return recordFailure("رقم الجوال أو كلمة المرور غير صحيحة");
    }

    const { data: roles, error: rolesErr } = await supabaseAdmin
      .from("user_roles")
      .select("role")
      .eq("user_id", signIn.user.id);

    if (rolesErr) {
      return { ok: false as const, error: "تعذر التحقق من نوع الحساب، أعد المحاولة" };
    }

    const has = (r: string) => !!roles?.some((x) => x.role === r);
    const allowed = has("superadmin")
      ? true
      : data.accountType === "agent"
        ? has("agent")
        : has("admin");

    if (!allowed) {
      return {
        ok: false as const,
        error:
          data.accountType === "agent"
            ? "هذا الحساب ليس حساب مندوب توزيع، اختر «وكيل / مدير شبكة»"
            : "هذا الحساب ليس حساب مدير شبكة، اختر «مندوب توزيع»",
      };
    }

    if (digits) {
      await (supabaseAdmin.rpc as any)("login_guard_record", { _phone: digits, _ok: true });
    }

    return {
      ok: true as const,
      access_token: signIn.session.access_token,
      refresh_token: signIn.session.refresh_token,
    };
  });
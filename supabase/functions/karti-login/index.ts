import { createClient } from "npm:@supabase/supabase-js@2.75.0";
import { z } from "npm:zod@3.25.76";

const inputSchema = z.object({
  identifier: z.string().trim().min(1).max(60),
  password: z.string().min(1).max(128),
  accountType: z.enum(["agent", "admin"]),
}).strict();

const invalid = "رقم الجوال أو كلمة المرور غير صحيحة";
const unavailable = "خدمة تسجيل الدخول غير متاحة مؤقتًا، أعد المحاولة";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}
const fail = (error = invalid, status = 200) => json({ ok: false, error }, status);

function client(url: string, key: string) {
  // Supabase opaque API keys are not bearer JWTs.
  const safeFetch: typeof fetch = (input, init) => {
    const headers = new Headers(input instanceof Request ? input.headers : undefined);
    new Headers(init?.headers).forEach((value, name) => headers.set(name, value));
    if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) {
      headers.delete("Authorization");
    }
    headers.set("apikey", key);
    return fetch(input, { ...init, headers });
  };
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: safeFetch },
  });
}

Deno.serve(async (request) => {
  if (request.method !== "POST") return fail(unavailable, 405);
  if (!(request.headers.get("content-type") ?? "").toLowerCase().includes("application/json")) {
    return fail(invalid, 415);
  }
  try {
    const body = await request.text();
    if (body.length > 4096) return fail(invalid, 413);
    const parsed = inputSchema.safeParse(JSON.parse(body));
    if (!parsed.success) return fail(invalid, 400);
    const { identifier, password, accountType } = parsed.data;
    const url = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const publicKey = Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ?? Deno.env.get("SUPABASE_ANON_KEY");
    if (!url || !serviceKey || !publicKey) return fail(unavailable, 503);
    const admin = client(url, serviceKey);
    const auth = client(url, publicKey);
    const digits = identifier.replace(/\D/g, "");
    let phone = digits;
    let loginName: string | null = null;

    if (!digits && /^[a-zA-Z0-9._-]{3,30}$/.test(identifier)) {
      loginName = identifier.toLowerCase();
      // Apply the same phone-based guard when a known username is used.
      const { data: profile, error } = await admin.from("profiles").select("phone")
        .eq("username", loginName).limit(1).maybeSingle();
      if (error) return fail(unavailable, 503);
      phone = typeof profile?.phone === "string" ? profile.phone.replace(/\D/g, "") : "";
    }
    if (phone) {
      const { data: lock, error } = await admin.rpc("login_guard_check", { _phone: phone });
      if (error) return fail(unavailable, 503);
      if (typeof lock === "number" && lock > 0) return fail();
    }
    const record = async (ok: boolean) => {
      if (!phone) return true;
      const { error } = await admin.rpc("login_guard_record", { _phone: phone, _ok: ok });
      return !error;
    };
    if (digits) {
      const { data, error } = await admin.rpc("username_from_phone", { _phone: digits });
      if (error) return fail(unavailable, 503);
      loginName = typeof data === "string" && data ? data : null;
    }
    // Unknown phone numbers still count against the guard and return the same credential error.
    if (!loginName) return await record(false) ? fail() : fail(unavailable, 503);

    const email = loginName.trim().toLowerCase().replace(/[^a-z0-9._-]/g, "") + "@wificards.local";
    const { data: signedIn, error } = await auth.auth.signInWithPassword({ email, password });
    if (error || !signedIn.user || !signedIn.session) {
      return await record(false) ? fail() : fail(unavailable, 503);
    }
    const { data: roles, error: rolesError } = await admin.from("user_roles")
      .select("role").eq("user_id", signedIn.user.id);
    const allowed = roles?.some((r) => r.role === "superadmin" || r.role === accountType);
    if (rolesError || !allowed) {
      await auth.auth.signOut({ scope: "local" });
      if (rolesError) return fail(unavailable, 503);
      return fail(accountType === "agent"
        ? "هذا الحساب ليس حساب مندوب توزيع، اختر «وكيل / مدير شبكة»"
        : "هذا الحساب ليس حساب مدير شبكة، اختر «مندوب توزيع»");
    }
    if (!await record(true)) {
      await auth.auth.signOut({ scope: "local" });
      return fail(unavailable, 503);
    }
    return json({ ok: true, access_token: signedIn.session.access_token, refresh_token: signedIn.session.refresh_token });
  } catch {
    // Never log credentials, tokens, request body or secret environment variables.
    return fail(unavailable, 503);
  }
});

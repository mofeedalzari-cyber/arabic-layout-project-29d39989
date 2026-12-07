import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";

import { INVALID_CREDENTIALS, UNAVAILABLE, interpretLoginVerdict } from "./login-verdict";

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
        // The sign-in screen sends "network" for network managers; it maps to the admin role.
        accountType: z
          .enum(["agent", "admin", "network"])
          .transform((v): "agent" | "admin" => (v === "network" ? "admin" : v)),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    // Works on any host (Lovable, Cloudflare Workers, Render, VPS): only the public key is used.
    // Password, lockout and account-type checks run atomically in the login_attempt database function.
    let client: ReturnType<typeof createServerPublishableClient>;
    try {
      client = createServerPublishableClient();
    } catch {
      return { ok: false as const, error: UNAVAILABLE };
    }

    const { data: verdict, error: verdictError } = await client.rpc("login_attempt", {
      _identifier: data.identifier.trim(),
      _password: data.password,
      _account_type: data.accountType,
    });
    if (verdictError) {
      console.error("[auth] login_attempt failed:", verdictError.code ?? "unknown");
      return { ok: false as const, error: UNAVAILABLE };
    }

    const outcome = interpretLoginVerdict(verdict, data.accountType);
    if (!outcome.ok) return outcome;

    const { data: signIn, error } = await client.auth.signInWithPassword({
      email: outcome.email,
      password: data.password,
    });
    if (error || !signIn.session) {
      return { ok: false as const, error: INVALID_CREDENTIALS };
    }

    return {
      ok: true as const,
      access_token: signIn.session.access_token,
      refresh_token: signIn.session.refresh_token,
    };
  });

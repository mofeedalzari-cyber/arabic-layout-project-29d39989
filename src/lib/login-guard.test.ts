import { describe, test } from "node:test";
import { equal, ok } from "node:assert/strict";
import { interpretLoginVerdict, INVALID_CREDENTIALS } from "./login-verdict";

const baseUrl = process.env["VITE_SUPABASE_URL"];
const key = process.env["VITE_SUPABASE_PUBLISHABLE_KEY"];

async function rpc(fn: string, body: unknown) {
  const res = await fetch(`${baseUrl}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { apikey: key ?? "", "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: res.status, json: (await res.json().catch(() => null)) as any };
}

describe("sign-in verdicts", () => {
  test("wrong credentials and unknown accounts share one message", () => {
    const r = interpretLoginVerdict({ status: "invalid" }, "agent");
    equal(r.ok, false);
    if (!r.ok) equal(r.error, INVALID_CREDENTIALS);
  });
  test("a lockout tells the user how many minutes to wait", () => {
    const r = interpretLoginVerdict({ status: "locked", retry_after: 900 }, "admin");
    ok(!r.ok && r.error.includes("15 دقيقة"));
  });
  test("a correct password for the wrong account type is refused", () => {
    const r = interpretLoginVerdict({ status: "wrong_role" }, "agent");
    ok(!r.ok && r.error.includes("ليس حساب مندوب"));
  });
});

describe("login guard (live database, public key only)", () => {
  test("8 simultaneous wrong attempts: at most 4 plain failures, the rest locked", async () => {
    if (!baseUrl || !key) return;
    const phone = `70${Date.now().toString().slice(-7)}`;
    const results = await Promise.all(
      Array.from({ length: 8 }, () =>
        rpc("login_attempt", { _identifier: phone, _password: "wrong-pass", _account_type: "agent" }),
      ),
    );
    const statuses = results.map((r) => r.json?.status);
    equal(statuses.filter((s) => s === "invalid").length, 4, statuses.join(","));
    equal(statuses.filter((s) => s === "locked").length, 4, statuses.join(","));
    const after = await rpc("login_attempt", { _identifier: phone, _password: "x", _account_type: "agent" });
    equal(after.json?.status, "locked");
  });

  test("visitors cannot clear or read a lockout directly", async () => {
    if (!baseUrl || !key) return;
    const reset = await rpc("login_guard_record", { _phone: "700000000", _ok: true });
    const check = await rpc("login_guard_check", { _phone: "700000000" });
    ok(reset.status >= 400 && check.status >= 400);
  });

  test("visitors cannot export a network or create notifications", async () => {
    if (!baseUrl || !key) return;
    const exp = await rpc("superadmin_export_network", { _network_id: "00000000-0000-0000-0000-000000000000" });
    const enq = await rpc("delete_stale_device_tokens", { _tokens: ["x"] });
    ok(exp.status >= 400 && enq.status >= 400);
  });
});

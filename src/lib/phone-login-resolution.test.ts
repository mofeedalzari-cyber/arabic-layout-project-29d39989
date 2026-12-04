import { describe, test } from "node:test";
import { equal, ok, throws } from "node:assert/strict";
import { isBlockedIpAddress, validateMikrotikEndpoint } from "./mikrotik.server";

describe("security hardening checks", () => {
  test("username_from_phone is not directly callable by anon clients", async () => {
    const baseUrl = process.env["VITE_SUPABASE_URL"];
    const publishableKey = process.env["VITE_SUPABASE_PUBLISHABLE_KEY"];
    if (!baseUrl || !publishableKey) return;

    const response = await fetch(`${baseUrl}/rest/v1/rpc/username_from_phone`, {
      method: "POST",
      headers: {
        apikey: publishableKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ _phone: "777020155" }),
    });

    ok(
      response.status === 401 || response.status === 403 || response.status === 404,
      `expected anon RPC call to be denied, got ${response.status}`,
    );
  });

  test("mikrotik endpoint validator blocks loopback, metadata, obfuscated IPs, and internal ports", () => {
    equal(isBlockedIpAddress("127.0.0.1"), true);
    equal(isBlockedIpAddress("169.254.169.254"), true);
    equal(isBlockedIpAddress("10.0.0.1"), true);
    equal(isBlockedIpAddress("::ffff:127.0.0.1"), true);
    equal(isBlockedIpAddress("8.8.8.8"), false);

    throws(() => validateMikrotikEndpoint("169.254.169.254", 8728));
    throws(() => validateMikrotikEndpoint("2130706433", 8728));
    throws(() => validateMikrotikEndpoint("8.8.8.8", 22));
    equal(validateMikrotikEndpoint("8.8.8.8", 8728).host, "8.8.8.8");
  });
});

import { describe, test } from "node:test";
import { equal, ok } from "node:assert/strict";

describe("phone login account resolution", () => {
  test("777020155 resolves to its active original account, not the inactive duplicate", async () => {
    const baseUrl = process.env["VITE_SUPABASE_URL"];
    const publishableKey = process.env["VITE_SUPABASE_PUBLISHABLE_KEY"];
    ok(baseUrl, "VITE_SUPABASE_URL is required for this integration test");
    ok(publishableKey, "VITE_SUPABASE_PUBLISHABLE_KEY is required for this integration test");

    const response = await fetch(`${baseUrl}/rest/v1/rpc/username_from_phone`, {
      method: "POST",
      headers: {
        apikey: publishableKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ _phone: "777020155" }),
    });

    equal(response.status, 200);
    equal(await response.json(), "u777020155");
  });
});

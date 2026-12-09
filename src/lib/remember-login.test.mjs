import { describe, expect, test } from "bun:test";
import { readRememberedLogin, saveRememberedLogin, REMEMBER_KEY } from "./remember-login.ts";
function memoryStorage() { const map = new Map(); return { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => { map.set(key, value); }, removeItem: (key) => { map.delete(key); } }; }
describe("remember login privacy", () => {
  test("legacy passwords are removed and never restored while unrelated data is preserved", () => {
    const store = memoryStorage(); store.setItem(REMEMBER_KEY, JSON.stringify({ phone: "700000000", password: "test-only-secret", accountType: "network" })); store.setItem("sales", "preserve");
    expect(readRememberedLogin(store)).toEqual({ phone: "700000000", accountType: "network" });
    expect(store.getItem(REMEMBER_KEY)).not.toContain("password"); expect(store.getItem(REMEMBER_KEY)).not.toContain("test-only-secret"); expect(store.getItem("sales")).toBe("preserve");
  });
  test("remember option only saves identifier and account type", () => { const store = memoryStorage(); saveRememberedLogin(store, true, "700000000", "agent"); expect(JSON.parse(store.getItem(REMEMBER_KEY) ?? "{}")).toEqual({ phone: "700000000", accountType: "agent" }); });
  test("opting out removes remembered login", () => { const store = memoryStorage(); saveRememberedLogin(store, true, "700000000", "agent"); saveRememberedLogin(store, false, "700000000", "agent"); expect(store.getItem(REMEMBER_KEY)).toBeNull(); });
  test("malformed legacy data is removed", () => { const store = memoryStorage(); store.setItem(REMEMBER_KEY, "invalid secret"); expect(readRememberedLogin(store)).toBeNull(); expect(store.getItem(REMEMBER_KEY)).toBeNull(); });
});

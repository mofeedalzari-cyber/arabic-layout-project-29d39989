export const REMEMBER_KEY = "kary.login.remember";
export type RememberedLogin = { phone: string; accountType: "agent" | "network" };
export function readRememberedLogin(storage: Pick<Storage, "getItem" | "setItem" | "removeItem">): RememberedLogin | null {
  try {
    const raw = storage.getItem(REMEMBER_KEY);
    if (!raw) return null;
    // Remove legacy secrets before parsing; never restore or log their contents.
    storage.removeItem(REMEMBER_KEY);
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object" || !("phone" in value) || typeof value.phone !== "string") return null;
    const saved: RememberedLogin = { phone: value.phone.slice(0, 40), accountType: "accountType" in value && value.accountType === "network" ? "network" : "agent" };
    storage.setItem(REMEMBER_KEY, JSON.stringify(saved));
    return saved;
  } catch { return null; }
}
export function saveRememberedLogin(storage: Pick<Storage, "setItem" | "removeItem">, enabled: boolean, phone: string, accountType: RememberedLogin["accountType"]) {
  storage.removeItem(REMEMBER_KEY);
  if (enabled) storage.setItem(REMEMBER_KEY, JSON.stringify({ phone: phone.slice(0, 40), accountType }));
}

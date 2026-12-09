export function deletionIdentityMatches(verdict: unknown, email: string | null | undefined): boolean {
  if (!email || !verdict || typeof verdict !== "object") return false;
  return "status" in verdict && verdict.status === "ok" && "email" in verdict && typeof verdict.email === "string" && verdict.email.toLowerCase() === email.toLowerCase();
}

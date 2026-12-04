const recentTags = new Map<string, number>();

/** Deterministic 31-bit positive integer ID so Android updates instead of duplicating. */
export function notificationIdFromTag(tag?: string): number {
  if (!tag) return Math.floor(Date.now() % 1_000_000_000) || 1;
  let hash = 2166136261;
  for (let i = 0; i < tag.length; i++) {
    hash ^= tag.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (Math.abs(hash) % 2_000_000_000) + 1;
}

/** Returns true if this tag has not been shown within ttlMs; false if duplicate. */
export function rememberNotificationTag(tag?: string, ttlMs = 60_000): boolean {
  if (!tag) return true;
  const now = Date.now();
  for (const [k, exp] of recentTags) {
    if (exp <= now) recentTags.delete(k);
  }
  const existing = recentTags.get(tag);
  if (existing && existing > now) return false;
  recentTags.set(tag, now + ttlMs);
  return true;
}

/** Safely parse an in-app notification path (including query params like /app/sales?sale=...). */
export function parseNotificationPath(
  rawPath?: string,
): { to: string; search?: Record<string, string> } | null {
  if (!rawPath || (!rawPath.startsWith("/app") && rawPath !== "/auth") || rawPath.startsWith("//")) {
    return null;
  }
  try {
    const url = new URL(rawPath, "https://karti.local");
    const search: Record<string, string> = {};
    url.searchParams.forEach((v, k) => {
      search[k] = v;
    });
    return Object.keys(search).length > 0 ? { to: url.pathname, search } : { to: url.pathname };
  } catch {
    return { to: rawPath };
  }
}
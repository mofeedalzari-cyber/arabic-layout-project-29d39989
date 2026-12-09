export function trustedNativePath(rawUrl: string, appOrigin: string): string | null {
  try {
    const url = new URL(rawUrl);
    if (url.username || url.password) return null;
    let pathname = url.pathname;
    if (url.protocol === "wificards:" && url.hostname === "app") pathname = `/app${pathname === "/" ? "" : pathname}`;
    else if (url.protocol !== "https:" || url.origin !== new URL(appOrigin).origin) return null;
    if (!/^\/(?:app(?:\/[^\\]*)?|auth|privacy|delete-account)\/?$/.test(pathname)) return null;
    return pathname + url.search + url.hash;
  } catch { return null; }
}

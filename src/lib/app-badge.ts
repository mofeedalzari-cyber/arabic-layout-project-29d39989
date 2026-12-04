// شارة العدد على أيقونة التطبيق (مثل فيسبوك)
// - أندرويد/iOS: عبر إضافة Capacitor Badge
// - الويب/PWA المثبّت: عبر Badging API (navigator.setAppBadge)

function isNative(): boolean {
  if (typeof window === "undefined") return false;
  const cap = (window as any).Capacitor;
  return !!cap?.isNativePlatform?.();
}

let permissionAsked = false;

async function nativeBadge() {
  const { Badge } = await import("@capawesome/capacitor-badge");
  if (!permissionAsked) {
    permissionAsked = true;
    try {
      const perm = await Badge.checkPermissions();
      if (perm.display !== "granted") await Badge.requestPermissions();
    } catch {
      /* ignore */
    }
  }
  return Badge;
}

/** يضبط رقم الشارة على أيقونة التطبيق. القيمة 0 تُزيل الشارة. */
export async function setAppBadge(count: number) {
  const n = Math.max(0, Math.floor(count || 0));
  try {
    if (isNative()) {
      const Badge = await nativeBadge();
      const support = await Badge.isSupported().catch(() => ({ isSupported: true }));
      if (support?.isSupported === false) return;
      if (n > 0) await Badge.set({ count: Math.min(n, 999) });
      else await Badge.clear();
      return;
    }
    const nav = navigator as any;
    if (typeof nav?.setAppBadge === "function") {
      if (n > 0) await nav.setAppBadge(Math.min(n, 999));
      else await nav.clearAppBadge?.();
    }
  } catch {
    /* الشارة غير مدعومة على هذا الجهاز/المشغّل */
  }
}

/** يزيل الشارة تمامًا. */
export async function clearAppBadge() {
  await setAppBadge(0);
}

/** يزامن عدّاد الأيقونة مباشرةً من عدد الإشعارات غير المقروءة في قاعدة البيانات. */
export async function syncAppBadgeFromDb(): Promise<number> {
  try {
    const { supabase } = await import("@/integrations/supabase/client");
    const { data: sessionData } = await supabase.auth.getSession();
    const uid = sessionData.session?.user?.id;
    if (!uid) {
      await clearAppBadge();
      return 0;
    }
    const { count, error } = await supabase
      .from("user_notifications")
      .select("id", { count: "exact", head: true })
      .eq("user_id", uid)
      .eq("is_read", false);
    if (error) return 0;
    const unread = count ?? 0;
    await setAppBadge(unread);
    return unread;
  } catch {
    return 0;
  }
}

// شارة العدد على أيقونة التطبيق (مثل فيسبوك)
// - أندرويد/iOS: عبر إضافة Capacitor Badge
// - الويب/PWA المثبّت: عبر Badging API (navigator.setAppBadge)

function isNative(): boolean {
  if (typeof window === "undefined") return false;
  const cap = (window as any).Capacitor;
  return !!cap?.isNativePlatform?.();
}

let permissionAsked = false;

/**
 * Android launchers do not share one numeric badge standard. Keep the native
 * value in the conventional two-digit range; the in-app UI renders 99+.
 */
export const APP_BADGE_MAX = 99;

export function normalizeAppBadgeCount(count: number): number {
  return Math.min(APP_BADGE_MAX, Math.max(0, Math.floor(Number.isFinite(count) ? count : 0)));
}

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
  const n = normalizeAppBadgeCount(count);
  try {
    if (isNative()) {
      const Badge = await nativeBadge();
      const support = await Badge.isSupported().catch(() => ({ isSupported: true }));
      if (n === 0) {
        if (support?.isSupported !== false) await Badge.clear();
        // على أغلب مشغّلات أندرويد تُحسب الشارة من الإشعارات الظاهرة في الشريط،
        // فنزيلها عند قراءة الكل حتى تختفي الشارة فعلًا.
        await clearDeliveredNotifications();
      } else {
        if (support?.isSupported === false) return;
        await Badge.set({ count: n });
      }
      return;
    }
    const nav = navigator as any;
    if (typeof nav?.setAppBadge === "function") {
      if (n > 0) await nav.setAppBadge(n);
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
export async function syncAppBadgeFromDb(expectedUserId?: string): Promise<number> {
  try {
    const { supabase } = await import("@/integrations/supabase/client");
    const { data: sessionData } = await supabase.auth.getSession();
    const uid = sessionData.session?.user?.id;
    if (!uid || (expectedUserId && uid !== expectedUserId)) {
      await clearAppBadge();
      return 0;
    }
    const { count, error } = await supabase
      .from("user_notifications")
      .select("id", { count: "exact", head: true })
      .eq("user_id", uid)
      .eq("is_read", false);
    if (error) return 0;
    // A sign-out/account switch may happen while the count query is in flight.
    // Never write an old account's badge onto the new session.
    const { data: latestSession } = await supabase.auth.getSession();
    if (latestSession.session?.user.id !== uid) return 0;
    const unread = count ?? 0;
    await setAppBadge(unread);
    return unread;
  } catch {
    return 0;
  }
}

/** يزيل كل الإشعارات الظاهرة في شريط الهاتف (عند قراءة الكل أو تسجيل الخروج). */
export async function clearDeliveredNotifications() {
  if (!isNative()) return;
  try {
    const { PushNotifications } = await import("@capacitor/push-notifications");
    await PushNotifications.removeAllDeliveredNotifications();
  } catch {
    /* ignore */
  }
  try {
    const { LocalNotifications } = await import("@capacitor/local-notifications");
    const { notifications } = await LocalNotifications.getDeliveredNotifications();
    if (notifications.length) await LocalNotifications.removeDeliveredNotifications({ notifications });
  } catch {
    /* ignore */
  }
}

/** يزيل من شريط الهاتف الإشعارات التي قُرئت داخل التطبيق فقط، فينقص عدّاد المشغّل معها. */
export async function removeDeliveredForIds(ids: string[]) {
  if (!isNative() || ids.length === 0) return;
  const wanted = new Set(ids);
  try {
    const { PushNotifications } = await import("@capacitor/push-notifications");
    const { notifications } = await PushNotifications.getDeliveredNotifications();
    const match = notifications.filter((d) => {
      const data = (d.data ?? {}) as Record<string, unknown>;
      const nid = data["notification_id"];
      return typeof nid === "string" && wanted.has(nid);
    });
    if (match.length) await PushNotifications.removeDeliveredNotifications({ notifications: match });
  } catch {
    /* ignore */
  }
  try {
    const { LocalNotifications } = await import("@capacitor/local-notifications");
    const { notifications } = await LocalNotifications.getDeliveredNotifications();
    const match = notifications.filter((d) => {
      const extra = (d.extra ?? {}) as Record<string, unknown>;
      const nid = extra["notificationId"];
      return typeof nid === "string" && wanted.has(nid);
    });
    if (match.length) await LocalNotifications.removeDeliveredNotifications({ notifications: match });
  } catch {
    /* ignore */
  }
}

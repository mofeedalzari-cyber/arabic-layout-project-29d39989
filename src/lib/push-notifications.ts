// تسجيل إشعارات Push (Firebase Cloud Messaging) على الأندرويد عبر Capacitor.
// آمن تمامًاً في المتصفح (لا يفعل شيئًا).
//
// ملاحظة مهمة: Firebase نفسه يُهيّأ داخل الأندرويد من ملف google-services.json
// (يضعه scripts/setup-android-firebase.mjs في android/app/). إذا كان الملف مفقودًا
// يفشل register() ويظهر ذلك في getPushDiagnostics().

import type { Router } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { persistPushToken } from "./push-token-registration";
import { removeDeliveredForIds, setAppBadge, syncAppBadgeFromDb } from "./app-badge";
import { markMyNotificationsRead } from "./push.functions";
import {
  notificationIdFromTag,
  parseNotificationPath,
  rememberNotificationTag,
} from "./notification-dedupe";

const CHANNEL_ID = "karti_requests";

export type PushPhase =
  | "idle"
  | "not-native"
  | "permission-denied"
  | "registered"
  | "registration-error"
  | "failed";

export type PushDiagnostics = {
  phase: PushPhase;
  message: string;
  tokenSaved: boolean;
  foregroundShown: number;
};

let started = false;
let authWatchersStarted = false;
let resumeWatcherStarted = false;
let cachedDeviceToken: string | null = null;
let state: PushDiagnostics = {
  phase: "idle",
  message: "",
  tokenSaved: false,
  foregroundShown: 0,
};

export function getPushDiagnostics(): PushDiagnostics {
  return { ...state };
}

export function isNativePushRegistered(): boolean {
  return isNative() && state.phase === "registered";
}

function isNative(): boolean {
  if (typeof window === "undefined") return false;
  return !!(window as any).Capacitor?.isNativePlatform?.();
}

async function saveToken(token: string) {
  try {
    const { Capacitor } = await import("@capacitor/core");
    const platform = Capacitor.getPlatform();
    const saved = await persistPushToken(supabase, token, platform);
    state = { ...state, tokenSaved: saved, message: saved ? "تم تسجيل الجهاز للإشعارات." : "بانتظار تسجيل الدخول لحفظ رمز الجهاز." };
  } catch {
    state = { ...state, tokenSaved: false, message: "تعذّر حفظ تسجيل الإشعارات؛ ستتم إعادة المحاولة عند الاتصال أو تسجيل الدخول." };
  }
}

export async function clearPushTokenForSignOut() {
  if (!cachedDeviceToken) return;
  const { data } = await supabase.auth.getSession();
  if (!data.session) return;
  const { error } = await supabase.from("device_tokens").delete()
    .eq("token", cachedDeviceToken).eq("user_id", data.session.user.id);
  if (error) throw new Error("تعذّر إلغاء تسجيل الإشعارات؛ حاول تسجيل الخروج مجددًا.");
  state = { ...state, tokenSaved: false };
}

async function showLocalNotification(payload: {
  title?: string;
  body?: string;
  path?: string;
  tag?: string;
  notificationId?: string;
}) {
  if (!rememberNotificationTag(payload.tag)) return;
  try {
    const { LocalNotifications } = await import("@capacitor/local-notifications");
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== "granted") {
      await LocalNotifications.requestPermissions();
    }
    await LocalNotifications.schedule({
      notifications: [
        {
          id: notificationIdFromTag(payload.tag),
          title: payload.title || "كرتي",
          body: payload.body || "",
          channelId: CHANNEL_ID,
          extra: {
            path: payload.path || "/app",
            tag: payload.tag || "",
            notificationId: payload.notificationId || "",
          },
        },
      ],
    });
    state = { ...state, foregroundShown: state.foregroundShown + 1 };
  } catch {
    /* الإشعار سيظهره النظام عند رجوع التطبيق للخلفية */
  }
}

async function handleNotificationOpen(
  router: Router<any, any> | undefined,
  rawPath?: string,
  notificationId?: string,
) {
  try {
    if (notificationId) {
      const remaining = await markMyNotificationsRead({ data: { ids: [notificationId] } });
      if (typeof remaining === "number") await setAppBadge(remaining);
      void removeDeliveredForIds([notificationId]);
    } else if (rawPath) {
      const parsedPath = parseNotificationPath(rawPath);
      if (parsedPath) {
        const remaining = await markMyNotificationsRead({ data: { path: parsedPath.to } });
        if (typeof remaining === "number") await setAppBadge(remaining);
      }
    }
  } catch {
    /* متابعة التنقل حتى لو فشل تحديث القراءة */
  }

  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("karti:notification-received"));
  }

  const parsed = parseNotificationPath(rawPath);
  if (!parsed) return;
  try {
    if (router) {
      await router.navigate(
        parsed.search ? ({ to: parsed.to as any, search: parsed.search as any }) : ({ to: parsed.to as any }),
      );
      return;
    }
  } catch {
    /* fallback */
  }
  window.location.assign(rawPath!);
}

export async function initPushNotifications(router?: Router<any, any>) {
  if (started) return;
  if (!isNative()) {
    state = { ...state, phase: "not-native", message: "الإشعارات تعمل داخل تطبيق الأندرويد فقط." };
    return;
  }
  started = true;
  state = { ...state, phase: "idle" };

  // Subscribe before native registration: restored and refreshed sessions also need a save.
  // Defer auth calls outside onAuthStateChange to avoid holding the auth client's lock.
  if (!authWatchersStarted) {
    authWatchersStarted = true;
    supabase.auth.onAuthStateChange((event) => {
    if (event === "SIGNED_OUT") state = { ...state, tokenSaved: false };
    if (["INITIAL_SESSION", "SIGNED_IN", "TOKEN_REFRESHED"].includes(event)) {
      setTimeout(() => {
        if (cachedDeviceToken) void saveToken(cachedDeviceToken);
        void syncAppBadgeFromDb();
      }, 0);
    }
  });
  window.addEventListener("online", () => {
    if (cachedDeviceToken) void saveToken(cachedDeviceToken);
  });
  }

  try {
    const { PushNotifications } = await import("@capacitor/push-notifications");

    // Retry permission/registration after returning from Android settings, even if
    // the first permission request was denied.
    const { App } = await import("@capacitor/app");
    if (!resumeWatcherStarted) {
      resumeWatcherStarted = true;
      await App.addListener("resume", async () => {
      void syncAppBadgeFromDb();
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("karti:notification-received"));
      }
      const permission = await PushNotifications.checkPermissions().catch(() => null);
      if (permission?.receive !== "granted") return;
      if (cachedDeviceToken) void saveToken(cachedDeviceToken);
      if (state.phase === "permission-denied") {
        started = false;
        void initPushNotifications(router);
        return;
      }
      PushNotifications.register().catch(() => {});
      });
    }

    let perm = await PushNotifications.checkPermissions();
    if (perm.receive !== "granted") {
      perm = await PushNotifications.requestPermissions();
    }
    if (perm.receive !== "granted") {
      state = {
        ...state,
        phase: "permission-denied",
        message: "إذن الإشعارات مرفوض — فعّله من إعدادات التطبيق على الجهاز.",
      };
      return;
    }

    // قناة إشعارات عالية الأهمية (تظهر أعلى الشاشة مع صوت واهتزاز)
    try {
      await PushNotifications.createChannel({
        id: CHANNEL_ID,
        name: "طلبات وإشعارات كرتي",
        description: "إشعارات طلبات سحب الكروت والموافقات",
        importance: 5,
        visibility: 1,
        vibration: true,
        sound: "default",
        lights: true,
      });
    } catch {
      /* القناة قد تكون موجودة */
    }

    // التطبيق في المقدمة؟ نعرض الإشعار يدويًا لأن النظام لا يعرضه وهو مفتوح
    let appActive = true;
    try {
      const { App } = await import("@capacitor/app");
      appActive = (await App.getState()).isActive;
      void App.addListener("appStateChange", ({ isActive }) => {
        appActive = isActive;
      });
    } catch {
      /* متابعة بدون تتبع الحالة */
    }

    await PushNotifications.addListener("registration", (t) => {
      if (t?.value) {
        cachedDeviceToken = t.value;
        state = { ...state, phase: "registered", message: "رمز الجهاز جاهز." };
        void saveToken(t.value);
      }
    });

    await PushNotifications.addListener("registrationError", () => {
      state = {
        ...state,
        phase: "registration-error",
        message:
          "تعذّر تسجيل الجهاز في Firebase. تأكد من وجود android/app/google-services.json",
      };
      console.warn("push registration failed");
    });

    await PushNotifications.addListener("pushNotificationReceived", (notification) => {
      const data = (notification?.data ?? {}) as Record<string, string>;
      const badgeNum = Number(data.badge);
      if (data.badge !== undefined && Number.isFinite(badgeNum) && badgeNum >= 0) {
        void setAppBadge(badgeNum);
      } else {
        void syncAppBadgeFromDb();
      }
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("karti:notification-received"));
      }
      // A data-only cross-device read sync must not become a visible local notification.
      if (data.badge_sync === "true") return;
      if (!appActive) return; // في الخلفية يتكفّل النظام بالعرض
      void showLocalNotification({
        title: notification?.title ?? data.title ?? undefined,
        body: notification?.body ?? data.body,
        path: data.path,
        tag: data.tag,
        notificationId: data.notification_id,
      });
    });

    // فتح الصفحة المناسبة عند الضغط على الإشعار
    await PushNotifications.addListener("pushNotificationActionPerformed", (action) => {
      const data = (action?.notification?.data ?? {}) as Record<string, string | undefined>;
      void handleNotificationOpen(router, data.path, data.notification_id);
    });

    const { LocalNotifications } = await import("@capacitor/local-notifications");
    await LocalNotifications.addListener("localNotificationActionPerformed", (action) => {
      const extra = (action.notification.extra ?? {}) as Record<string, unknown>;
      const path = typeof extra.path === "string" ? extra.path : undefined;
      const notificationId = typeof extra.notificationId === "string" ? extra.notificationId : undefined;
      void handleNotificationOpen(router, path, notificationId);
    });

    await PushNotifications.register();

  } catch (error) {
    state = {
      ...state,
      phase: "failed",
      message: error instanceof Error ? error.message : "تعذّر تشغيل خدمة الإشعارات.",
    };
    console.warn("push init failed:", error);
  }
}

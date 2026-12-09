import { describe, test } from "node:test";
import { equal } from "node:assert/strict";
import { buildFcmMessage, getFcmProjectId, isStaleFcmError } from "./fcm.server";

describe("isStaleFcmError", () => {
  test("رمز لم يعد مسجلًا في Firebase يُحذف", () => {
    equal(
      isStaleFcmError(404, '{"error":{"status":"UNREGISTERED","message":"Not Registered"}}'),
      true,
    );
    equal(isStaleFcmError(400, '{"error":{"status":"INVALID_ARGUMENT","message":"bad"}}'), false);
  });

  test("أخطاء مؤقتة أو صلاحيات لا تحذف الرموز", () => {
    equal(isStaleFcmError(404, '{"error":{"status":"NOT_FOUND"}}'), false);
    equal(isStaleFcmError(404, 'not json'), false);
    equal(isStaleFcmError(403, '{"error":{"status":"PERMISSION_DENIED"}}'), false);
    equal(isStaleFcmError(429, "RESOURCE_EXHAUSTED"), false);
    equal(isStaleFcmError(500, "internal error"), false);
    equal(isStaleFcmError(400, '{"error":{"status":"UNAVAILABLE"}}'), false);
  });
  test("رمز غير مسجل مثبت بتفاصيل FCM فقط", () => {
    equal(isStaleFcmError(404, '{"error":{"status":"NOT_FOUND","details":[{"@type":"type.googleapis.com/google.firebase.fcm.v1.FcmError","errorCode":"UNREGISTERED"}]}}'), true);
  });
});

describe("buildFcmMessage", () => {
  test("يبني رسالة FCM عالية الأولوية مع إشعار النظام والعداد", () => {
    const msg = buildFcmMessage("test-token", {
      title: "طلب سحب جديد",
      body: "مندوب · باقة 100",
      path: "/app/requests",
      tag: "req-1",
      badgeCount: 5,
      notificationId: "notif-123",
    });
    equal(msg.message.android.priority, "HIGH");
    equal(msg.message.android.notification?.channel_id, "karti_requests");
    equal(msg.message.android.notification?.notification_count, 5);
    equal(msg.message.android.notification?.visibility, "PRIVATE");
    equal(msg.message.android.notification?.default_sound, true);
    equal(msg.message.android.notification?.default_vibrate_timings, true);
    equal(msg.message.android.notification?.tag, "req-1");
    equal(msg.message.apns.payload.aps.badge, 5);
    equal(msg.message.data.badge, "5");
    equal(msg.message.data.path, "/app/requests");
    equal(msg.message.data.notification_id, "notif-123");
  });

  test("يرسل مزامنة عدّاد صامتة بدون إشعار مرئي ويمكنه تصفير العداد", () => {
    const msg = buildFcmMessage("test-token", {
      title: "كرتي",
      body: "",
      badgeCount: 0,
      silentBadgeSync: true,
      clearNotifications: true,
    });
    const message = msg.message as any;
    equal(message.notification, undefined);
    equal(message.android.notification, undefined);
    equal(message.data.badge, "0");
    equal(message.data.badge_sync, "true");
    equal(message.data.clear_notifications, "true");
  });
});

describe("getFcmProjectId", () => {
  test("يفضّل FIREBASE_SERVICE_ACCOUNT_JSON على FIREBASE_SERVICE_ACCOUNT عند وجود كليهما", () => {
    const prevJson = process.env["FIREBASE_SERVICE_ACCOUNT_JSON"];
    const prevPrimary = process.env["FIREBASE_SERVICE_ACCOUNT"];
    try {
      process.env["FIREBASE_SERVICE_ACCOUNT"] = JSON.stringify({
        project_id: "old-project",
        client_email: "a@old.iam.gserviceaccount.com",
        private_key: "key",
      });
      process.env["FIREBASE_SERVICE_ACCOUNT_JSON"] = JSON.stringify({
        project_id: "karti-network-2026",
        client_email: "a@new.iam.gserviceaccount.com",
        private_key: "key",
      });
      equal(getFcmProjectId(), "karti-network-2026");

      delete process.env["FIREBASE_SERVICE_ACCOUNT_JSON"];
      equal(getFcmProjectId(), "old-project");
    } finally {
      if (prevJson === undefined) delete process.env["FIREBASE_SERVICE_ACCOUNT_JSON"];
      else process.env["FIREBASE_SERVICE_ACCOUNT_JSON"] = prevJson;
      if (prevPrimary === undefined) delete process.env["FIREBASE_SERVICE_ACCOUNT"];
      else process.env["FIREBASE_SERVICE_ACCOUNT"] = prevPrimary;
    }
  });
});

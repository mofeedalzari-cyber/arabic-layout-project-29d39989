import { describe, test } from "node:test";
import { deepEqual, equal } from "node:assert/strict";
import {
  notificationIdFromTag,
  parseNotificationPath,
  rememberNotificationTag,
} from "./notification-dedupe";

describe("notification-dedupe", () => {
  test("يمنع تكرار نفس الوسم خلال نافذة التكرار ويسمح بوسم مختلف", () => {
    const tag = `dedupe-test-${Date.now()}`;
    equal(rememberNotificationTag(tag, 5_000), true);
    equal(rememberNotificationTag(tag, 5_000), false);
    equal(rememberNotificationTag(`${tag}-other`, 5_000), true);
  });

  test("ينتج معرّف إشعار ثابت وموجب لنفس الوسم", () => {
    const id1 = notificationIdFromTag("sale-abc");
    const id2 = notificationIdFromTag("sale-abc");
    equal(id1, id2);
    equal(id1 > 0, true);
  });

  test("يحلل مسار الإشعار مع معاملات الاستعلام ويرفض الروابط الخارجية", () => {
    deepEqual(parseNotificationPath("/app/sales?sale=123"), {
      to: "/app/sales",
      search: { sale: "123" },
    });
    deepEqual(parseNotificationPath("/app/requests"), { to: "/app/requests" });
    equal(parseNotificationPath("https://evil.com"), null);
    equal(parseNotificationPath("//evil.com/app"), null);
  });
});
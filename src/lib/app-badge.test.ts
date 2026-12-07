import { describe, test } from "node:test";
import { equal } from "node:assert/strict";
import { APP_BADGE_MAX, normalizeAppBadgeCount } from "./app-badge";

describe("app badge count", () => {
  test("يحافظ على الصفر ويمنع العدّادات السالبة", () => {
    equal(normalizeAppBadgeCount(0), 0);
    equal(normalizeAppBadgeCount(-4), 0);
  });

  test("يحافظ على العدد الفعلي حتى حد شارة المشغّل", () => {
    equal(normalizeAppBadgeCount(10), 10);
    equal(normalizeAppBadgeCount(999), APP_BADGE_MAX);
  });
});

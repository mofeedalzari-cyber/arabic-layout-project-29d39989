import type { FcmResult } from "./fcm.server";

/** Provider acceptance is not proof that a phone displayed a notification. */
export type PushDeliveryStatus = "accepted" | "partial" | "failed" | "unavailable";
export function pushDeliveryStatus(result: FcmResult): PushDeliveryStatus {
  if (result.skipped) return "unavailable";
  // Firebase can reject a token left behind by an old uninstall/reinstall. If
  // the authorized cleanup removed every such stale token, the useful delivery
  // succeeded and the operator should not receive a misleading partial warning.
  const remainingFailures = Math.max(0, result.failed - (result.staleDeleted ?? 0));
  if (remainingFailures > 0 || result.error) return result.sent > 0 ? "partial" : "failed";
  return result.sent > 0 ? "accepted" : "unavailable";
}

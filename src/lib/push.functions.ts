import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { FcmResult } from "./fcm.server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

type UserClient = SupabaseClient<Database>;

type PushTargetRow = { user_id: string; token: string | null };

/**
 * Marks the current user's persisted notifications as read, then nudges every
 * registered device for that same account with a data-only FCM badge refresh.
 * The database row state remains the sole source of truth.
 */
export const markMyNotificationsRead = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z
      .object({
        ids: z.array(z.string().uuid()).min(1).max(100).optional(),
        path: z.string().min(1).max(1024).optional(),
      })
      .parse(data ?? {}),
  )
  .handler(async ({ data, context }) => {
    const { data: remaining, error } = await context.supabase.rpc("mark_notifications_read", {
      ...(data.ids ? { _ids: data.ids } : {}),
      ...(data.path ? { _path: data.path } : {}),
    });
    if (error) throw new Error("NOTIFICATION_READ_UPDATE_FAILED");

    const unreadCount = Math.max(0, Number(remaining) || 0);
    const { data: rows } = await context.supabase
      .from("device_tokens")
      .select("token")
      .eq("user_id", context.userId);
    const tokens = Array.from(new Set((rows ?? []).map((row) => row.token).filter((token): token is string => !!token)));
    if (tokens.length > 0) {
      const { sendFcmToTokens } = await import("./fcm.server");
      await sendFcmToTokens(tokens, {
        title: "كرتي",
        body: "",
        badgeCount: unreadCount,
        silentBadgeSync: true,
        clearNotifications: unreadCount === 0,
      });
    }
    return unreadCount;
  });

async function persistAndDeliverPush(
  supabase: UserClient,
  rows: PushTargetRow[],
  spec: {
    networkId?: string | null;
    kind: string;
    title: string;
    body: string;
    path: string;
    tag: string;
    dedupeKey?: string;
  },
): Promise<FcmResult> {
  const { sendFcmToTokens } = await import("./fcm.server");

  const tokensByUser = new Map<string, Set<string>>();
  for (const row of rows) {
    if (!row.user_id) continue;
    let set = tokensByUser.get(row.user_id);
    if (!set) {
      set = new Set<string>();
      tokensByUser.set(row.user_id, set);
    }
    if (row.token) set.add(row.token);
  }
  const userIds = Array.from(tokensByUser.keys());
  if (userIds.length === 0) return { sent: 0, failed: 0, skipped: "no-tokens" };

  // Saved under the caller's own session; the database only accepts related recipients.
  const notificationIdByUser = new Map<string, string>();
  const unreadByUser = new Map<string, number>();
  try {
    const { data: saved } = await supabase.rpc("enqueue_user_notifications", {
      _user_ids: userIds,
      _network_id: spec.networkId ?? (null as unknown as string),
      _kind: spec.kind,
      _title: spec.title,
      _body: spec.body,
      _path: spec.path,
      _tag: spec.tag,
      _dedupe_key: spec.dedupeKey ?? (null as unknown as string),
    });
    for (const r of saved ?? []) {
      if (r.user_id && r.notification_id) notificationIdByUser.set(r.user_id, r.notification_id);
      if (r.user_id && typeof r.unread_count === "number") unreadByUser.set(r.user_id, r.unread_count);
    }
  } catch {
    /* لا نوقف إرسال Push إن تعذر حفظ سجل الإشعار */
  }

  const deleteStaleTokens = async (tokens: string[]) => {
    const { data, error } = await supabase.rpc("delete_stale_device_tokens", { _tokens: tokens });
    return error || typeof data !== "number" ? 0 : data;
  };

  const results = await Promise.all(
    userIds.map(async (uid) => {
      const tokens = Array.from(tokensByUser.get(uid) ?? []);
      if (tokens.length === 0) return Promise.resolve<FcmResult>({ sent: 0, failed: 0, skipped: "no-tokens" });
      const badgeCount = Math.max(1, unreadByUser.get(uid) ?? 1);
      const notificationId = notificationIdByUser.get(uid);
      const delivered = await sendFcmToTokens(tokens, {
        title: spec.title,
        body: spec.body,
        path: spec.path,
        tag: spec.tag,
        badgeCount,
        ...(notificationId ? { notificationId } : {}),
      }, { deleteStaleTokens });
      // Keep the normal system notification for every installed version, then
      // wake Android's data-message handler solely to update launcher badges.
      // This is needed on launchers such as Vivo that ignore notification_count.
      if (delivered.sent > 0) {
        await sendFcmToTokens(tokens, {
          title: "كرتي",
          body: "",
          badgeCount,
          silentBadgeSync: true,
        }, { deleteStaleTokens });
      }
      return delivered;
    }),
  );

  let sent = 0;
  let failed = 0;
  let staleDeleted = 0;
  let firstError = "";
  let anyNotConfigured = false;
  for (const r of results) {
    sent += r.sent;
    failed += r.failed;
    staleDeleted += r.staleDeleted ?? 0;
    if (r.error && !firstError) firstError = r.error;
    if (r.skipped === "not-configured") anyNotConfigured = true;
  }
  if (sent === 0 && failed === 0) {
    return { sent: 0, failed: 0, skipped: anyNotConfigured ? "not-configured" : "no-tokens" };
  }
  if (failed > 0) {
    // Operational diagnosis only: never log a device token or notification body.
    console.warn("[FCM] partial delivery", JSON.stringify({
      sent,
      failed,
      staleDeleted,
      error: firstError || undefined,
    }));
  }
  return {
    sent,
    failed,
    ...(staleDeleted ? { staleDeleted } : {}),
    ...(firstError ? { error: firstError } : {}),
  };
}

/** Self-only, non-delivering check. Never returns device tokens or credentials. */
export const checkMyPushConfiguration = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: rows, error } = await context.supabase.from("device_tokens")
      .select("token").eq("user_id", context.userId);
    if (error) throw new Error("PUSH_DIAGNOSTICS_ACCESS_FAILED");
    const { getFcmProjectId, sendFcmToTokens } = await import("./fcm.server");
    const projectId = getFcmProjectId();
    const tokens = (rows ?? []).map((row) => row.token);
    const validation = await sendFcmToTokens(tokens, {
      title: "فحص إعدادات كرتي", body: "فحص غير مرسل إلى الجهاز.",
    }, { validateOnly: true });
    const alternateRaw = process.env["FIREBASE_SERVICE_ACCOUNT_JSON"];
    let alternateProjectId: string | null = null;
    try {
      const parsed: unknown = alternateRaw ? JSON.parse(alternateRaw) : null;
      if (parsed && typeof parsed === "object" && "project_id" in parsed && typeof parsed.project_id === "string") {
        alternateProjectId = parsed.project_id;
      }
    } catch { /* invalid alternate config; never expose its contents */ }
    return { projectId, alternateProjectId, tokenCount: tokens.length, validateOnly: true, validation };
  });

/** إشعار لمديري الشبكة عند وصول طلب كروت جديد */
export const notifyNewCardRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z
      .object({
        networkId: z.string().uuid(),
        agentName: z.string().max(120).optional(),
        packageName: z.string().max(120).optional(),
        quantity: z.number().int().positive().max(100000).optional(),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase.rpc("network_admin_push_targets", {
      _network_id: data.networkId,
    });
    if (error) return { sent: 0, failed: 0, skipped: "no-access" };
    const agent = data.agentName || "مندوب";
    return persistAndDeliverPush(context.supabase, (rows as PushTargetRow[] | null) ?? [], {
      networkId: data.networkId,
      kind: "card_request",
      title: "طلب سحب جديد",
      body: `${agent} · ${data.packageName || "باقة"} · الكمية: ${data.quantity ?? ""}`,
      path: "/app/requests",
      tag: "card-request",
    });
  });

/** إشعار للمندوب عند قبول/رفض طلبه */
export const notifyRequestDecision = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z
      .object({
        agentId: z.string().uuid(),
        status: z.enum(["APPROVED", "REJECTED"]),
        packageName: z.string().max(120).optional(),
        quantity: z.number().int().nonnegative().max(100000).optional(),
        reason: z.string().max(300).optional(),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase.rpc("agent_push_targets", {
      _agent_id: data.agentId,
    });
    if (error) return { sent: 0, failed: 0, skipped: "no-access" };
    const approved = data.status === "APPROVED";
    return persistAndDeliverPush(context.supabase, (rows as PushTargetRow[] | null) ?? [], {
      kind: "request_decision",
      title: approved ? "تم قبول طلبك ✅" : "تم رفض طلبك ❌",
      body: approved
        ? `${data.packageName || "باقة"} · الكمية: ${data.quantity ?? ""}`
        : data.reason
          ? `السبب: ${data.reason}`
          : `${data.packageName || "باقة"} · الكمية: ${data.quantity ?? ""}`,
      path: approved ? "/app/cabin" : "/app/requests",
      tag: "card-request-decision",
    });
  });

/** إشعار لمديري الشبكة عند وصول طلب انضمام مندوب جديد (يُستدعى بعد التسجيل قبل التفعيل) */
export const notifyNewJoinRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z
      .object({
        networkName: z.string().max(120).optional(),
        fullName: z.string().max(120).optional(),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase.rpc("join_request_push_targets");
    if (error) return { sent: 0, failed: 0, skipped: "no-access" };
    const first = rows?.[0];
    if (!first?.request_id || !first.network_id) return { sent: 0, failed: 0, skipped: "no-request" };
    const req = {
      id: first.request_id,
      network_id: first.network_id,
      agent_full_name: first.agent_full_name,
      agent_username: first.agent_username,
    };
    const targets: PushTargetRow[] = (rows ?? [])
      .filter((r) => !!r.user_id)
      .map((r) => ({ user_id: r.user_id, token: r.token }));
    if (targets.length === 0) return { sent: 0, failed: 0, skipped: "no-admins" };

    const who = data.fullName || req.agent_full_name || req.agent_username || "مندوب";
    return persistAndDeliverPush(context.supabase, targets, {
      networkId: req.network_id,
      kind: "join_request",
      title: "طلب انضمام جديد",
      body: data.networkName ? `${who} · ${data.networkName}` : who,
      path: "/app/join-requests",
      tag: `join-${req.id}`,
      dedupeKey: `join-${req.id}`,
    });
  });

/** إشعار للمندوب عند قبول/رفض طلب انضمامه */
export const notifyJoinDecision = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z
      .object({
        agentId: z.string().uuid(),
        status: z.enum(["APPROVED", "REJECTED"]),
        reason: z.string().max(300).optional(),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase.rpc("agent_push_targets", {
      _agent_id: data.agentId,
    });
    if (error) return { sent: 0, failed: 0, skipped: "no-access" };
    const approved = data.status === "APPROVED";
    return persistAndDeliverPush(context.supabase, (rows as PushTargetRow[] | null) ?? [], {
      kind: "join_decision",
      title: approved ? "تم قبول انضمامك ✅" : "تم رفض طلب الانضمام ❌",
      body: approved
        ? "تم تفعيل حسابك، يمكنك الآن تسجيل الدخول والبدء بالبيع"
        : data.reason
          ? `السبب: ${data.reason}`
          : "تم رفض طلب انضمامك للشبكة",
      path: approved ? "/app" : "/auth",
      tag: "join-decision",
    });
  });

/** إشعار لمديري الشبكة عند إتمام عملية بيع */
export const notifyNewSale = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z
      .object({
        networkId: z.string().uuid(),
        saleId: z.string().uuid().optional(),
        agentName: z.string().max(120).optional(),
        packageName: z.string().max(120).optional(),
        price: z.number().nonnegative().max(100000000).optional(),
        customerName: z.string().max(120).optional(),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase.rpc("network_admin_push_targets", {
      _network_id: data.networkId,
    });
    if (error) return { sent: 0, failed: 0, skipped: "no-access" };
    const agent = data.agentName || "مندوب";
    const amount = data.price != null ? `${data.price} ﷼` : "";
    const desc = [data.packageName || "باقة", amount, data.customerName].filter(Boolean).join(" · ");
    const tag = data.saleId ? `sale-${data.saleId}` : "new-sale";
    return persistAndDeliverPush(context.supabase, (rows as PushTargetRow[] | null) ?? [], {
      networkId: data.networkId,
      kind: "new_sale",
      title: "عملية بيع جديدة",
      body: `${agent} · ${desc}`,
      path: data.saleId ? `/app/sales?sale=${data.saleId}` : "/app/sales",
      tag,
      ...(data.saleId ? { dedupeKey: tag } : {}),
    });
  });

/** إشعار جماعي من المدير إلى مناديب شبكته */
export const notifyNetworkAgents = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z
      .object({
        networkId: z.string().uuid(),
        title: z.string().min(1).max(80),
        body: z.string().min(1).max(400),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase.rpc("network_agent_push_targets", {
      _network_id: data.networkId,
    });
    if (error) return { sent: 0, failed: 0, skipped: "no-access" };
    return persistAndDeliverPush(context.supabase, (rows as PushTargetRow[] | null) ?? [], {
      networkId: data.networkId,
      kind: "announcement",
      title: data.title,
      body: data.body,
      path: "/app",
      tag: "announcement",
    });
  });

/** إشعار صاحب الشبكة بتسديد عمولة أو تغيير نسبتها؛ يرسله مدير التطبيق ويُبنى النص من بيانات الخادم */
export const notifyCommissionEvent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z
      .object({
        networkId: z.string().uuid(),
        event: z.enum(["settlement", "rate"]),
        settlementId: z.string().uuid().optional(),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const sb = context.supabase;
    const { data: rows, error } = await sb.rpc("commission_push_targets", { _network_id: data.networkId });
    if (error) return { sent: 0, failed: 0, skipped: "no-access" };
    const { data: summary } = await sb.rpc("commission_summary", { _network_id: data.networkId });
    const dues = (summary ?? [])
      .map((r) => `${Number(r.due_total ?? 0).toLocaleString("en-US")} ${r.currency}`)
      .join(" · ");
    let title = "تحديث العمولة";
    let body = `المستحق عليك الآن: ${dues || "0"}`;
    let tag = `commission-rate-${data.networkId}`;
    if (data.event === "settlement" && data.settlementId) {
      const { data: s } = await sb
        .from("commission_settlements")
        .select("amount,currency,network_id")
        .eq("id", data.settlementId)
        .maybeSingle();
      if (!s || s.network_id !== data.networkId) return { sent: 0, failed: 0, skipped: "no-access" };
      title = "تم تسجيل سداد عمولة";
      body = `تم استلام ${Number(s.amount).toLocaleString("en-US")} ${s.currency}. المتبقي: ${dues || "0"}`;
      tag = `commission-pay-${data.settlementId}`;
    } else {
      const { data: st } = await sb
        .from("network_commission_settings")
        .select("rate,is_exempt")
        .eq("network_id", data.networkId)
        .maybeSingle();
      if (st) body = st.is_exempt ? "تم إعفاء شبكتك من العمولة." : `نسبة العمولة الجديدة: ${st.rate}% على المبيعات.`;
      tag = `${tag}-${Date.now()}`;
    }
    return persistAndDeliverPush(sb, (rows as PushTargetRow[] | null) ?? [], {
      networkId: data.networkId,
      kind: "commission",
      title,
      body,
      path: "/app/commissions",
      tag,
      dedupeKey: tag,
    });
  });

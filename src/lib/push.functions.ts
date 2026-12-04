import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { FcmResult } from "./fcm.server";

type PushTargetRow = { user_id: string; token: string | null };

async function persistAndDeliverPush(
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
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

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

  const notificationIdByUser = new Map<string, string>();
  try {
    const insertRows = userIds.map((uid) => ({
      user_id: uid,
      network_id: spec.networkId ?? null,
      kind: spec.kind,
      title: spec.title,
      body: spec.body,
      path: spec.path,
      tag: spec.tag,
      dedupe_key: spec.dedupeKey ?? null,
    }));
    const { data: inserted } = await supabaseAdmin
      .from("user_notifications")
      .upsert(insertRows, {
        onConflict: "user_id,dedupe_key",
        ignoreDuplicates: true,
      })
      .select("id, user_id");
    for (const r of inserted ?? []) {
      if (r.user_id && r.id) notificationIdByUser.set(r.user_id, r.id);
    }
  } catch {
    /* لا نوقف إرسال Push إن تعذر حفظ سجل الإشعار */
  }

  const unreadByUser = new Map<string, number>();
  try {
    const { data: unreadRows } = await supabaseAdmin
      .from("user_notifications")
      .select("user_id")
      .in("user_id", userIds)
      .eq("is_read", false)
      .limit(2000);
    for (const r of unreadRows ?? []) {
      unreadByUser.set(r.user_id, (unreadByUser.get(r.user_id) ?? 0) + 1);
    }
  } catch {
    /* fallback badge = 1 */
  }

  const results = await Promise.all(
    userIds.map((uid) => {
      const tokens = Array.from(tokensByUser.get(uid) ?? []);
      if (tokens.length === 0) return Promise.resolve<FcmResult>({ sent: 0, failed: 0, skipped: "no-tokens" });
      const badgeCount = Math.max(1, unreadByUser.get(uid) ?? 1);
      const notificationId = notificationIdByUser.get(uid);
      return sendFcmToTokens(tokens, {
        title: spec.title,
        body: spec.body,
        path: spec.path,
        tag: spec.tag,
        badgeCount,
        ...(notificationId ? { notificationId } : {}),
      });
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
    return persistAndDeliverPush((rows as PushTargetRow[] | null) ?? [], {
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
    return persistAndDeliverPush((rows as PushTargetRow[] | null) ?? [], {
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
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: req } = await supabaseAdmin
      .from("join_requests")
      .select("id, network_id, agent_full_name, agent_username, status")
      .eq("agent_id", context.userId)
      .eq("status", "PENDING")
      .order("requested_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!req?.network_id) return { sent: 0, failed: 0, skipped: "no-request" };

    const { data: admins } = await supabaseAdmin
      .from("user_roles")
      .select("user_id")
      .eq("role", "admin");
    const adminIds = (admins ?? []).map((r) => r.user_id);
    if (adminIds.length === 0) return { sent: 0, failed: 0, skipped: "no-admins" };

    const [{ data: profs }, { data: net }] = await Promise.all([
      supabaseAdmin
        .from("profiles")
        .select("id")
        .eq("network_id", req.network_id)
        .in("id", adminIds),
      supabaseAdmin
        .from("networks")
        .select("owner_id")
        .eq("id", req.network_id)
        .maybeSingle(),
    ]);
    const targetIdSet = new Set((profs ?? []).map((p) => p.id));
    if (net?.owner_id && adminIds.includes(net.owner_id)) targetIdSet.add(net.owner_id);
    const targetIds = Array.from(targetIdSet);
    if (targetIds.length === 0) return { sent: 0, failed: 0, skipped: "no-admins" };

    const { data: rows } = await supabaseAdmin
      .from("device_tokens")
      .select("user_id, token")
      .in("user_id", targetIds);
    const targets: PushTargetRow[] = targetIds.flatMap<PushTargetRow>((uid) => {
      const userTokens = (rows ?? []).filter((r) => r.user_id === uid);
      return userTokens.length > 0
        ? userTokens.map((r) => ({ user_id: uid, token: r.token }))
        : [{ user_id: uid, token: null }];
    });

    const who = data.fullName || req.agent_full_name || req.agent_username || "مندوب";
    return persistAndDeliverPush(targets, {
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
    return persistAndDeliverPush((rows as PushTargetRow[] | null) ?? [], {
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
    return persistAndDeliverPush((rows as PushTargetRow[] | null) ?? [], {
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
    return persistAndDeliverPush((rows as PushTargetRow[] | null) ?? [], {
      networkId: data.networkId,
      kind: "announcement",
      title: data.title,
      body: data.body,
      path: "/app",
      tag: "announcement",
    });
  });

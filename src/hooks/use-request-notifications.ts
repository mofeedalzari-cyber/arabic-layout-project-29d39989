import { useEffect, useRef } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { cleanPhoneLike } from "@/lib/format";
import { ensureNotificationPermission, systemNotify } from "@/lib/system-notify";
import { isNativePushRegistered } from "@/lib/push-notifications";

/**
 * تنبيهات صوتية + إشعارات فورية:
 * - للمدير: عند وصول طلب سحب جديد
 * - للمندوب: عند اعتماد/رفض طلبه
 */
type Tone = "new" | "approve" | "reject";

function playTone(kind: Tone) {
  try {
    const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!AC) return;
    const ctx: AudioContext = new AC();
    const play = (freq: number, start: number, dur: number, type: OscillatorType = "sine") => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      osc.connect(gain);
      gain.connect(ctx.destination);
      const t0 = ctx.currentTime + start;
      gain.gain.setValueAtTime(0, t0);
      gain.gain.linearRampToValueAtTime(0.35, t0 + 0.02);
      gain.gain.linearRampToValueAtTime(0, t0 + dur);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    };
    if (kind === "new") {
      // دينج-دونج
      play(880, 0, 0.18);
      play(660, 0.2, 0.22);
      setTimeout(() => ctx.close().catch(() => {}), 700);
    } else if (kind === "approve") {
      // نغمة صاعدة مبهجة (قبول)
      play(660, 0, 0.14);
      play(880, 0.14, 0.14);
      play(1175, 0.28, 0.22);
      setTimeout(() => ctx.close().catch(() => {}), 900);
    } else {
      // نغمة هابطة خشنة (رفض)
      play(420, 0, 0.22, "square");
      play(260, 0.24, 0.32, "square");
      setTimeout(() => ctx.close().catch(() => {}), 900);
    }
  } catch {
    // ignore
  }
}

async function nativeVibrate(pattern: number[] = [120, 60, 120]) {
  try {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      (navigator as any).vibrate?.(pattern);
    }
  } catch {
    // ignore
  }
}

export function useRequestNotifications() {
  const { profile, role, user } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const networkId = profile?.network_id ?? null;
  const userId = user?.id ?? null;
  const seenAdmin = useRef<Set<string>>(new Set());
  const seenAgent = useRef<Map<string, string>>(new Map());

  // طلب إذن الإشعارات مرة واحدة بعد تسجيل الدخول
  useEffect(() => {
    if (!userId) return;
    void ensureNotificationPermission();
  }, [userId]);

  // تحديث فوري لسجل الإشعارات وعداد الأيقونة عند وصول أو قراءة أي إشعار
  useEffect(() => {
    if (!userId) return;
    const channel = supabase
      .channel(`user-notifications-${userId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "user_notifications",
          filter: `user_id=eq.${userId}`,
        },
        () => {
          qc.invalidateQueries({ queryKey: ["user-notifications"] });
          qc.invalidateQueries({ queryKey: ["notifications-count"] });
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, qc]);

  // Admin: طلبات جديدة
  useEffect(() => {
    if (role !== "admin" || !networkId) return;

    const channel = supabase
      .channel(`admin-card-requests-${networkId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "card_requests",
          filter: `network_id=eq.${networkId}`,
        },
        (payload: any) => {
          const row = payload?.new;
          const id = row?.id as string | undefined;
          if (!id || seenAdmin.current.has(id)) return;
          seenAdmin.current.add(id);

          const agent = row?.agent_full_name || cleanPhoneLike(row?.agent_username) || "مندوب";
          const pkg = row?.package_name ?? "باقة";
          const qty = row?.quantity ?? "";

          playTone("new");
          void nativeVibrate();

          if (!isNativePushRegistered()) {
            void systemNotify({
              title: "طلب سحب جديد",
              body: `${agent} · ${pkg} · الكمية: ${qty}`,
              largeBody: `طلب سحب كروت جديد من ${agent}\nالباقة: ${pkg}\nالكمية: ${qty}`,
              path: "/app/requests",
              tag: `req-${id}`,
            });
          }

          toast.success(`طلب سحب جديد — ${agent}`, {
            description: `${pkg} · الكمية: ${qty}`,
            duration: 2000,
            action: {
              label: "عرض",
              onClick: () => navigate({ to: "/app/requests" }),
            },
          });

          qc.invalidateQueries({ queryKey: ["card-requests"] });
          qc.invalidateQueries({ queryKey: ["requests"] });
          qc.invalidateQueries({ queryKey: ["user-notifications"] });
          qc.invalidateQueries({ queryKey: ["notifications-count"] });
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [role, networkId, navigate, qc]);

  // Admin: طلبات انضمام مندوب جديد
  useEffect(() => {
    if (role !== "admin" || !networkId) return;

    const channel = supabase
      .channel(`admin-join-requests-${networkId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "join_requests",
          filter: `network_id=eq.${networkId}`,
        },
        (payload: any) => {
          const row = payload?.new;
          const id = row?.id as string | undefined;
          if (!id || seenAdmin.current.has(id)) return;
          seenAdmin.current.add(id);

          playTone("new");
          void nativeVibrate();

          const joinAgent = row?.agent_full_name || cleanPhoneLike(row?.agent_username) || "مندوب";
          if (!isNativePushRegistered()) {
            void systemNotify({
              title: "طلب انضمام جديد",
              body: joinAgent,
              largeBody: `طلب انضمام مندوب جديد: ${joinAgent}`,
              path: "/app/join-requests",
              tag: `join-${id}`,
            });
          }

          toast.success("طلب انضمام جديد 👤", {
            description: row?.agent_full_name || cleanPhoneLike(row?.agent_username) || "مندوب",
            duration: 2500,
            action: { label: "عرض", onClick: () => navigate({ to: "/app/join-requests" }) },
          });

          qc.invalidateQueries({ queryKey: ["join-requests"] });
          qc.invalidateQueries({ queryKey: ["user-notifications"] });
          qc.invalidateQueries({ queryKey: ["notifications-count"] });
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [role, networkId, navigate, qc]);

  // Admin: عملية بيع جديدة
  useEffect(() => {
    if (role !== "admin" || !networkId) return;

    const channel = supabase
      .channel(`admin-sales-${networkId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "sales",
          filter: `network_id=eq.${networkId}`,
        },
        (payload: any) => {
          const row = payload?.new;
          const id = row?.id as string | undefined;
          if (!id || seenAdmin.current.has(id)) return;
          seenAdmin.current.add(id);

          const agent = row?.agent_full_name || cleanPhoneLike(row?.agent_username) || "مندوب";
          const pkg = row?.package_name ?? "باقة";
          const price = row?.price != null ? `${row.price} ﷼` : "";
          const buyer = row?.buyer_name || "";
          const desc = [pkg, price, buyer].filter(Boolean).join(" · ");

          playTone("approve");
          void nativeVibrate([80, 40, 80]);

          if (!isNativePushRegistered()) {
            void systemNotify({
              title: "عملية بيع جديدة",
              body: `${agent} · ${desc}`,
              largeBody: `عملية بيع جديدة من ${agent}\nالباقة: ${pkg}\nالمبلغ: ${price || "—"}\nالزبون: ${buyer || "—"}`,
              path: `/app/sales?sale=${id}`,
              tag: `sale-${id}`,
            });
          }

          toast.success(`عملية بيع جديدة — ${agent}`, {
            description: desc,
            duration: 2500,
            action: {
              label: "الفاتورة",
              onClick: () => navigate({ to: "/app/sales", search: { sale: id } }),
            },
          });

          qc.invalidateQueries({ queryKey: ["sales"] });
          qc.invalidateQueries({ queryKey: ["dash-sales-all"] });
          qc.invalidateQueries({ queryKey: ["user-notifications"] });
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [role, networkId, navigate, qc]);

  // Agent: قبول/رفض الطلب
  useEffect(() => {
    if (role !== "agent" || !userId) return;

    const channel = supabase
      .channel(`agent-card-requests-${userId}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "card_requests",
          filter: `agent_id=eq.${userId}`,
        },
        (payload: any) => {
          const row = payload?.new;
          const id = row?.id as string | undefined;
          const status = row?.status as string | undefined;
          if (!id || !status) return;
          if (status !== "APPROVED" && status !== "REJECTED") return;
          if (seenAgent.current.get(id) === status) return;
          seenAgent.current.set(id, status);

          const pkg = row?.package_name ?? "باقة";
          const qty = row?.approved_quantity ?? row?.quantity ?? "";

          if (status === "APPROVED") {
            playTone("approve");
            void nativeVibrate([80, 40, 80]);
            if (!isNativePushRegistered()) {
              void systemNotify({
                title: "تم قبول طلبك ✅",
                body: `${pkg} · الكمية: ${qty}`,
                largeBody: `تم قبول طلب سحب الكروت ✅\nالباقة: ${pkg}\nالكمية: ${qty}`,
                path: "/app/cabin",
                tag: `dec-${id}`,
              });
            }
            toast.success("تم قبول طلبك ✅", {
              description: `${pkg} · الكمية: ${qty}`,
              duration: 2500,
              action: { label: "عرض", onClick: () => navigate({ to: "/app/cabin" }) },
            });
          } else {
            playTone("reject");
            void nativeVibrate([200, 80, 200]);
            const rejectBody = row?.reject_reason ? `السبب: ${row.reject_reason}` : `${pkg} · الكمية: ${qty}`;
            if (!isNativePushRegistered()) {
              void systemNotify({
                title: "تم رفض طلبك ❌",
                body: rejectBody,
                largeBody: `تم رفض طلب سحب الكروت ❌\n${rejectBody}`,
                path: "/app/requests",
                tag: `dec-${id}`,
              });
            }
            toast.error("تم رفض طلبك ❌", {
              description: row?.reject_reason
                ? `السبب: ${row.reject_reason}`
                : `${pkg} · الكمية: ${qty}`,
              duration: 3000,
              action: { label: "عرض", onClick: () => navigate({ to: "/app/requests" }) },
            });
          }

          qc.invalidateQueries({ queryKey: ["card-requests"] });
          qc.invalidateQueries({ queryKey: ["requests"] });
          qc.invalidateQueries({ queryKey: ["agent-cabin"] });
          qc.invalidateQueries({ queryKey: ["user-notifications"] });
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [role, userId, navigate, qc]);

  // تنبيهات المدير الجماعية للمناديب
  useEffect(() => {
    if (!networkId || role === "admin") return;

    const channel = supabase
      .channel(`announcements-${networkId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "announcements",
          filter: `network_id=eq.${networkId}`,
        },
        (payload: any) => {
          const row = payload?.new;
          const id = row?.id as string | undefined;
          if (!id || seenAdmin.current.has(id)) return;
          seenAdmin.current.add(id);

          const title = (row?.title as string) || "تنبيه من الإدارة";
          const body = (row?.body as string) || "";

          playTone("new");
          void nativeVibrate();

          if (!isNativePushRegistered()) {
            void systemNotify({
              title,
              body,
              largeBody: body,
              path: "/app",
              tag: `ann-${id}`,
            });
          }

          toast.info(title, { description: body, duration: 6000 });
          qc.invalidateQueries({ queryKey: ["user-notifications"] });
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [role, networkId]);

  // خطة بديلة: استعلام دوري كل 20 ثانية.
  // في الأندرويد يُقطع اتصال الويب سوكت أحيانًا بصمت (بعد إغلاق الشاشة أو ضعف
  // الشبكة)، فلا تصل الأحداث إلا بعد إعادة تشغيل الإنترنت. هذا الاستعلام
  // يضمن ظهور الإشعارات حتى لو تعطّل التحديث الفوري.
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (role !== "admin" || !networkId) return;

    const since = new Date().toISOString();
    let stopped = false;

    const poll = async () => {
      if (stopped) return;
      if (document.visibilityState === "hidden") return;
      try {
        const [reqs, joins, sls] = await Promise.all([
          supabase
            .from("card_requests")
            .select("id, agent_full_name, agent_username, package_name, quantity")
            .eq("network_id", networkId)
            .eq("status", "PENDING")
            .gt("created_at", since)
            .limit(20),
          supabase
            .from("join_requests")
            .select("id, agent_full_name, agent_username")
            .eq("network_id", networkId)
            .gt("requested_at", since)
            .limit(20),
          supabase
            .from("sales")
            .select("id, agent_full_name, agent_username, package_name, price, buyer_name")
            .eq("network_id", networkId)
            .gt("sold_at", since)
            .limit(20),
        ]);

        if (reqs.error || joins.error || sls.error) {
          console.warn("Notification fallback read failed; live subscriptions remain active.");
        }

        for (const row of (reqs.data ?? []) as any[]) {
          if (seenAdmin.current.has(row.id)) continue;
          seenAdmin.current.add(row.id);
          const agent = row.agent_full_name || cleanPhoneLike(row.agent_username) || "مندوب";
          playTone("new");
          void nativeVibrate();
          if (!isNativePushRegistered()) {
            void systemNotify({
              title: "طلب سحب جديد",
              body: `${agent} · ${row.package_name ?? "باقة"} · الكمية: ${row.quantity ?? ""}`,
              largeBody: `طلب سحب كروت جديد من ${agent}\nالباقة: ${row.package_name ?? "باقة"}\nالكمية: ${row.quantity ?? ""}`,
              path: "/app/requests",
              tag: `req-${row.id}`,
            });
          }
          qc.invalidateQueries({ queryKey: ["card-requests"] });
          qc.invalidateQueries({ queryKey: ["requests"] });
          qc.invalidateQueries({ queryKey: ["user-notifications"] });
        }

        for (const row of (joins.data ?? []) as any[]) {
          if (seenAdmin.current.has(row.id)) continue;
          seenAdmin.current.add(row.id);
          const agent = row.agent_full_name || cleanPhoneLike(row.agent_username) || "مندوب";
          playTone("new");
          void nativeVibrate();
          if (!isNativePushRegistered()) {
            void systemNotify({
              title: "طلب انضمام جديد",
              body: agent,
              largeBody: `طلب انضمام مندوب جديد: ${agent}`,
              path: "/app/join-requests",
              tag: `join-${row.id}`,
            });
          }
          qc.invalidateQueries({ queryKey: ["join-requests"] });
          qc.invalidateQueries({ queryKey: ["user-notifications"] });
        }

        for (const row of (sls.data ?? []) as any[]) {
          if (seenAdmin.current.has(row.id)) continue;
          seenAdmin.current.add(row.id);
          const agent = row.agent_full_name || cleanPhoneLike(row.agent_username) || "مندوب";
          const price = row.price != null ? `${row.price} ﷼` : "";
          const desc = [row.package_name, price, row.buyer_name].filter(Boolean).join(" · ");
          playTone("approve");
          void nativeVibrate([80, 40, 80]);
          if (!isNativePushRegistered()) {
            void systemNotify({
              title: "عملية بيع جديدة",
              body: `${agent} · ${desc}`,
              largeBody: `عملية بيع جديدة من ${agent}\nالباقة: ${row.package_name ?? "—"}\nالمبلغ: ${price || "—"}\nالزبون: ${row.buyer_name || "—"}`,
              path: `/app/sales?sale=${row.id}`,
              tag: `sale-${row.id}`,
            });
          }
          qc.invalidateQueries({ queryKey: ["sales"] });
          qc.invalidateQueries({ queryKey: ["user-notifications"] });
        }
      } catch {
        /* ignore */
      }
    };

    const timer = setInterval(poll, 20_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") void poll();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onVisible);

    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onVisible);
    };
  }, [role, networkId, qc]);
}

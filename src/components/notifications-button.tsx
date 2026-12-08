import { useEffect, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCheck, Inbox, UserPlus, ShieldAlert, CreditCard } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/lib/auth-context";
import { supabase } from "@/integrations/supabase/client";
import { setAppBadge, removeDeliveredForIds, clearDeliveredNotifications } from "@/lib/app-badge";
import { parseNotificationPath } from "@/lib/notification-dedupe";
import { markMyNotificationsRead } from "@/lib/push.functions";

type UserNotificationRow = {
  id: string;
  title: string;
  body: string;
  path: string;
  kind: string;
  is_read: boolean;
  created_at: string;
};

export function NotificationsButton() {
  const { role, profile, isSuperadmin } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);

  const networkId = profile?.network_id ?? null;
  const userId = profile?.id ?? null;

  const { data: unreadData = { unreadCount: 0, recent: [] as UserNotificationRow[] } } = useQuery({
    queryKey: ["user-notifications", userId],
    queryFn: async () => {
      if (!userId) return { unreadCount: 0, recent: [] as UserNotificationRow[] };
      const [{ count }, { data: rows }] = await Promise.all([
        supabase
          .from("user_notifications")
          .select("id", { count: "exact", head: true })
          .eq("user_id", userId)
          .eq("is_read", false),
        supabase
          .from("user_notifications")
          .select("id, title, body, path, kind, is_read, created_at")
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
          .limit(15),
      ]);
      return {
        unreadCount: count ?? 0,
        recent: (rows ?? []) as UserNotificationRow[],
      };
    },
    refetchInterval: 60_000,
    enabled: !!userId,
  });

  const { data: counts = { total: 0, requests: 0, joins: 0, pendingAgent: 0, inactiveNetworks: 0 } } =
    useQuery({
      queryKey: ["notifications-count", role, networkId, profile?.id, isSuperadmin],
      queryFn: async () => {
        const base = { total: 0, requests: 0, joins: 0, pendingAgent: 0, inactiveNetworks: 0 };

        if (isSuperadmin) {
          const { count } = await supabase
            .from("networks")
            .select("id", { count: "exact", head: true })
            .eq("is_active", false);
          base.inactiveNetworks = count ?? 0;
          base.total = base.inactiveNetworks;
          return base;
        }

        if (role === "admin" && networkId) {
          const [{ count: reqCount }, { count: joinCount }] = await Promise.all([
            supabase
              .from("card_requests")
              .select("id", { count: "exact", head: true })
              .eq("network_id", networkId)
              .eq("status", "PENDING"),
            supabase
              .from("join_requests")
              .select("id", { count: "exact", head: true })
              .eq("network_id", networkId)
              .eq("status", "PENDING"),
          ]);
          base.requests = reqCount ?? 0;
          base.joins = joinCount ?? 0;
          base.total = base.requests + base.joins;
          return base;
        }

        if (role === "agent" && profile?.id) {
          const { count } = await supabase
            .from("card_requests")
            .select("id", { count: "exact", head: true })
            .eq("agent_id", profile.id)
            .eq("status", "PENDING");
          base.pendingAgent = count ?? 0;
          base.total = base.pendingAgent;
          return base;
        }

        return base;
      },
      refetchInterval: 60_000,
      enabled: !!profile,
    });

  // تحديث فوري عند وصول إشعار Push أو فتحه أو عودة التطبيق
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onPush = () => {
      void qc.invalidateQueries({ queryKey: ["user-notifications"] });
      void qc.invalidateQueries({ queryKey: ["notifications-count"] });
    };
    window.addEventListener("karti:notification-received", onPush);
    return () => window.removeEventListener("karti:notification-received", onPush);
  }, [qc]);

  // The red badge must always mirror persisted unread notifications only.
  // Workflow counters (pending requests/networks) remain visible in their rows.
  const badgeTotal = unreadData.unreadCount;

  // شارة العدد الحقيقي للإشعارات غير المقروءة على أيقونة التطبيق
  useEffect(() => {
    // أيقونة التطبيق تعرض الإشعارات غير المقروءة فقط، مطابقةً لقاعدة البيانات
    void setAppBadge(unreadData.unreadCount);
  }, [unreadData.unreadCount]);

  const markOneRead = async (n: UserNotificationRow) => {
    setOpen(false);
    if (!n.is_read) {
      const remaining = await markMyNotificationsRead({ data: { ids: [n.id] } });
      if (typeof remaining === "number") void setAppBadge(remaining);
      void removeDeliveredForIds([n.id]);
      void qc.invalidateQueries({ queryKey: ["user-notifications"] });
      void qc.invalidateQueries({ queryKey: ["notifications-count"] });
    }
    const parsed = parseNotificationPath(n.path);
    if (parsed) {
      void navigate(
        parsed.search ? ({ to: parsed.to as any, search: parsed.search as any }) : ({ to: parsed.to as any }),
      );
    }
  };

  const markAllRead = async () => {
    const remaining = await markMyNotificationsRead({ data: {} });
    const next = typeof remaining === "number" ? remaining : 0;
    void setAppBadge(next);
    if (next === 0) void clearDeliveredNotifications();
    void qc.invalidateQueries({ queryKey: ["user-notifications"] });
    void qc.invalidateQueries({ queryKey: ["notifications-count"] });
  };

  const items: { to: string; label: string; count: number; icon: typeof Inbox }[] = [];

  if (isSuperadmin) {
    items.push({
      to: "/app/superadmin",
      label: "شبكات بانتظار الموافقة",
      count: counts.inactiveNetworks,
      icon: ShieldAlert,
    });
  } else if (role === "admin" && networkId) {
    items.push({
      to: "/app/requests",
      label: "طلبات سحب كروت",
      count: counts.requests,
      icon: CreditCard,
    });
    items.push({
      to: "/app/join-requests",
      label: "طلبات انضمام مندوبين",
      count: counts.joins,
      icon: UserPlus,
    });
  } else if (role === "agent") {
    items.push({
      to: "/app/requests",
      label: "طلباتي قيد الانتظار",
      count: counts.pendingAgent,
      icon: CreditCard,
    });
  }

  const timeAgo = (iso: string) => {
    const diff = Math.max(0, Date.now() - new Date(iso).getTime());
    const m = Math.floor(diff / 60000);
    if (m < 1) return "الآن";
    if (m < 60) return `منذ ${m} د`;
    const h = Math.floor(m / 60);
    if (h < 24) return `منذ ${h} س`;
    const d = Math.floor(h / 24);
    if (d < 7) return `منذ ${d} يوم`;
    return new Date(iso).toLocaleDateString("ar", { day: "numeric", month: "short" });
  };
  const activeItems = items.filter((it) => it.count > 0);

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="rounded-xl relative" aria-label="الإشعارات">
          <Bell className="h-5 w-5" />
          {badgeTotal > 0 && (
            <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] flex items-center justify-center rounded-full bg-destructive text-destructive-foreground text-[10px] font-bold px-1 ring-2 ring-background">
              {badgeTotal > 99 ? "99+" : badgeTotal}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[22rem] max-w-[calc(100vw-1rem)] p-0 rounded-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-2 px-4 py-3 bg-primary/5 border-b">
          <div className="flex items-center gap-2 min-w-0">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
              <Bell className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <div className="text-sm font-bold">الإشعارات</div>
              <div className="text-[11px] text-muted-foreground">
                {unreadData.unreadCount > 0 ? `${unreadData.unreadCount} غير مقروء` : "كل الإشعارات مقروءة"}
              </div>
            </div>
          </div>
          {unreadData.unreadCount > 0 && (
            <button
              type="button"
              onClick={() => void markAllRead()}
              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-background border px-2.5 py-1 text-xs font-medium text-primary hover:bg-primary/10"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              تحديد الكل كمقروء
            </button>
          )}
        </div>

        <div className="max-h-[65vh] overflow-y-auto">
          {activeItems.length > 0 && (
            <div className="p-2 border-b">
              <DropdownMenuLabel className="px-2 pb-1 text-[11px] font-semibold text-muted-foreground">بانتظار إجراء</DropdownMenuLabel>
              {activeItems.map((it) => {
                const Icon = it.icon;
                return (
                  <DropdownMenuItem key={it.to} asChild className="cursor-pointer rounded-xl p-0">
                    <Link to={it.to} onClick={() => setOpen(false)} className="flex items-center gap-3 w-full px-2 py-2">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="flex-1 min-w-0 truncate text-sm font-medium">{it.label}</span>
                      <span className="inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-primary px-2 text-xs font-bold text-primary-foreground">
                        {it.count}
                      </span>
                    </Link>
                  </DropdownMenuItem>
                );
              })}
            </div>
          )}

          {unreadData.recent.length > 0 && (
            <div className="p-2">
              <DropdownMenuLabel className="px-2 pb-1 text-[11px] font-semibold text-muted-foreground">آخر الإشعارات</DropdownMenuLabel>
              {unreadData.recent.map((n) => (
                <DropdownMenuItem
                  key={n.id}
                  onClick={() => void markOneRead(n)}
                  className={`cursor-pointer rounded-xl px-2 py-2.5 mb-1 items-start gap-3 ${n.is_read ? "" : "bg-primary/5"}`}
                >
                  <span className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${n.is_read ? "bg-muted text-muted-foreground" : "bg-primary/15 text-primary"}`}>
                    <Bell className="h-4 w-4" />
                  </span>
                  <div className="flex-1 min-w-0 text-right">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`truncate text-sm ${n.is_read ? "font-medium text-muted-foreground" : "font-bold text-foreground"}`}>
                        {n.title}
                      </span>
                      {!n.is_read && <span className="h-2 w-2 rounded-full bg-destructive shrink-0" />}
                    </div>
                    {n.body && (
                      <p className="mt-0.5 text-xs text-muted-foreground line-clamp-2 leading-relaxed">{n.body}</p>
                    )}
                    <span className="mt-1 block text-[10px] text-muted-foreground/80">{timeAgo(n.created_at)}</span>
                  </div>
                </DropdownMenuItem>
              ))}
            </div>
          )}

          {activeItems.length === 0 && unreadData.recent.length === 0 && (
            <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
                <Inbox className="h-6 w-6" />
              </span>
              <div className="text-sm font-medium">لا توجد إشعارات جديدة</div>
              <div className="text-xs text-muted-foreground">ستظهر هنا الإشعارات فور وصولها</div>
            </div>
          )}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

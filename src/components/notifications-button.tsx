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
  DropdownMenuSeparator,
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

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="rounded-xl relative" aria-label="الإشعارات">
          <Bell className="h-5 w-5" />
          {badgeTotal > 0 && (
            <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] flex items-center justify-center rounded-full bg-destructive text-destructive-foreground text-[10px] font-bold px-1">
              {badgeTotal > 99 ? "99+" : badgeTotal}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-72 max-h-[75vh] overflow-y-auto">
        <DropdownMenuLabel className="flex items-center justify-between text-right">
          <span>الإشعارات</span>
          {unreadData.unreadCount > 0 && (
            <button
              type="button"
              onClick={() => void markAllRead()}
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              قراءة الكل
            </button>
          )}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {items.map((it) => {
          const Icon = it.icon;
          return (
            <DropdownMenuItem key={it.to} asChild className="text-right cursor-pointer">
              <Link to={it.to} onClick={() => setOpen(false)} className="flex items-center justify-between w-full">
                <div className="flex items-center gap-2">
                  <Icon className="h-4 w-4 text-muted-foreground" />
                  <span>{it.label}</span>
                </div>
                {it.count > 0 && (
                  <span className="mr-auto ml-0 inline-flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-primary/10 px-1.5 text-xs font-semibold text-primary">
                    {it.count}
                  </span>
                )}
              </Link>
            </DropdownMenuItem>
          );
        })}
        {unreadData.recent.length > 0 && (
          <>
            <DropdownMenuSeparator />
            {unreadData.recent.map((n) => (
              <DropdownMenuItem
                key={n.id}
                onClick={() => void markOneRead(n)}
                className="flex flex-col items-start gap-0.5 text-right cursor-pointer py-2"
              >
                <div className="flex items-center justify-between w-full gap-2">
                  <span className={n.is_read ? "text-xs font-medium text-muted-foreground" : "text-xs font-bold text-foreground"}>
                    {n.title}
                  </span>
                  {!n.is_read && <span className="h-2 w-2 rounded-full bg-destructive shrink-0" />}
                </div>
                {n.body && (
                  <span className="text-[11px] text-muted-foreground line-clamp-2 w-full text-right">
                    {n.body}
                  </span>
                )}
              </DropdownMenuItem>
            ))}
          </>
        )}
        {items.every((it) => it.count === 0) && unreadData.recent.length === 0 && (
          <div className="px-2 py-4 text-center text-sm text-muted-foreground">
            لا توجد إشعارات جديدة
          </div>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

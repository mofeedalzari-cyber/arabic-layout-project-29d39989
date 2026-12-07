import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { clearAppBadge, syncAppBadgeFromDb } from "@/lib/app-badge";

/**
 * Keeps the native launcher badge tied to the database, rather than to an
 * open WebSocket or to whichever screen the user last visited.
 */
export function useUnreadNotificationBadge() {
  const { user } = useAuth();
  const userId = user?.id ?? null;

  useEffect(() => {
    let disposed = false;
    let removeNativeResume: (() => void) | undefined;

    const sync = async () => {
      if (!userId) {
        await clearAppBadge();
        return;
      }
      const count = await syncAppBadgeFromDb(userId);
      if (!disposed && typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("karti:badge-synced", { detail: { count } }));
      }
    };

    void sync();
    if (!userId) return () => { disposed = true; };

    const channel = supabase
      .channel(`karti-badge-${userId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "user_notifications",
          filter: `user_id=eq.${userId}`,
        },
        () => void sync(),
      )
      .subscribe();

    const onVisibleOrOnline = () => {
      if (typeof document === "undefined" || document.visibilityState === "visible") void sync();
    };
    window.addEventListener("online", onVisibleOrOnline);
    document.addEventListener("visibilitychange", onVisibleOrOnline);

    void import("@capacitor/app")
      .then(async ({ App }) => {
        const handle = await App.addListener("appStateChange", ({ isActive }) => {
          if (isActive) void sync();
        });
        if (disposed) await handle.remove();
        else removeNativeResume = () => void handle.remove();
      })
      .catch(() => {
        /* Browser preview: visibility and online handlers are sufficient. */
      });

    return () => {
      disposed = true;
      window.removeEventListener("online", onVisibleOrOnline);
      document.removeEventListener("visibilitychange", onVisibleOrOnline);
      void supabase.removeChannel(channel);
      removeNativeResume?.();
    };
  }, [userId]);
}

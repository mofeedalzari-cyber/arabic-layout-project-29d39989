import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/**
 * نسخة احتياطية كاملة لشبكة محددة — لمدير التطبيق (superadmin) فقط.
 * تتحقق من الدور عبر عميل المستخدم، وتقرأ البيانات عبر دالة قاعدة بيانات محمية لمدير التطبيق فقط.
 */
export const superadminBackupNetwork = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { networkId: string }) => data)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const networkId = String(data.networkId || "");
    if (!networkId) throw new Error("لم يتم تحديد الشبكة");

    const { data: isSuper, error: roleErr } = await supabase.rpc("has_role", {
      _user_id: userId,
      _role: "superadmin",
    });
    if (roleErr) throw new Error(roleErr.message);
    if (!isSuper) throw new Error("غير مصرح");

    // Read under the app admin's own session; the database function re-checks the role.
    const { data: dump, error: dumpErr } = await supabase.rpc("superadmin_export_network", {
      _network_id: networkId,
    });
    if (dumpErr) {
      throw new Error(dumpErr.message.includes("NETWORK_NOT_FOUND") ? "الشبكة غير موجودة" : "تعذر إنشاء النسخة الاحتياطية");
    }
    const d = (dump ?? {}) as Record<string, any>;
    const list = (k: string): any[] => (Array.isArray(d[k]) ? d[k] : []);
    const network = d["network"];
    if (!network) throw new Error("الشبكة غير موجودة");
    const packages = list("packages");
    const cards = list("cards");
    const sales = list("sales");
    const cardRequests = list("card_requests");
    const requestPayments = list("request_payments");
    const joinRequests = list("join_requests");
    const profiles = list("profiles");
    const userRoles = list("user_roles");
    const customers = list("customers");
    const customerPayments = list("customer_payments");
    const mikrotiks = list("mikrotiks");

    return {
      exported_at: new Date().toISOString(),
      kind: "superadmin-network-backup",
      network,
      packages,
      cards,
      sales,
      card_requests: cardRequests,
      request_payments: requestPayments,
      join_requests: joinRequests,
      profiles,
      user_roles: userRoles,
      customers,
      customer_payments: customerPayments,
      mikrotiks,
      counts: {
        packages: packages.length,
        cards: cards.length,
        sales: sales.length,
        agents: profiles.length,
        customers: customers.length,
      },
    };
  });

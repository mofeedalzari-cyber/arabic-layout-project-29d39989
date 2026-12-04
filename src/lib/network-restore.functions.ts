import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertNetworkRestoreAccess } from "./network-restore-access";

/**
 * Restore a previously downloaded backup JSON into the caller's own network.
 *
 * All privileged work runs through SECURITY DEFINER RPCs that verify the caller
 * is an admin owning the target network:
 *   - restore_profile_index()  -> current profiles + taken usernames
 *   - restore_wipe_my_network() -> clears the network's existing data
 *   - restore_create_agent()    -> recreates missing agents as inactive accounts
 *   - restore_insert_rows()     -> inserts rows, forcing the caller's network_id
 * No SUPABASE_SERVICE_ROLE_KEY is needed.
 */
export const restoreMyNetwork = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { payload: any }) => data)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const payload = data?.payload;
    if (!payload || typeof payload !== "object") throw new Error("ملف غير صالح");
    if (!payload.network || typeof payload.network !== "object") {
      throw new Error("الملف لا يحتوي بيانات شبكة");
    }

    // Check ownership without mutating anything: an admin role alone is not
    // enough when the original network has been removed.
    const [roleResult, networkResult] = await Promise.all([
      supabase.rpc("has_role", { _user_id: userId, _role: "admin" }),
      supabase.from("networks").select("id").eq("owner_id", userId).maybeSingle(),
    ]);
    if (roleResult.error) throw new Error(roleResult.error.message);
    if (networkResult.error) throw new Error(networkResult.error.message);

    let isAdmin = roleResult.data === true;
    let ownedNetworkId: string | null = networkResult.data?.id ?? null;
    let createdNetwork = false;

    // No owned network: create one from the backup and bind it to this account.
    if (!ownedNetworkId) {
      const net = payload.network;
      const baseName = String(net.name ?? "").trim() || "شبكة مستعادة";
      let lastErr = "";
      for (let i = 0; i < 5 && !ownedNetworkId; i++) {
        const name = i === 0 ? baseName : `${baseName} (${i + 1})`;
        const { data: newId, error } = await supabase.rpc("create_my_network", { _name: name });
        if (!error && newId) {
          ownedNetworkId = String(newId);
          break;
        }
        lastErr = error?.message ?? "";
        if (!lastErr.includes("NETWORK_NAME_TAKEN")) break;
      }
      if (!ownedNetworkId) throw new Error(`تعذر إنشاء الشبكة من النسخة: ${lastErr}`);
      createdNetwork = true;
      const extra: Record<string, any> = {};
      for (const k of ["description", "currency", "primary_color", "secondary_color", "logo_url", "cover_url"]) {
        if (net[k] != null) extra[k] = net[k];
      }
      if (Object.keys(extra).length) {
        await supabase.from("networks").update(extra).eq("id", ownedNetworkId);
      }
      const { data: roleAfter } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
      isAdmin = roleAfter === true;
    }

    assertNetworkRestoreAccess(isAdmin, ownedNetworkId);

    // Bind to the client — a detached supabase.rpc loses `this` and throws
    // "Cannot read properties of undefined (reading 'rest')".
    const rpc = (supabase.rpc as any).bind(supabase) as any;

    const { data: index, error: idxErr } = await rpc("restore_profile_index");
    if (idxErr) throw new Error(idxErr.message);
    const netProfiles: any[] = index?.network_profiles ?? [];
    const usedUsernames = new Set<string>(
      (index?.usernames ?? []).map((u: any) => String(u)).filter(Boolean),
    );

    const { data: wiped, error: wipeErr } = await rpc("restore_wipe_my_network");
    if (wipeErr) throw new Error(wipeErr.message);
    const networkId = String(wiped?.network_id ?? "");
    if (!networkId) throw new Error("لا توجد شبكة مرتبطة بحسابك");

    const genId = () =>
      (globalThis.crypto as any)?.randomUUID?.() ??
      "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
      });

    const cleanPhone = (value: any) => String(value ?? "").replace(/\D/g, "");

    const allowedUserIds = new Set<string>([userId, ...netProfiles.map((p) => String(p.id))]);
    const usernameToId = new Map<string, string>();
    const phoneToId = new Map<string, string>();
    const namePhoneToId = new Map<string, string>();
    for (const p of netProfiles) {
      if (p?.username) usernameToId.set(String(p.username), p.id);
      const phoneKey = cleanPhone(p?.phone);
      if (phoneKey) phoneToId.set(phoneKey, p.id);
      if (p?.full_name && phoneKey)
        namePhoneToId.set(`${String(p.full_name).trim()}::${phoneKey}`, p.id);
    }

    const oldIdToProfile = new Map<string, any>();
    const backupProfiles = Array.isArray(payload.profiles) ? payload.profiles : [];
    for (const p of backupProfiles) {
      if (p?.id) oldIdToProfile.set(String(p.id), p);
    }

    const findExistingProfileId = (oldId: any): string | null => {
      if (oldId == null) return null;
      const oldKey = String(oldId);
      if (allowedUserIds.has(oldKey)) return oldKey;
      const prof = oldIdToProfile.get(oldKey);
      if (!prof) return null;
      const username = prof?.username ? String(prof.username) : "";
      if (username && usernameToId.has(username)) return usernameToId.get(username) ?? null;
      const phoneKey = cleanPhone(prof?.phone);
      if (phoneKey && phoneToId.has(phoneKey)) return phoneToId.get(phoneKey) ?? null;
      const nameKey =
        prof?.full_name && phoneKey ? `${String(prof.full_name).trim()}::${phoneKey}` : "";
      if (nameKey && namePhoneToId.has(nameKey)) return namePhoneToId.get(nameKey) ?? null;
      return null;
    };

    const packagesIn = Array.isArray(payload.packages) ? payload.packages : [];
    const cardsIn = Array.isArray(payload.cards) ? payload.cards : [];
    const reqsIn = Array.isArray(payload.card_requests) ? payload.card_requests : [];
    const salesIn = Array.isArray(payload.sales) ? payload.sales : [];
    const joinReqsIn = Array.isArray(payload.join_requests) ? payload.join_requests : [];
    const paymentsIn = Array.isArray(payload.request_payments) ? payload.request_payments : [];

    const agentRefIds = new Set<string>();
    const addAgentRef = (value: any) => {
      if (value != null) agentRefIds.add(String(value));
    };
    for (const c of cardsIn) {
      addAgentRef(c?.assigned_to);
      addAgentRef(c?.sold_to);
    }
    for (const r of reqsIn) addAgentRef(r?.agent_id);
    for (const s of salesIn) addAgentRef(s?.agent_id);
    for (const r of joinReqsIn) addAgentRef(r?.agent_id);

    const makeBaseUsername = (profile: any, oldId: string) => {
      const raw = String(profile?.username ?? "").trim();
      const safe = raw.replace(/[^a-zA-Z0-9._-]/g, "");
      if (safe.length >= 3) return safe.slice(0, 24);
      const phoneKey = cleanPhone(profile?.phone);
      if (phoneKey) return `u${phoneKey}`.slice(0, 24);
      return `agent_${oldId.replace(/-/g, "").slice(0, 12)}`;
    };
    const uniqueUsername = (base: string) => {
      let candidate = base;
      let i = 1;
      while (usedUsernames.has(candidate)) {
        candidate = `${base.slice(0, 20)}_${i}`;
        i += 1;
      }
      usedUsernames.add(candidate);
      return candidate;
    };

    let createdProfiles = 0;
    for (const oldId of Array.from(agentRefIds)) {
      if (findExistingProfileId(oldId)) continue;
      const prof = oldIdToProfile.get(oldId);
      if (!prof) continue;
      const username = uniqueUsername(makeBaseUsername(prof, oldId));
      const { data: createdId, error: createErr } = await rpc("restore_create_agent", {
        _username: username,
        _full_name: prof?.full_name ?? null,
        _phone: prof?.phone ?? null,
      });
      if (createErr) {
        console.error("[network-restore] restore_create_agent failed:", createErr.message);
        throw new Error("تعذر إنشاء حساب أحد المناديب من النسخة الاحتياطية");
      }
      if (!createdId) throw new Error("profiles: تعذر إنشاء حساب المندوب من النسخة");

      createdProfiles += 1;
      allowedUserIds.add(String(createdId));
      usernameToId.set(username, String(createdId));
      const phoneKey = cleanPhone(prof?.phone);
      if (phoneKey) phoneToId.set(phoneKey, String(createdId));
      if (prof?.full_name && phoneKey)
        namePhoneToId.set(`${String(prof.full_name).trim()}::${phoneKey}`, String(createdId));
      oldIdToProfile.set(oldId, { ...prof, id: createdId, username });
    }

    const remapUserId = (oldId: any): string | null => findExistingProfileId(oldId);

    const strOrNull = (v: unknown) => (v == null ? null : String(v));
    const numOrZero = (v: unknown) => {
      const n = Number(v);
      return Number.isFinite(n) ? n : 0;
    };
    const nonNegNum = (v: unknown) => Math.max(0, numOrZero(v));

    const stats: Record<string, number> = { profiles: createdProfiles };
    async function ins(table: string, rows: any[]) {
      if (!rows.length) {
        stats[table] = 0;
        return;
      }
      const { error } = await rpc("restore_insert_rows", { _table: table, _rows: rows });
      if (error) {
        console.error(`[network-restore] insert failed for ${table}:`, error.message);
        throw new Error("تعذر استعادة بعض سجلات النسخة الاحتياطية؛ تأكد من سلامة بيانات الملف");
      }
      stats[table] = rows.length;
    }

    // Build ID remaps to avoid PK collisions with rows in other networks.
    const pkgMap = new Map<string, string>();
    const cardMap = new Map<string, string>();
    const reqMap = new Map<string, string>();
    for (const p of packagesIn) if (p?.id) pkgMap.set(p.id, genId());
    for (const c of cardsIn) if (c?.id) cardMap.set(c.id, genId());
    for (const r of reqsIn) if (r?.id) reqMap.set(r.id, genId());

    const newPackages = packagesIn
      .filter((p: any) => p && typeof p === "object" && String(p.name ?? "").trim().length > 0)
      .map((p: any) => ({
        id: pkgMap.get(p.id) ?? genId(),
        network_id: networkId,
        name: String(p.name).trim(),
        price: nonNegNum(p.price),
        data_size: strOrNull(p.data_size),
        speed: strOrNull(p.speed),
        validity: strOrNull(p.validity),
        description: strOrNull(p.description),
        color: strOrNull(p.color),
        icon: strOrNull(p.icon),
        sort_order: Number.isFinite(Number(p.sort_order)) ? Math.trunc(Number(p.sort_order)) : 0,
        is_active: p.is_active !== false,
        allowed_time: strOrNull(p.allowed_time),
        hotspot_profile: strOrNull(p.hotspot_profile),
        created_at: strOrNull(p.created_at),
        updated_at: strOrNull(p.updated_at),
      }));
    await ins("packages", newPackages);
    const validPkgIds = new Set<string>(newPackages.map((p: any) => p.id));

    const newCards = cardsIn
      .filter((c: any) => c && typeof c === "object" && String(c.username ?? "").trim().length > 0)
      .map((c: any) => ({
        id: cardMap.get(c.id) ?? genId(),
        network_id: networkId,
        package_id: pkgMap.get(c.package_id) ?? c.package_id,
        username: String(c.username).trim(),
        password: strOrNull(c.password),
        status: c.status === "ASSIGNED" || c.status === "SOLD" ? c.status : "AVAILABLE",
        assigned_to: remapUserId(c.assigned_to),
        assigned_at: strOrNull(c.assigned_at),
        sold_to: remapUserId(c.sold_to),
        sold_at: strOrNull(c.sold_at),
        created_at: strOrNull(c.created_at),
      }))
      .filter((c: any) => validPkgIds.has(c.package_id));
    await ins("cards", newCards);

    const scrubbedReqs = reqsIn
      .filter((r: any) => r && typeof r === "object")
      .map((r: any) => ({
        id: reqMap.get(r.id) ?? genId(),
        network_id: networkId,
        agent_id: remapUserId(r.agent_id),
        agent_username: String(r.agent_username ?? "").trim(),
        agent_full_name: strOrNull(r.agent_full_name),
        package_id: pkgMap.get(r.package_id) ?? r.package_id,
        package_name: String(r.package_name ?? "").trim(),
        network_name: String(r.network_name ?? "").trim(),
        quantity: Math.max(1, Math.trunc(numOrZero(r.quantity) || 1)),
        approved_quantity:
          r.approved_quantity == null ? null : Math.max(0, Math.trunc(numOrZero(r.approved_quantity))),
        status: strOrNull(r.status) ?? "PENDING",
        notes: strOrNull(r.notes),
        reject_reason: strOrNull(r.reject_reason),
        decided_by: remapUserId(r.decided_by),
        decided_at: strOrNull(r.decided_at),
        payment_method: String(r.payment_method ?? "").toUpperCase() === "CASH" ? "CASH" : "CREDIT",
        unit_price: nonNegNum(r.unit_price),
        total_value: nonNegNum(r.total_value),
        paid_amount: nonNegNum(r.paid_amount),
        created_at: strOrNull(r.created_at),
        updated_at: strOrNull(r.updated_at),
      }))
      .filter((r: any) => r.agent_id != null && validPkgIds.has(r.package_id));
    await ins("card_requests", scrubbedReqs);
    const insertedReqIds = new Set<string>(scrubbedReqs.map((r: any) => r.id));

    const newSales = salesIn
      .filter((s: any) => s && typeof s === "object")
      .map((s: any) => ({
        id: genId(),
        transaction_no: strOrNull(s.transaction_no),
        network_id: networkId,
        package_id: pkgMap.get(s.package_id) ?? s.package_id,
        card_id: cardMap.get(s.card_id) ?? s.card_id,
        agent_id: remapUserId(s.agent_id),
        price: nonNegNum(s.price),
        package_name: String(s.package_name ?? "").trim(),
        network_name: String(s.network_name ?? "").trim(),
        agent_username: String(s.agent_username ?? "").trim(),
        agent_full_name: strOrNull(s.agent_full_name),
        sold_at: strOrNull(s.sold_at),
        buyer_name: strOrNull(s.buyer_name),
        customer_id: null,
        card_number: strOrNull(s.card_number),
        is_external: Boolean(s.is_external),
      }))
      .filter((s: any) => s.agent_id != null && validPkgIds.has(s.package_id));
    await ins("sales", newSales);

    await ins(
      "join_requests",
      joinReqsIn
        .filter((r: any) => r && typeof r === "object")
        .map((r: any) => ({
          id: genId(),
          network_id: networkId,
          agent_id: remapUserId(r.agent_id),
          agent_username: String(r.agent_username ?? "").trim(),
          agent_full_name: strOrNull(r.agent_full_name),
          agent_phone: strOrNull(r.agent_phone),
          status: strOrNull(r.status) ?? "PENDING",
          reject_reason: strOrNull(r.reject_reason),
          requested_at: strOrNull(r.requested_at),
          decided_at: strOrNull(r.decided_at),
          decided_by: remapUserId(r.decided_by),
        }))
        .filter((r: any) => r.agent_id != null),
    );

    const scrubbedPayments = paymentsIn
      .filter((r: any) => r && typeof r === "object" && numOrZero(r.amount) > 0)
      .map((r: any) => ({
        id: genId(),
        request_id: reqMap.get(r.request_id) ?? r.request_id,
        amount: numOrZero(r.amount),
        note: strOrNull(r.note),
        recorded_by: remapUserId(r.recorded_by) ?? userId,
        recorded_by_username: strOrNull(r.recorded_by_username),
        created_at: strOrNull(r.created_at),
      }))
      .filter((r: any) => r.request_id && insertedReqIds.has(r.request_id));
    await ins("request_payments", scrubbedPayments);

    // Customers (+ their payments) and MikroTik devices
    const customersIn = Array.isArray(payload.customers) ? payload.customers : [];
    const custPaymentsIn = Array.isArray(payload.customer_payments)
      ? payload.customer_payments
      : [];
    const mikrotiksIn = Array.isArray(payload.mikrotiks) ? payload.mikrotiks : [];

    const custMap = new Map<string, string>();
    for (const c of customersIn) if (c?.id) custMap.set(String(c.id), genId());

    const newCustomers = customersIn
      .filter((c: any) => c && typeof c === "object" && String(c.whatsapp ?? "").trim().length > 0)
      .map((c: any) => ({
        id: custMap.get(String(c.id)) ?? genId(),
        network_id: networkId,
        agent_id: remapUserId(c.agent_id) ?? userId,
        name: String(c.name ?? "").trim() || "زبون",
        whatsapp: String(c.whatsapp).trim(),
        credit_limit: c.credit_limit == null ? null : nonNegNum(c.credit_limit),
        created_at: strOrNull(c.created_at),
        updated_at: strOrNull(c.updated_at),
      }))
      .filter((c: any) => c.whatsapp);
    await ins("customers", newCustomers);
    const validCustIds = new Set<string>(newCustomers.map((c: any) => c.id));

    await ins(
      "customer_payments",
      custPaymentsIn
        .filter((p: any) => p && typeof p === "object" && numOrZero(p.amount) !== 0)
        .map((p: any) => ({
          id: genId(),
          network_id: networkId,
          customer_id: custMap.get(String(p.customer_id)) ?? p.customer_id,
          agent_id: remapUserId(p.agent_id) ?? userId,
          amount: numOrZero(p.amount),
          note: strOrNull(p.note),
          payment_kind: p.payment_kind === "SALE" || p.payment_kind === "ADDED" ? p.payment_kind : null,
          created_at: strOrNull(p.created_at),
        }))
        .filter((p: any) => validCustIds.has(p.customer_id)),
    );

    await ins(
      "mikrotiks",
      mikrotiksIn
        .filter((m: any) => m && typeof m === "object" && String(m.host ?? "").trim().length > 0)
        .map((m: any) => ({
          id: genId(),
          network_id: networkId,
          name: String(m.name ?? "").trim() || "راوتر",
          host: String(m.host).trim(),
          username: String(m.username ?? "").trim(),
          password: String(m.password ?? ""),
          port: Number.isFinite(Number(m.port)) ? Math.trunc(Number(m.port)) : 8728,
          use_https: Boolean(m.use_https),
          notes: strOrNull(m.notes),
          created_by: remapUserId(m.created_by) ?? userId,
          allow_agent_provision: Boolean(m.allow_agent_provision),
          created_at: strOrNull(m.created_at),
          updated_at: strOrNull(m.updated_at),
        })),
    );

    return { network_id: networkId, stats, created_network: createdNetwork };

  });

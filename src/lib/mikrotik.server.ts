// Server-only helpers: اتصال RouterOS Binary API (منفذ 8728/8729) عبر node-routeros.
// يعمل مع RouterOS v6 و v7، ويتصل من السيرفر مباشرة (لا يحتاج المستخدم لنفس الشبكة).
// لا يُستدعى هذا الملف من المتصفح — تُستخدم دواله داخل createServerFn فقط.

export type MtCreds = {
  host: string;
  port: number;
  username: string;
  password: string;
  use_ssl: boolean;
};

type RouterOSClient = {
  connect: () => Promise<unknown>;
  write: (path: string, args?: string[]) => Promise<Array<Record<string, string>>>;
  close: () => void;
};

async function createClient(creds: MtCreds): Promise<RouterOSClient> {
  const mod = (await import("node-routeros")) as unknown as {
    RouterOSAPI?: new (opts: Record<string, unknown>) => RouterOSClient;
    default?: { RouterOSAPI?: new (opts: Record<string, unknown>) => RouterOSClient };
  };
  const RouterOSAPI = mod.RouterOSAPI ?? mod.default?.RouterOSAPI;
  if (!RouterOSAPI) throw new Error("تعذّر تحميل مكتبة الاتصال بالميكروتيك");
  return new RouterOSAPI({
    host: creds.host,
    user: creds.username,
    password: creds.password,
    port: creds.port || 8728,
    timeout: 10,
    tls: creds.use_ssl ? { rejectUnauthorized: false } : false,
  });
}

/** منافذ خدمات داخلية يُمنع توجيه اتصال RouterOS إليها */
const BLOCKED_PORTS = new Set([22, 23, 25, 53, 80, 110, 143, 443, 445, 3306, 5432, 6379, 9200, 11211, 27017]);

const VALID_HOSTNAME_RE = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;
const STRICT_IPV4_RE = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

export function isBlockedIpAddress(ip: string): boolean {
  const clean = ip.trim().toLowerCase().replace(/^\[|\]$/g, "");
  const mapped = clean.startsWith("::ffff:") ? clean.slice(7) : clean;

  const m = STRICT_IPV4_RE.exec(mapped);
  if (m) {
    const octets = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
    if (octets.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
    const [a, b] = octets as [number, number, number, number];
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
    if (a === 127) return true; // 127.0.0.0/8 loopback
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
    if (a === 192 && b === 0) return true; // 192.0.0.0/24 & 192.0.2.0/24
    if (a === 198 && (b === 18 || b === 19)) return true; // benchmark
    if (a >= 224) return true; // multicast & reserved
    return false;
  }

  // IPv6 checks
  if (clean.includes(":")) {
    if (
      clean === "::" ||
      clean === "::1" ||
      clean.startsWith("fc") ||
      clean.startsWith("fd") ||
      clean.startsWith("fe8") ||
      clean.startsWith("fe9") ||
      clean.startsWith("fea") ||
      clean.startsWith("feb") ||
      clean.startsWith("ff") ||
      clean.startsWith("::ffff:")
    ) {
      return true;
    }
    return false;
  }

  return true;
}

export function validateMikrotikEndpoint(host: string, port: number): { host: string; port: number } {
  const h = host.trim().toLowerCase();
  if (!h || h.length > 253 || /[\s/\\@:?#[\]]/.test(h)) {
    throw new Error("عنوان الراوتر غير صالح");
  }
  if (
    h === "localhost" ||
    h.endsWith(".localhost") ||
    h.endsWith(".local") ||
    h.endsWith(".internal") ||
    h.endsWith(".arpa")
  ) {
    throw new Error(
      `العنوان "${host}" خاص بشبكة محلية (LAN) — السيرفر السحابي لا يستطيع الوصول إليه.`,
    );
  }
  if (!Number.isInteger(port) || port < 1024 || port > 65535 || BLOCKED_PORTS.has(port)) {
    throw new Error("منفذ RouterOS غير مسموح — استخدم منفذ API مثل 8728 أو 8729 أو منفذًا مخصصًا فوق 1024.");
  }

  if (STRICT_IPV4_RE.test(h)) {
    if (isBlockedIpAddress(h)) {
      throw new Error(
        `العنوان "${host}" خاص بشبكة محلية (LAN) — السيرفر السحابي لا يستطيع الوصول إليه. ` +
          "استخدم IP عاماً للراوتر مع فتح منفذ API (Port Forward)، أو VPN، أو Cloudflare Tunnel.",
      );
    }
    return { host: h, port };
  }

  // Reject numeric/octal/hex obfuscated IP literals (e.g., 2130706433, 0x7f000001)
  if (/^(?:0x[0-9a-f]+|\d+)$/i.test(h) || !VALID_HOSTNAME_RE.test(h)) {
    throw new Error("عنوان الراوتر غير صالح — أدخل IP عامًا قياسيًا أو اسم نطاق صحيحًا.");
  }

  return { host: h, port };
}

/**
 * يتحقق من أن العنوان عام قبل فتح اتصال TCP/TLS، بما في ذلك فحص DNS لمنع SSRF.
 */
async function resolveAndVerifyPublicHost(host: string, port: number): Promise<string> {
  const { host: normalized } = validateMikrotikEndpoint(host, port);
  if (STRICT_IPV4_RE.test(normalized)) {
    return normalized;
  }
  try {
    const dns = await import("node:dns/promises");
    const records = await dns.lookup(normalized, { all: true, verbatim: true });
    if (!records.length) {
      throw new Error("تعذّر حل اسم النطاق للراوتر");
    }
    for (const rec of records) {
      if (isBlockedIpAddress(rec.address)) {
        throw new Error(
          `العنوان "${host}" يشير إلى شبكة داخلية غير مسموح بالاتصال بها من السيرفر.`,
        );
      }
    }
    return records[0]!.address;
  } catch (err) {
    if (err instanceof Error && (err.message.includes("داخلية") || err.message.includes("النطاق"))) {
      throw err;
    }
    throw new Error("تعذّر التحقق من عنوان الراوتر عبر DNS");
  }
}

/** رسائل خطأ عربية واضحة لأعطال الاتصال الشائعة */
export function friendlyMtError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  const m = raw.toLowerCase();
  if (m.includes("not implemented") || m.includes("unenv") || m.includes("is not a function"))
    return "اتصال Binary API (TCP خام) غير مدعوم في بيئة الاستضافة الحالية — انشر التطبيق على Render حيث يعمل Node.js.";
  if (m.includes("timeout") || m.includes("timed out") || m.includes("etimedout"))
    return "انتهت مهلة الاتصال — تأكد من العنوان والمنفذ وأن المنفذ مفتوح على الراوتر (Port Forward).";
  if (m.includes("econnrefused") || m.includes("refused"))
    return "الراوتر رفض الاتصال — تأكد من تفعيل خدمة api/api-ssl في IP → Services ومن صحة المنفذ.";
  if (m.includes("ehostunreach") || m.includes("enetunreach") || m.includes("unreachable"))
    return "تعذّر الوصول للجهاز — تحقق من العنوان والشبكة.";
  if (m.includes("cannot log in") || m.includes("login") || m.includes("auth") || m.includes("password"))
    return "بيانات الدخول غير صحيحة — تحقق من اسم المستخدم وكلمة المرور.";
  if (m.includes("ssl") || m.includes("tls") || m.includes("certificate"))
    return "خطأ في الاتصال المشفّر — جرّب تعطيل API-SSL أو تفعيله بشكل صحيح.";
  return `فشل الاتصال بالميكروتيك: ${raw}`;
}

/** يتصل بالراوتر، ينفّذ الدالة، ثم يغلق الاتصال دائماً */
export async function withRouter<T>(
  creds: MtCreds,
  fn: (api: RouterOSClient) => Promise<T>,
): Promise<T> {
  const port = creds.port || 8728;
  const safeHost = await resolveAndVerifyPublicHost(creds.host, port);
  const api = await createClient({ ...creds, host: safeHost, port });
  try {
    await api.connect();
  } catch (e) {
    try {
      api.close();
    } catch {
      /* ignore */
    }
    throw new Error(friendlyMtError(e));
  }
  try {
    return await fn(api);
  } catch (e) {
    throw new Error(friendlyMtError(e));
  } finally {
    try {
      api.close();
    } catch {
      /* ignore */
    }
  }
}

type SupabaseLike = {
  rpc: (
    fn: string,
    args: Record<string, unknown>,
  ) => Promise<{ data: unknown; error: { message: string } | null }>;
  from: (table: string) => {
    select: (cols: string) => {
      eq: (
        col: string,
        val: string,
      ) => {
        single: () => Promise<{ data: Record<string, unknown> | null; error: { message: string } | null }>;
      };
    };
  };
};

/** يتحقق من أن المستخدم يملك صلاحية مدير شبكة نشط قبل أي عملية على أجهزة الميكروتيك */
export async function assertMikrotikAdmin(supabase: unknown, userId: string): Promise<void> {
  const client = supabase as SupabaseLike;
  const [roleRes, activeRes] = await Promise.all([
    client.rpc("has_role", { _user_id: userId, _role: "admin" }),
    client.rpc("is_active_user", { _user_id: userId }),
  ]);
  if (roleRes.error || activeRes.error || roleRes.data !== true || activeRes.data !== true) {
    throw new Error("FORBIDDEN");
  }
}

/** يجيب بيانات الجهاز من قاعدة البيانات (RLS تقيّد الوصول لصاحب الشبكة تلقائياً) */
export async function getDeviceCreds(supabase: unknown, userId: string, mikrotikId: string): Promise<MtCreds> {
  await assertMikrotikAdmin(supabase, userId);
  const { data, error } = await (supabase as SupabaseLike)
    .from("mikrotiks")
    .select("host, port, username, password, use_https")
    .eq("id", mikrotikId)
    .single();
  if (error || !data) throw new Error("الجهاز غير موجود أو لا تملك صلاحية الوصول إليه");
  return {
    host: String(data.host ?? ""),
    port: Number(data.port ?? 8728) || 8728,
    username: String(data.username ?? ""),
    password: String(data.password ?? ""),
    use_ssl: Boolean(data.use_https),
  };
}

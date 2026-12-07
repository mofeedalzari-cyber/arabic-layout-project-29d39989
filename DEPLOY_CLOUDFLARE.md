# دليل النشر الذاتي على Cloudflare Workers

يشرح هذا الدليل خطوات نشر مشروع **كرتي** ذاتيًا على **Cloudflare Workers** بعد فك ضغط ملف ZIP، بما في ذلك ضبط إعدادات البناء ومتغيرات البيئة والأسرار.

## المتطلبات

- حساب فعال على [Cloudflare](https://dash.cloudflare.com)
- **Node.js 20+** أو **Bun 1.1+**
- أداة **Wrangler** (`npx wrangler` أو التثبيت العام `npm install -g wrangler`)

---

## الخطوة 1: فك الضغط وتثبيت الاعتماديات

```bash
unzip karti-project.zip -d karti
cd karti
bun install
# أو: npm install
```

---

## الخطوة 2: إنشاء ملف إعداد Wrangler (`wrangler.jsonc`)

أنشئ ملفًا باسم `wrangler.jsonc` في المجلد الرئيسي للمشروع بالمحتوى التالي (استبدل اسم الـ Worker إذا رغبت):

```jsonc
{
  "$schema": "node_modules/wrangler/config-schema.json",
  "name": "karti-app",
  "main": ".output/server/index.mjs",
  "compatibility_date": "2026-01-01",
  "compatibility_flags": ["nodejs_compat"],
  "assets": {
    "directory": ".output/public"
  },
  "vars": {
    "SUPABASE_URL": "https://YOUR_PROJECT_ID.supabase.co",
    "SUPABASE_PUBLISHABLE_KEY": "YOUR_PUBLISHABLE_KEY"
  }
}
```

> **ملاحظة:** لا تضع أي مفاتيح سرية داخل `wrangler.jsonc`؛ الأسرار تُضاف في الخطوة 4 عبر `wrangler secret put`.

---

## الخطوة 3: ضبط متغيرات البيئة لوقت البناء (الواجهة)

متغيرات `VITE_*` تُدمج في كود الواجهة أثناء البناء (`vite build`). انسخ `.env.example` إلى `.env` وضع قيم الإنتاج:

```env
VITE_SUPABASE_PROJECT_ID="YOUR_PROJECT_ID"
VITE_SUPABASE_URL="https://YOUR_PROJECT_ID.supabase.co"
VITE_SUPABASE_PUBLISHABLE_KEY="YOUR_PUBLISHABLE_KEY"
SUPABASE_PROJECT_ID="YOUR_PROJECT_ID"
SUPABASE_URL="https://YOUR_PROJECT_ID.supabase.co"
SUPABASE_PUBLISHABLE_KEY="YOUR_PUBLISHABLE_KEY"
VITE_APP_URL="https://karti-app.YOUR_SUBDOMAIN.workers.dev"
VITE_SITE_URL="https://karti-app.YOUR_SUBDOMAIN.workers.dev"
```

إذا كنت ستربط نطاقًا مخصصًا لاحقًا، حدّث `VITE_APP_URL` و`VITE_SITE_URL` إلى النطاق المخصص وأعد البناء والنشر.

---

## الخطوة 4: بناء المشروع بهدف Cloudflare Workers

ملف `vite.config.ts` مضبوط افتراضيًا على `node-server` للاستضافات التقليدية. لبناء نسخة متوافقة مع Cloudflare Workers، مرّر المتغير `NITRO_PRESET=cloudflare-module` أثناء البناء:

**على Linux / macOS:**

```bash
NITRO_PRESET=cloudflare-module bun run build
# أو: NITRO_PRESET=cloudflare-module npm run build
```

**على Windows (PowerShell):**

```powershell
$env:NITRO_PRESET="cloudflare-module"; bun run build
# أو: $env:NITRO_PRESET="cloudflare-module"; npm run build
```

> بدلاً من تمرير المتغير في كل مرة، يمكنك تعديل السطر `nitro: { preset: "node-server" }` في `vite.config.ts` إلى `nitro: { preset: "cloudflare-module" }`.

---

## الخطوة 5: تسجيل الدخول وإضافة الأسرار على Cloudflare

سجّل الدخول إلى حسابك في Cloudflare:

```bash
npx wrangler login
```

انشر النسخة الأولى لإنشاء الـ Worker:

```bash
npx wrangler deploy
```

ثم أضف الأسرار الخادمية (تُحفظ مشفرة لدى Cloudflare ولا تظهر في الكود):

```bash
# ملف حساب خدمة Firebase كسطر JSON كامل (من نفس مشروع Firebase المعتمد لتطبيق الأندرويد)
npx wrangler secret put FIREBASE_SERVICE_ACCOUNT_JSON
```

> **لا حاجة إلى `SUPABASE_SERVICE_ROLE_KEY`:** تسجيل الدخول والإشعارات والنسخ الاحتياطي لمدير التطبيق تعمل بالمفتاح العام فقط؛ التحقق من كلمة المرور والقفل بعد المحاولات الخاطئة والصلاحيات يتم داخل دوال قاعدة بيانات محمية. يكفي ضبط المتغيرين العامين `SUPABASE_URL` و`SUPABASE_PUBLISHABLE_KEY` (في `vars` أو من لوحة Cloudflare).

> لإرسال إشعارات Push بنجاح، يجب أن يكون `project_id` داخل `FIREBASE_SERVICE_ACCOUNT` مطابقًا تمامًا لمشروع Firebase الموجود في ملف `google-services.json` داخل تطبيق الأندرويد.

يمكنك أيضًا إدارة المتغيرات والأسرار من لوحة تحكم Cloudflare:
**Workers & Pages → اختر مشروعك → Settings → Variables and Secrets**.

---

## الخطوة 6: التحقق بعد النشر

1. افتح رابط الـ Worker (`https://karti-app.<subdomain>.workers.dev`) وتأكد من تحميل صفحة الدخول.
2. أضف رابط الإنتاج ضمن روابط إعادة التوجيه المسموحة في إعدادات المصادقة لديك.
3. اختبر تسجيل الدخول وإرسال إشعار تجريبي إلى جهاز أندرويد للتأكد من تطابق مشروع Firebase.
4. عند تعديل أي متغير `VITE_*`، أعد تشغيل البناء (`NITRO_PRESET=cloudflare-module bun run build`) ثم `npx wrangler deploy`.
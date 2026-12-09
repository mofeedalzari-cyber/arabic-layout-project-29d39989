# كرتي (Karti)

تطبيق إدارة شبكات الإنترنت والمناديب والمبيعات والزبائن، مبني بـ TanStack Start وReact وVite مع دعم تطبيق الأندرويد عبر Capacitor.

## المتطلبات

- **Node.js 22+** (مطلوب أيضًا لأدوات Capacitor)؛ يمكن استخدام **Bun** لتثبيت حزم الويب
- مدير حزم `bun` (مستحسن) أو `npm`
- لبناء Android: **JDK 21** و**Android SDK Platform 36** و**Build-Tools 36.0.0**

## خطوات التشغيل بعد فك ضغط ملف ZIP

### 1. فك الضغط والدخول إلى مجلد المشروع

```bash
unzip karti-project.zip -d karti
cd karti
```

### 2. تثبيت الاعتماديات

باستخدام Bun:

```bash
bun install
```

أو باستخدام npm:

```bash
npm ci
```

### 3. إعداد ملف البيئة (`.env`)

انسخ ملف القالب `.env.example` إلى `.env`:

```bash
cp .env.example .env
```

ثم عدّل القيم داخل `.env` ببيانات بيئتك الخاصة:

| المتغير | الاستخدام |
| --- | --- |
| `VITE_SUPABASE_URL` | رابط مشروع قاعدة البيانات (متاح للواجهة) |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | المفتاح العام (anon/publishable) للواجهة |
| `VITE_SUPABASE_PROJECT_ID` | معرّف المشروع |
| `SUPABASE_URL` | نفس رابط قاعدة البيانات للاستخدام الخادمي |
| `SUPABASE_PUBLISHABLE_KEY` | نفس المفتاح العام للاستخدام الخادمي |
| `VITE_APP_URL` | الرابط العام للتطبيق (مثال: `http://localhost:3000` محليًا أو رابطك في الإنتاج) |
| `VITE_SITE_URL` | الرابط العلني للموقع والروابط المشاركة |
| `VITE_SENTRY_DSN` | (اختياري) رابط Sentry لتتبع الأخطاء |

#### متغيرات خادمية سرية (للاستضافة الذاتية فقط — لا تضعها في المتصفح ولا ترفعها إلى Git)

> لا يحتاج التطبيق إلى `SUPABASE_SERVICE_ROLE_KEY` على أي استضافة؛ يكفي `SUPABASE_URL` و`SUPABASE_PUBLISHABLE_KEY`.

| المتغير | الاستخدام |
| --- | --- |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | محتوى JSON الكامل لحساب خدمة Firebase المطابق لمشروع الأندرويد لإرسال إشعارات Push |

> **مهم:** يجب أن يكون ملف `.env` غير مرفوع إلى أي مستودع عام (مضاف بالفعل في `.gitignore`).

### 4. تشغيل المشروع محليًا (التطوير)

```bash
bun run dev
# أو
npm run dev
```

سيعمل الخادم المحلي ويطبع الرابط في الطرفية (غالبًا `http://localhost:3000`).

### 5. بناء المشروع للإنتاج

```bash
bun run build
# أو
npm run build
```

الإعداد الافتراضي في `vite.config.ts` يبني نسخة خادم Node في `.output/server/index.mjs` مع الملفات الثابتة في `.output/public`.

لتشغيل نسخة الإنتاج محليًا بعد البناء:

```bash
bun run start
# أو
npm run start
```

أو لمعاينة البناء عبر Vite:

```bash
bun run preview
```

## أدلة النشر وبناء التطبيق

- **النشر الذاتي على Cloudflare Workers:** راجع [`DEPLOY_CLOUDFLARE.md`](./DEPLOY_CLOUDFLARE.md)
- **النشر على Render:** راجع [`DEPLOY_RENDER.md`](./DEPLOY_RENDER.md)
- **بناء تطبيق الأندرويد (APK):** راجع [`BUILD_APK.md`](./BUILD_APK.md)

## بناء APK محدث

بعد إعداد البيئة وملف Firebase المعتمد:

```bash
npm ci
npm run build:apk
```

الناتج: `release-output/Karti-debug.apk`. يبقى مجلد Android الموجود وإعدادات التوقيع والإصدار دون حذف؛ هذه نسخة تجريبية وليست ضمانًا للتحديث فوق النسخة المنشورة.

للبناء في GitHub: **Actions → Build Karti APK → Run workflow**، وأدخل رابط الموقع المنشور ورقم إصدار أعلى من النسخة المثبتة. يستخدم المسار أسرار `VITE_SUPABASE_URL` و`VITE_SUPABASE_PUBLISHABLE_KEY` و`GOOGLE_SERVICES_JSON` الموجودة في المستودع، ويكتب ملف Firebase وقت البناء دون عرضه.
## Google Play release

Use `npm run build:aab` for a fail-closed signed Release bundle. The manual **Build Karti AAB** workflow requires the existing approved upload key, certificate fingerprint, explicit version, Firebase inputs and a protected `play-release` environment. It never publishes to Play automatically. See `BUILD_APK.md`, `docs/GOOGLE_PLAY_RELEASE_STATUS.md` and `docs/GOOGLE_PLAY_STORE_DRAFT.md` for verification, data-preservation evidence and remaining owner/device steps. Debug APKs are not Play releases.

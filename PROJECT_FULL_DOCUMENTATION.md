# التوثيق الهندسي الشامل لمشروع كرتي (Karti) — `PROJECT_FULL_DOCUMENTATION.md`

> **آخر فحص وتدقيق فعلي للمشروع:** ديسمبر 2026  
> **الهدف من هذا المستند:** مرجع هندسي وتشغيلي متكامل يوثّق البنية الفعلية لمشروع **كرتي (Karti)** بجميع ملفاته، قاعدة بياناته، تكاملاته، تطبيق الأندرويد، الإشعارات، الأمان، الاختبارات، والنشر؛ بحيث يمكن لأي مطور أو وكيل ذكاء اصطناعي (مثل Codex أو Claude Code) إعادة بناء المشروع وتشغيله وتطويره من الصفر دون الاعتماد على أي محادثات سابقة.

---

## فهرس المحتويات

1. [التعريف بالمشروع](#1-التعريف-بالمشروع)
2. [البنية الهندسية (Architecture)](#2-البنية-الهندسية-architecture)
3. [قاعدة البيانات (Supabase / PostgreSQL)](#3-قاعدة-البيانات-supabase--postgresql)
4. [نظام المصادقة والأمان](#4-نظام-المصادقة-والأمان)
5. [جميع واجهات المشروع (Routes & UI)](#5-جميع-واجهات-المشروع-routes--ui)
6. [التكاملات والخدمات الخارجية](#6-التكاملات-والخدمات-الخارجية)
7. [نظام الإشعارات (FCM & App Icon Badge)](#7-نظام-الإشعارات-fcm--app-icon-badge)
8. [تطبيق Android (Capacitor)](#8-تطبيق-android-capacitor)
9. [متغيرات البيئة (Environment Variables)](#9-متغيرات-البيئة-environment-variables)
10. [تشغيل المشروع من الصفر](#10-تشغيل-المشروع-من-الصفر)
11. [النشر والاستضافة (Cloudflare & Render)](#11-النشر-والاستضافة-cloudflare--render)
12. [الاختبارات وتشخيص الأخطاء](#12-الاختبارات-وتشخيص-الأخطاء)
13. [حالة المشروع الحالية والديون التقنية](#13-حالة-المشروع-الحالية-والديون-التقنية)
14. [دليل إعادة بناء المشروع بالكامل من الصفر](#14-دليل-إعادة-بناء-المشروع-بالكامل-من-الصفر)
15. [دليل المطور والذكاء الاصطناعي](#15-دليل-المطور-والذكاء-الاصطناعي)

---

## 1. التعريف بالمشروع

### 1.1 اسم المشروع وأهدافه
- **الاسم التجاري:** كرتي (**Karti**) — اسم الحزمة التقنية في `package.json` هو `tanstack_start_ts` ومعرّف تطبيق الأندرويد `com.mofeed.karti`.
- **الهدف:** منصة عربية متكاملة (RTL) لإدارة وبيع كروت شبكات الإنترنت اللاسلكي (Wi-Fi / Hotspot)، تربط بين مدير التطبيق العام، ومديري الشبكات المستقلة، والمناديب، والزبائن، مع دعم العمل على الويب، والعمل كتطبيق PWA، وتطبيق Android عبر Capacitor.

### 1.2 فكرة المشروع وآلية عمله
يعمل النظام بنموذج **تعدد الشبكات المعزولة (Multi-Tenant Networks)**:
1. يُنشئ مدير الشبكة حسابه وشبكته (وتُفعَّل بعد موافقة مدير التطبيق العام `superadmin`).
2. يُنشئ مدير الشبكة الباقات (`packages`) ويرفع مخزون الكروت (`cards`) يدويًا أو عبر استخلاص الأرقام تلقائيًا من ملفات PDF (`src/lib/pdf-extract.ts`)، أو يربط أجهزة **MikroTik** (`mikrotiks`) لتوليد كروت Hotspot فورية.
3. ينضم المناديب (`agent`) إلى الشبكة عبر طلب انضمام (`join_requests`) يوافق عليه مدير الشبكة.
4. يطلب المندوب كمية كروت من باقة معينة (`card_requests`) بنظام الآجل (`CREDIT`)، ويوافق مدير الشبكة لتنتقل الكروت من حالة `AVAILABLE` إلى `ASSIGNED` باسم المندوب.
5. يبيع المندوب (أو مدير الشبكة عبر كبينة المدير `app.admin-cabin.tsx`) الكروت للزبائن (`customers`) عبر كبينة البيع (`app.cabin.tsx`) مع إمكانية إرسال الكرت عبر واتساب، طباعة القسائم، إصدار كشوفات حساب PDF، ومتابعة الديون والتسديدات المنفصلة (سداد المبيعات مقابل سداد المبالغ المضافة).
6. يسدد المندوب مديونيته لمدير الشبكة (`request_payments` / `settle_agent_debt`) مع سند قبض PDF وإشعار فوري.

### 1.3 جميع الوظائف والمميزات الحالية (المطبّقة فعليًا)
- **إدارة الشبكات والباقات:** إنشاء شبكات مستقلة، ألوان وعملات مخصصة، باقات بأسعار وبيانات وسرعات وصلاحية وألوان وبروفايل MikroTik.
- **إدارة مخزون الكروت:** رفع جماعي (`bulk_upload_cards`)، استخلاص كروت من PDF (`pdfjs-dist`)، استعراض وبحث وفلترة وحذف وإلغاء إسناد الكروت (`app.manage-cards.tsx`)، ومنع إعادة بيع نفس الكرت (`trg_prevent_resell_card`).
- **كبينة البيع للمندوب وللمدير:** بيع كرت من المخزون المسنَد (`sell_card`)، بيع فوري عبر MikroTik (`sell_instant_card`)، طباعة الكروت بقوالب قابلة للتخصيص (`card-template-dialog.tsx` و`card-print.ts`)، ومشاركة الكرت مباشرة عبر واتساب (`wa-open.ts`).
- **إدارة الزبائن والديون:** دفتر زبائن لكل مندوب مع منع التكرار (`trg_prevent_duplicate_customer`)، سقف سحب آجل لكل زبون (`credit_limit` و`trg_enforce_customer_credit_limit`)، إضافة مبالغ، تسديد مصنف (`SALE` لسداد البيع / `ADDED` لسداد المبلغ المضاف / `NULL` للتسديدات القديمة غير المصنفة)، نقل زبون لمندوب آخر، دمج الزبائن المكررين، كشف حساب PDF مفصل (`customer-invoice-pdf.ts`)، ومشاركة الفاتورة كصورة على واتساب (`customer-invoice-image.ts`).
- **ميزات الذكاء الاصطناعي (مطبّقة في الخادم):**
  - اقتراح أنسب مندوب لنقل زبون (`src/lib/ai-transfer.functions.ts`).
  - مراجعة الزبائن المكررين بالذكاء الاصطناعي (`src/lib/ai-duplicates.functions.ts` — موجودة برمجيًا في الخادم مع إخفاء زرّها في الواجهة حسب قرار سابق).
- **إدارة المناديب والطلبات والسداد:** طلبات انضمام المناديب، طلبات سحب الكروت، تسوية ديون المناديب، سندات سداد PDF (`receipt-pdf.ts`)، تسديد زبون عبر مدير الشبكة (`admin_settle_customer_via_agent`)، وإعادة تصفير البيانات المالية فقط.
- **تكامل MikroTik:** إدارة أجهزة مايكروتك (`app.mikrotiks.tsx`) عبر اتصال خادمي Binary API (`node-routeros` منفذ 8728/8729) مع حماية SSRF، أو اتصال محلي مباشر (`mikrotik-local.ts`)، وإمكانية إظهار/إخفاء القائمة عبر `app_flags` (`mikrotiks_nav`).
- **لوحة الإحصائيات والتقارير:** إحصائيات عامة، مقارنات فترات، رسوم بيانية (`recharts`)، وتصدير Excel (`write-excel-file`) وPDF عربي (`pdfmake` + `arabic-persian-reshaper`).
- **النسخ الاحتياطي والاستعادة:** نسخ احتياطي واستعادة كاملة لكل شبكة (`network-backup.functions.ts`, `network-restore.functions.ts`)، وللمندوب (`agent-backup.functions.ts`)، ونسخ احتياطي لمدير التطبيق (`superadmin-backup.functions.ts`).
- **الإشعارات والتنبيهات:** تنبيهات جماعية للمناديب (`announcements`)، إشعارات Push عبر Firebase Cloud Messaging (HTTP v1)، إشعارات فورية داخل التطبيق عبر Supabase Realtime، وعدّاد أيقونة التطبيق الحقيقي (`user_notifications` + `@capawesome/capacitor-badge`).
- **دعم العمل دون اتصال (Offline-First):** تخزين استعلامات React Query في IndexedDB (`idb-keyval`) لمدة 7 أيام، Service Worker (`public/sw.js`)، وطابور عمليات محلي (`offline-queue.ts`).

### 1.4 أنواع المستخدمين والأدوار والصلاحيات
الأدوار معرّفة في PostgreSQL Enum باسم `public.app_role`: `admin`, `agent`, `superadmin`, `user`.

| الدور | الوصف | الصلاحيات والمسارات المسموحة |
|---|---|---|
| `superadmin` | مدير التطبيق العام | محصور داخل `/app/superadmin` و`/app/password-resets`. يرى ويدير جميع الشبكات وتفعيلها، جميع المناديب، طلبات استعادة كلمات المرور، أعلام الميزات (`app_flags`)، والنسخ الاحتياطي العام. |
| `admin` | مدير شبكة | يدير شبكته المملوكة فقط (`networks.owner_id = auth.uid()`): لوحة التحكم، الشبكات، أجهزة مايكروتك، كبينة المدير، الباقات، رفع وإدارة الكروت، المناديب، طلبات الانضمام، طلبات الكروت، حسابات المناديب، السداد، الزبائن، المبيعات، السجلات، التنبيهات الجماعية، النسخ الاحتياطي والاستعادة، ومسح البيانات المالية. يتطلب `profiles.is_active = true`. |
| `agent` | مندوب مبيعات | يعمل ضمن شبكته المرتبطة (`profiles.network_id`): الرئيسية، كبينة البيع (`/app/cabin`)، الزبائن، الباقات، طلبات الكروت، المبيعات، والإعدادات. يتطلب `profiles.is_active = true`. |
| `user` | مستخدم نهائي (مستوى أساسي) | موجود في الـ Enum وجدول `user_orders` (لطلبات الشراء المباشرة)، لكنه غير مستخدم كواجهة متجر عامة مستقلة في مسارات التنقل الحالية. |

---

## 2. البنية الهندسية (Architecture)

### 2.1 البنية الكاملة للمشروع
المشروع تطبيق Full-Stack مبني على **TanStack Start v1** (React 19 + TanStack Router + TanStack Query + Vite 8 + Nitro):
- **Frontend (الواجهة):** React 19 + TypeScript + Tailwind CSS v4 + shadcn/ui (Radix UI) + TanStack Router (File-based routing) + TanStack Query مع Persister على IndexedDB.
- **Backend / Server Layer (الطبقة الخادمية):**
  - دوال خادمية داخلية عبر `createServerFn` من `@tanstack/react-start` (تعمل على Nitro `cloudflare-module` في Cloudflare Workers أو `node-server` في Render/VPS).
  - لا توجد Supabase Edge Functions؛ كل المنطق الخادمي يعمل ضمن TanStack Start Server Functions (`src/lib/*.functions.ts`) بالإضافة إلى دوال PostgreSQL RPC داخل قاعدة البيانات.
- **Database & Auth & Realtime & Storage:** Supabase (PostgreSQL + GoTrue Auth + PostgREST + Realtime + Storage).
- **Mobile Wrapper:** Capacitor 8 يغلف رابط الإنتاج داخل Android WebView مع إضافات أصلية (Push Notifications, Local Notifications, Badge, Contacts, Filesystem, Share, Preferences, StatusBar, SplashScreen).

### 2.2 مخطط البنية الهندسية وتدفق البيانات (Mermaid)

```mermaid
graph TB
    subgraph Client["واجهة المستخدم (Web / PWA / Android Capacitor WebView)"]
        UI["React 19 + TanStack Router + Tailwind v4"]
        RQ["TanStack Query + IndexedDB Cache (7d)"]
        SW["Service Worker (public/sw.js)"]
        CAP["Capacitor 8 Plugins (FCM, Badge, Contacts, Share, Preferences)"]
    end

    subgraph Server["TanStack Start Server (Nitro: Cloudflare Workers / Node.js)"]
        ENTRY["src/server.ts (OWASP Security Headers + SSR Error Capture)"]
        MW["src/start.ts (attachSupabaseAuth + errorMiddleware)"]
        SFN["Server Functions (src/lib/*.functions.ts)"]
        FCM_S["src/lib/fcm.server.ts (FCM HTTP v1 JWT/OAuth2)"]
        MT_S["src/lib/mikrotik.server.ts (RouterOS Binary API)"]
    end

    subgraph Backend["Supabase Backend"]
        AUTH["GoTrue Auth (Synthetic Email @wificards.local)"]
        DB["PostgreSQL (20 Tables + 120 RPCs + 19 Triggers + 57 RLS Policies)"]
        RT["Supabase Realtime (WebSocket Sync & Alerts)"]
        ST["Storage Bucket: order-receipts (Private)"]
    end

    subgraph External["الخدمات الخارجية"]
        FIREBASE["Firebase Cloud Messaging (FCM HTTP v1)"]
        AI_GW["AI Gateway (ai.gateway.lovable.dev)"]
        MIKROTIK["أجهزة MikroTik RouterOS (8728/8729 أو LAN HTTP)"]
        WA["WhatsApp Deep Links (wa.me)"]
        SENTRY["Sentry Error Monitoring (اختياري)"]
    end

    UI --> RQ
    UI --> CAP
    UI --> SW
    RQ -->|"PostgREST + JWT (RLS)"| DB
    UI -->|"Auth Session"| AUTH
    UI -->|"Realtime Subscriptions"| RT
    UI -->|"ServerFn POST + Bearer Token"| ENTRY
    ENTRY --> MW --> SFN
    SFN -->|"context.supabase (RLS) / supabaseAdmin"| DB
    SFN --> FCM_S --> FIREBASE -->|"Push + Badge"| CAP
    SFN --> MT_S --> MIKROTIK
    SFN --> AI_GW
    UI --> WA
    UI --> SENTRY
```

```mermaid
sequenceDiagram
    participant Agent as المندوب (Android/Web)
    participant DB as PostgreSQL (RPC + RLS)
    participant SFN as push.functions.ts
    participant FCM as Firebase FCM v1
    participant Admin as مدير الشبكة (Android)

    Agent->>DB: rpc("request_cards", package_id, qty)
    DB-->>Agent: card_request (PENDING)
    Agent->>SFN: notifyNewCardRequest(requestId)
    SFN->>DB: rpc("network_admin_push_targets")
    SFN->>DB: upsert user_notifications (dedupe_key)
    SFN->>DB: count unread user_notifications
    SFN->>FCM: POST /v1/projects/{id}/messages:send (priority=HIGH, badge=unread)
    FCM-->>Admin: إشعار النظام + شاشة القفل + عدّاد الأيقونة
    Admin->>DB: rpc("approve_card_request")
    Admin->>SFN: notifyRequestDecision(requestId)
    SFN->>FCM: إشعار الموافقة للمندوب مع العدّاد المحدّث
```

### 2.3 جميع التقنيات والمكتبات وإصداراتها (من `package.json`)

#### الاعتماديات الأساسية (`dependencies`)
| الحزمة | الإصدار | الوظيفة |
|---|---|---|
| `react` / `react-dom` | `19.2.5` | مكتبة بناء الواجهة |
| `@tanstack/react-start` | `1.168.60` | إطار Full-Stack SSR وServer Functions |
| `@tanstack/react-router` | `1.170.41` | التوجيه القائم على الملفات (File-based Routing) |
| `@tanstack/router-plugin` | `1.168.42` | إضافة توليد `routeTree.gen.ts` |
| `@tanstack/react-query` | `^5.101.1` | إدارة حالة البيانات والكاش |
| `@tanstack/react-query-persist-client` | `5.101.1` | حفظ الكاش محليًا |
| `@tanstack/query-async-storage-persister` | `5.101.1` | ربط الكاش بـ IndexedDB |
| `@tanstack/query-sync-storage-persister` | `5.101.1` | بديل تخزين متزامن |
| `@supabase/supabase-js` | `2.75.0` | عميل قاعدة البيانات والمصادقة والـ Realtime |
| `tailwindcss` / `@tailwindcss/vite` | `4.2.4` | تنسيق CSS (Tailwind v4) |
| `tw-animate-css` | `^1.3.4` | حركات CSS |
| `nitro` | `3.0.260603-beta` | محرك بناء الخادم (Cloudflare / Node) |
| `@radix-ui/react-*` | `1.1.x - 2.2.x` | مكونات UI الأساسية (أساس shadcn/ui) |
| `lucide-react` | `^0.575.0` | الأيقونات |
| `recharts` | `^2.15.4` | الرسوم البيانية في لوحة الإحصائيات |
| `react-hook-form` / `@hookform/resolvers` | `^7.71.2` / `^5.2.2` | إدارة النماذج والتحقق |
| `zod` | `^3.24.2` | التحقق من صحة المدخلات (العميل والخادم) |
| `sonner` | `^2.0.7` | رسائل التنبيه (Toasts) |
| `@fontsource/cairo` | `^5.2.7` | خط Cairo العربي محليًا |
| `pdfjs-dist` | `^6.1.200` | استخلاص نصوص وأرقام الكروت من ملفات PDF |
| `pdfmake` | `^0.3.11` | توليد تقارير وفواتير وسندات PDF |
| `arabic-persian-reshaper` | `^1.0.1` | تشكيل وربط الحروف العربية داخل PDF |
| `html2pdf.js` | `^0.14.0` | تحويل HTML إلى PDF/صورة |
| `write-excel-file` | `^4.1.1` | تصدير تقارير Excel (`.xlsx`) |
| `node-routeros` | `^1.6.9` | الاتصال الخادمي بأجهزة MikroTik (Binary API) |
| `idb-keyval` | `^6.3.0` | قاعدة بيانات محلية IndexedDB |
| `@sentry/react` | `^10.66.0` | تتبع الأخطاء (اختياري عبر `VITE_SENTRY_DSN`) |
| `date-fns` | `^4.1.0` | تنسيق ومعالجة التواريخ |
| `cmdk`, `vaul`, `input-otp`, `embla-carousel-react`, `react-day-picker`, `react-resizable-panels` | متنوعة | مكونات واجهة مساعدة (Dialog, Drawer, Calendar, OTP) |
| `@capacitor/app` | `^8.1.1` | أحداث التطبيق (العودة للخلف، الاستئناف، App Links) |
| `@capacitor/app-launcher` | `^8.0.1` | فتح تطبيقات خارجية (واتساب) |
| `@capacitor/browser` | `^8.0.4` | فتح الروابط الخارجية داخل المتصفح |
| `@capacitor/filesystem` | `^8.1.2` | حفظ ملفات PDF/التقارير على الهاتف |
| `@capacitor/local-notifications` | `^8.3.0` | عرض إشعارات محلية أثناء فتح التطبيق |
| `@capacitor/preferences` | `^8` | تخزين جلسة المصادقة بأمان في تخزين Android الأصلي |
| `@capacitor/push-notifications` | `^8.1.2` | استقبال إشعارات FCM وتسجيل Device Token |
| `@capacitor/share` | `^8.0.1` | مشاركة ملفات PDF والصور عبر تطبيقات الهاتف |
| `@capacitor-community/contacts` | `^8.0.0` | اختيار رقم زبون من جهات اتصال الهاتف |
| `@capacitor-community/file-opener` | `^8.0.1` | فتح ملفات PDF المحفوظة |
| `@capawesome/capacitor-badge` | `^8.0.2` | ضبط عدّاد الإشعارات على أيقونة التطبيق |

#### اعتماديات التطوير (`devDependencies`)
- `vite` (`8.0.16`), `typescript` (`^5.8.3`), `@vitejs/plugin-react` (`^5.2.0`), `@lovable.dev/vite-tanstack-config` (`2.28.0`)
- `@capacitor/core`, `@capacitor/cli`, `@capacitor/android` (`^8.4.2`), `@capacitor/splash-screen` (`^8.0.2`), `@capacitor/status-bar` (`^8.0.3`)
- `eslint` (`^9.32.0`), `prettier` (`^3.7.3`), `dotenv` (`^16.5.0`), `drizzle-kit`, `drizzle-orm`, `postgres` (`^3.4.9`)

### 2.4 شجرة الملفات والمجلدات مع وظيفة كل ملف مهم
```text
/
├── capacitor.config.ts            # إعدادات تطبيق Android/Capacitor ورابط الإنتاج والألوان والإضافات
├── vite.config.ts                 # إعداد Vite + TanStack Start + Nitro (node-server افتراضيًا)
├── tsconfig.json                  # إعداد TypeScript (strict: true, alias @/* -> ./src/*)
├── package.json                   # الحزم والأوامر (dev, build, start, prepare:android)
├── render.yaml                    # إعداد النشر التلقائي على Render
├── build-android.ps1              # سكربت PowerShell لبناء وتجهيز مشروع Android بالكامل
├── build-android.cmd              # سكربت Windows Batch مماثل لـ build-android.ps1
├── .env.example                   # قالب متغيرات البيئة الآمن
├── README.md                      # دليل التشغيل السريع بعد فك الضغط
├── DEPLOY_CLOUDFLARE.md           # دليل النشر الذاتي على Cloudflare Workers
├── DEPLOY_RENDER.md               # دليل النشر على Render
├── BUILD_APK.md                   # دليل بناء APK وAAB وتوقيع التطبيق
├── AGENTS.md                      # قواعد العمل المعمارية للوكلاء والمطورين
├── public/
│   ├── manifest.webmanifest       # بيان PWA (الاسم، الألوان، RTL)
│   ├── sw.js                      # Service Worker (NetworkFirst للصفحات، CacheFirst للأصول، فتح الإشعار)
│   ├── app-icon.png               # أيقونة التطبيق 1024x1024
│   └── favicon.ico                # أيقونة المتصفح
├── resources/
│   ├── icon.png / splash.png      # أصول Capacitor (الأيقونة وشاشة البداية)
│   └── firebase/google-services.json # (يُضاف محليًا قبل بناء APK - غير مرفوع في المستودع)
├── scripts/
│   ├── setup-android-firebase.mjs # حقن google-services.json، أذونات الإشعارات والبادج، وقناة Android في MainActivity
│   └── ensure-capacitor-contacts.mjs # حقن أذونات جهات الاتصال وتسجيل ContactsPlugin في MainActivity
├── supabase/
│   ├── config.toml                # إعداد مشروع Supabase المحلي
│   └── migrations/                # 131 ملف Migration SQL مرتبة زمنيًا
└── src/
    ├── server.ts                  # نقطة دخول الخادم: ترويسات OWASP الأمنية ومعالجة أخطاء SSR
    ├── start.ts                   # Middleware عالمي: attachSupabaseAuth + errorMiddleware
    ├── router.tsx                 # إعداد QueryClient + IndexedDB Persister + AutoSync + Router
    ├── routeTree.gen.ts           # شجرة المسارات المولّدة تلقائيًا (لا تُعدّل يدويًا)
    ├── styles.css                 # نظام التصميم (Tailwind v4 + ألوان OKLCH + خطوط + Safe Area)
    ├── integrations/supabase/     # (ملفات مولدة تلقائيًا — لا تُعدّل يدويًا)
    │   ├── client.ts              # عميل المتصفح (يحمل الجلسة ويطبق RLS)
    │   ├── client.server.ts       # عميل supabaseAdmin (خادمي فقط - يتجاوز RLS)
    │   ├── auth-attacher.ts       # إرفاق Bearer Token مع استدعاءات createServerFn
    │   ├── auth-middleware.ts     # requireSupabaseAuth للتحقق من JWT وبناء عميل RLS للمستخدم
    │   ├── previewAuthStorage.ts  # تخزين الجلسة في بيئة المعاينة
    │   └── types.ts               # أنواع TypeScript المولدة لقاعدة البيانات
    ├── routes/                    # 26 ملف مسار (الصفحات والتخطيطات)
    ├── components/                # 15 مكونًا مخصصًا + مجلد ui/ (مكونات shadcn/ui)
    ├── hooks/                     # 5 خطافات مخصصة (Realtime, Notifications, App Flags, Mobile)
    └── lib/                       # 59 ملف منطق أعمال، دوال خادمية، PDF، إشعارات، مايكروتك، واختبارات
```

---

## 3. قاعدة البيانات (Supabase / PostgreSQL)

تتكون قاعدة البيانات الفعلية من:
- **20 جدولًا** في المخطط `public`
- **2 نوع مخصص (Enums):**
  - `public.app_role`: `admin`, `agent`, `superadmin`, `user`
  - `public.card_status`: `AVAILABLE`, `ASSIGNED`, `SOLD`
- **71 قيدًا (Constraints)** (Primary Keys, Foreign Keys, Unique, Check)
- **58 فهرسًا (Indexes)**
- **120 دالة SQL / RPC**
- **19 مشغّلًا (Triggers)** (18 في `public` و1 في `auth.users`)
- **57 سياسة أمان على مستوى الصف (RLS Policies)**
- **0 Views** في `public`
- **0 Supabase Edge Functions** (المنطق الخادمي يعمل عبر TanStack Start Server Functions)
- **1 حاوية تخزين (Storage Bucket):** `order-receipts` (خاصة `public: false`)

### 3.1 مخطط العلاقات الأساسي (ER Diagram - Mermaid)

```mermaid
erDiagram
    networks ||--o{ profiles : "network_id"
    networks ||--o{ packages : "network_id"
    networks ||--o{ cards : "network_id"
    networks ||--o{ card_requests : "network_id"
    networks ||--o{ sales : "network_id"
    networks ||--o{ customers : "network_id"
    networks ||--o{ join_requests : "network_id"
    networks ||--o{ announcements : "network_id"
    networks ||--o{ mikrotiks : "network_id"
    networks ||--o{ user_orders : "network_id"
    packages ||--o{ cards : "package_id"
    packages ||--o{ card_requests : "package_id"
    packages ||--o{ sales : "package_id"
    card_requests ||--o{ request_payments : "request_id"
    customers ||--o{ customer_payments : "customer_id"
    customers ||--o{ sales : "customer_id"
    cards ||--o| sales : "card_id"
    profiles ||--o{ user_notifications : "user_id"
```

### 3.2 تفاصيل الجداول والأعمدة والقيود والفهارس وسياسات RLS

#### جدول `public.announcements`

التنبيهات الجماعية المرسلة من مدير الشبكة إلى مناديبه.

| العمود | النوع (`data_type` / `udt`) | يقبل NULL | القيمة الافتراضية |
|---|---|---|---|
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `network_id` | `uuid` | NO | `—` |
| `sender_id` | `uuid` | YES | `—` |
| `sender_name` | `text` | YES | `—` |
| `title` | `text` | NO | `—` |
| `body` | `text` | NO | `—` |
| `created_at` | `timestamp with time zone` (`timestamptz`) | NO | `now()` |

**القيود والمفاتيح (Constraints / PK / FK / CHECK / UNIQUE):**

- `announcements_network_id_fkey` (FOREIGN KEY): `FOREIGN KEY (network_id) REFERENCES networks(id) ON DELETE CASCADE`
- `announcements_sender_id_fkey` (FOREIGN KEY): `FOREIGN KEY (sender_id) REFERENCES auth.users(id) ON DELETE SET NULL`
- `announcements_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`

**الفهارس (Indexes):**

- `announcements_network_created_idx`: `CREATE INDEX announcements_network_created_idx ON public.announcements USING btree (network_id, created_at DESC)`
- `announcements_pkey`: `CREATE UNIQUE INDEX announcements_pkey ON public.announcements USING btree (id)`

**سياسات RLS (3 سياسات):**

- `announcements_delete_admin` — **DELETE** للأدوار `{authenticated}` (USING: `((has_role(auth.uid(), 'admin'::app_role) AND ((EXISTS ( SELECT 1    FROM profiles me   WHERE ((me.id = auth.uid()) AND (me.network_id = announcements.network_id)))) OR (EXISTS ( SELECT 1    FROM networks n   WHERE ((n.id = announcements.network_id) AND (n.owner_id = auth.uid())))))) OR is_superadmin(auth.uid()))`)
- `announcements_insert_admin` — **INSERT** للأدوار `{authenticated}` (WITH CHECK: `((sender_id = auth.uid()) AND ((has_role(auth.uid(), 'admin'::app_role) AND ((EXISTS ( SELECT 1    FROM profiles me   WHERE ((me.id = auth.uid()) AND (me.network_id = announcements.network_id)))) OR (EXISTS ( SELECT 1    FROM networks n   WHERE ((n.id = announcements.network_id) AND (n.owner_id = auth.uid())))))) OR is_superadmin(auth.uid())))`)
- `announcements_select_same_network` — **SELECT** للأدوار `{authenticated}` (USING: `((EXISTS ( SELECT 1    FROM profiles me   WHERE ((me.id = auth.uid()) AND (me.network_id = announcements.network_id)))) OR (EXISTS ( SELECT 1    FROM networks n   WHERE ((n.id = announcements.network_id) AND (n.owner_id = auth.uid())))) OR is_superadmin(auth.uid()))`)

#### جدول `public.app_flags`

أعلام الميزات العامة للتطبيق (مثل تفعيل/إخفاء قائمة أجهزة مايكروتك `mikrotiks_nav`).

| العمود | النوع (`data_type` / `udt`) | يقبل NULL | القيمة الافتراضية |
|---|---|---|---|
| `key` | `text` | NO | `—` |
| `enabled` | `boolean` (`bool`) | NO | `true` |
| `updated_at` | `timestamp with time zone` (`timestamptz`) | NO | `now()` |

**القيود والمفاتيح (Constraints / PK / FK / CHECK / UNIQUE):**

- `app_flags_pkey` (PRIMARY KEY): `PRIMARY KEY (key)`

**الفهارس (Indexes):**

- `app_flags_pkey`: `CREATE UNIQUE INDEX app_flags_pkey ON public.app_flags USING btree (key)`

**سياسات RLS (3 سياسات):**

- `app_flags_read` — **SELECT** للأدوار `{authenticated}` (USING: `(is_active_user(( SELECT auth.uid() AS uid)) AND (has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR has_role(( SELECT auth.uid() AS uid), 'superadmin'::app_role)))`)
- `app_flags_super_insert` — **INSERT** للأدوار `{authenticated}` (WITH CHECK: `has_role(auth.uid(), 'superadmin'::app_role)`)
- `app_flags_super_update` — **UPDATE** للأدوار `{authenticated}` (USING: `has_role(auth.uid(), 'superadmin'::app_role)` | WITH CHECK: `has_role(auth.uid(), 'superadmin'::app_role)`)

#### جدول `public.card_requests`

طلبات سحب الكروت من المناديب لمدير الشبكة مع حالة الموافقة/الرفض والمديونية والمدفوع.

| العمود | النوع (`data_type` / `udt`) | يقبل NULL | القيمة الافتراضية |
|---|---|---|---|
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `agent_id` | `uuid` | NO | `—` |
| `agent_username` | `text` | NO | `—` |
| `package_id` | `uuid` | NO | `—` |
| `network_id` | `uuid` | NO | `—` |
| `package_name` | `text` | NO | `—` |
| `network_name` | `text` | NO | `—` |
| `quantity` | `integer` (`int4`) | NO | `—` |
| `approved_quantity` | `integer` (`int4`) | YES | `—` |
| `status` | `text` | NO | `'PENDING'::text` |
| `notes` | `text` | YES | `—` |
| `reject_reason` | `text` | YES | `—` |
| `decided_by` | `uuid` | YES | `—` |
| `decided_at` | `timestamp with time zone` (`timestamptz`) | YES | `—` |
| `payment_method` | `text` | NO | `'CREDIT'::text` |
| `unit_price` | `numeric` | NO | `0` |
| `total_value` | `numeric` | NO | `0` |
| `paid_amount` | `numeric` | NO | `0` |
| `created_at` | `timestamp with time zone` (`timestamptz`) | NO | `now()` |
| `updated_at` | `timestamp with time zone` (`timestamptz`) | NO | `now()` |
| `agent_full_name` | `text` | YES | `—` |

**القيود والمفاتيح (Constraints / PK / FK / CHECK / UNIQUE):**

- `card_requests_payment_method_check` (CHECK): `CHECK ((payment_method = ANY (ARRAY['CASH'::text, 'CREDIT'::text])))`
- `card_requests_quantity_check` (CHECK): `CHECK ((quantity > 0))`
- `card_requests_status_check` (CHECK): `CHECK ((status = ANY (ARRAY['PENDING'::text, 'APPROVED'::text, 'REJECTED'::text])))`
- `card_requests_agent_id_fkey` (FOREIGN KEY): `FOREIGN KEY (agent_id) REFERENCES auth.users(id) ON DELETE CASCADE`
- `card_requests_decided_by_fkey` (FOREIGN KEY): `FOREIGN KEY (decided_by) REFERENCES auth.users(id) ON DELETE SET NULL`
- `card_requests_network_id_fkey` (FOREIGN KEY): `FOREIGN KEY (network_id) REFERENCES networks(id) ON DELETE CASCADE`
- `card_requests_package_id_fkey` (FOREIGN KEY): `FOREIGN KEY (package_id) REFERENCES packages(id) ON DELETE CASCADE`
- `card_requests_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`

**الفهارس (Indexes):**

- `card_requests_agent_idx`: `CREATE INDEX card_requests_agent_idx ON public.card_requests USING btree (agent_id, created_at DESC)`
- `card_requests_pkey`: `CREATE UNIQUE INDEX card_requests_pkey ON public.card_requests USING btree (id)`
- `card_requests_status_idx`: `CREATE INDEX card_requests_status_idx ON public.card_requests USING btree (status, created_at DESC)`

**سياسات RLS (4 سياسات):**

- `cr admin delete` — **DELETE** للأدوار `{authenticated}` (USING: `(network_id = admin_network(auth.uid()))`)
- `cr admin update` — **UPDATE** للأدوار `{authenticated}` (USING: `(network_id = admin_network(auth.uid()))` | WITH CHECK: `(network_id = admin_network(auth.uid()))`)
- `cr agent insert` — **INSERT** للأدوار `{authenticated}` (WITH CHECK: `((agent_id = auth.uid()) AND is_active_user(auth.uid()))`)
- `cr read` — **SELECT** للأدوار `{authenticated}` (USING: `((agent_id = auth.uid()) OR (network_id = admin_network(auth.uid())))`)

#### جدول `public.cards`

مخزون كروت الإنترنت (`AVAILABLE`, `ASSIGNED`, `SOLD`) مع اسم المستخدم وكلمة المرور للكرت.

| العمود | النوع (`data_type` / `udt`) | يقبل NULL | القيمة الافتراضية |
|---|---|---|---|
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `package_id` | `uuid` | NO | `—` |
| `network_id` | `uuid` | NO | `—` |
| `username` | `text` | NO | `—` |
| `password` | `text` | YES | `—` |
| `status` | `USER-DEFINED` (`card_status`) | NO | `'AVAILABLE'::card_status` |
| `sold_to` | `uuid` | YES | `—` |
| `sold_at` | `timestamp with time zone` (`timestamptz`) | YES | `—` |
| `assigned_to` | `uuid` | YES | `—` |
| `assigned_at` | `timestamp with time zone` (`timestamptz`) | YES | `—` |
| `created_at` | `timestamp with time zone` (`timestamptz`) | NO | `now()` |

**القيود والمفاتيح (Constraints / PK / FK / CHECK / UNIQUE):**

- `cards_assigned_to_fkey` (FOREIGN KEY): `FOREIGN KEY (assigned_to) REFERENCES auth.users(id) ON DELETE SET NULL`
- `cards_network_id_fkey` (FOREIGN KEY): `FOREIGN KEY (network_id) REFERENCES networks(id) ON DELETE CASCADE`
- `cards_package_id_fkey` (FOREIGN KEY): `FOREIGN KEY (package_id) REFERENCES packages(id) ON DELETE CASCADE`
- `cards_sold_to_fkey` (FOREIGN KEY): `FOREIGN KEY (sold_to) REFERENCES auth.users(id) ON DELETE SET NULL`
- `cards_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`
- `cards_package_id_username_key` (UNIQUE): `UNIQUE (package_id, username)`

**الفهارس (Indexes):**

- `cards_assigned_to_idx`: `CREATE INDEX cards_assigned_to_idx ON public.cards USING btree (assigned_to, package_id) WHERE (status = 'ASSIGNED'::card_status)`
- `cards_package_id_username_key`: `CREATE UNIQUE INDEX cards_package_id_username_key ON public.cards USING btree (package_id, username)`
- `cards_pkey`: `CREATE UNIQUE INDEX cards_pkey ON public.cards USING btree (id)`
- `cards_pkg_status_idx`: `CREATE INDEX cards_pkg_status_idx ON public.cards USING btree (package_id, status)`
- `cards_sold_to_idx`: `CREATE INDEX cards_sold_to_idx ON public.cards USING btree (sold_to)`
- `idx_cards_assigned_to`: `CREATE INDEX idx_cards_assigned_to ON public.cards USING btree (assigned_to) WHERE (assigned_to IS NOT NULL)`
- `idx_cards_network_status`: `CREATE INDEX idx_cards_network_status ON public.cards USING btree (network_id, status)`
- `idx_cards_package_status`: `CREATE INDEX idx_cards_package_status ON public.cards USING btree (package_id, status)`

**سياسات RLS (4 سياسات):**

- `cards admin delete` — **DELETE** للأدوار `{authenticated}` (USING: `(network_id = admin_network(auth.uid()))`)
- `cards admin insert` — **INSERT** للأدوار `{authenticated}` (WITH CHECK: `(network_id = admin_network(auth.uid()))`)
- `cards admin update` — **UPDATE** للأدوار `{authenticated}` (USING: `(network_id = admin_network(auth.uid()))`)
- `cards read` — **SELECT** للأدوار `{authenticated}` (USING: `((network_id = admin_network(auth.uid())) OR (assigned_to = auth.uid()) OR (sold_to = auth.uid()))`)

#### جدول `public.customer_payments`

حركات الزبائن المالية (المبالغ المضافة بالسالب والتسديدات بالموجب مع تصنيف `SALE`/`ADDED` أو `NULL` للقديم).

| العمود | النوع (`data_type` / `udt`) | يقبل NULL | القيمة الافتراضية |
|---|---|---|---|
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `customer_id` | `uuid` | NO | `—` |
| `agent_id` | `uuid` | NO | `—` |
| `network_id` | `uuid` | YES | `—` |
| `amount` | `numeric` | NO | `—` |
| `note` | `text` | YES | `—` |
| `created_at` | `timestamp with time zone` (`timestamptz`) | NO | `now()` |
| `payment_kind` | `text` | YES | `—` |

**القيود والمفاتيح (Constraints / PK / FK / CHECK / UNIQUE):**

- `customer_payments_amount_check` (CHECK): `CHECK ((amount <> (0)::numeric))`
- `customer_payments_payment_kind_check` (CHECK): `CHECK ((payment_kind = ANY (ARRAY['SALE'::text, 'ADDED'::text])))`
- `customer_payments_customer_id_fkey` (FOREIGN KEY): `FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE`
- `customer_payments_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`

**الفهارس (Indexes):**

- `customer_payments_pkey`: `CREATE UNIQUE INDEX customer_payments_pkey ON public.customer_payments USING btree (id)`
- `idx_customer_payments_agent`: `CREATE INDEX idx_customer_payments_agent ON public.customer_payments USING btree (agent_id)`
- `idx_customer_payments_customer`: `CREATE INDEX idx_customer_payments_customer ON public.customer_payments USING btree (customer_id)`

**سياسات RLS (2 سياسات):**

- `active agents read own customer payments` — **SELECT** للأدوار `{authenticated}` (USING: `((agent_id = ( SELECT auth.uid() AS uid)) AND is_active_user(( SELECT auth.uid() AS uid)) AND (EXISTS ( SELECT 1    FROM profiles p   WHERE ((p.id = ( SELECT auth.uid() AS uid)) AND (p.network_id IS NOT NULL) AND ((customer_payments.network_id IS NULL) OR (customer_payments.network_id = p.network_id))))))`)
- `admins view network customer payments` — **SELECT** للأدوار `{authenticated}` (USING: `((network_id IS NOT NULL) AND (network_id = admin_network(auth.uid())))`)

#### جدول `public.customers`

دليل الزبائن المرتبطين بكل مندوب وشبكة، مع رقم واتساب وسقف السحب الآجل (`credit_limit`).

| العمود | النوع (`data_type` / `udt`) | يقبل NULL | القيمة الافتراضية |
|---|---|---|---|
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `agent_id` | `uuid` | NO | `—` |
| `network_id` | `uuid` | YES | `—` |
| `name` | `text` | NO | `—` |
| `whatsapp` | `text` | NO | `—` |
| `created_at` | `timestamp with time zone` (`timestamptz`) | NO | `now()` |
| `updated_at` | `timestamp with time zone` (`timestamptz`) | NO | `now()` |
| `credit_limit` | `numeric` | YES | `—` |

**القيود والمفاتيح (Constraints / PK / FK / CHECK / UNIQUE):**

- `customers_agent_id_fkey` (FOREIGN KEY): `FOREIGN KEY (agent_id) REFERENCES auth.users(id) ON DELETE CASCADE`
- `customers_network_id_fkey` (FOREIGN KEY): `FOREIGN KEY (network_id) REFERENCES networks(id) ON DELETE SET NULL`
- `customers_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`

**الفهارس (Indexes):**

- `customers_agent_idx`: `CREATE INDEX customers_agent_idx ON public.customers USING btree (agent_id)`
- `customers_pkey`: `CREATE UNIQUE INDEX customers_pkey ON public.customers USING btree (id)`

**سياسات RLS (5 سياسات):**

- `active agents delete own customers` — **DELETE** للأدوار `{authenticated}` (USING: `((agent_id = ( SELECT auth.uid() AS uid)) AND is_active_user(( SELECT auth.uid() AS uid)) AND (EXISTS ( SELECT 1    FROM profiles p   WHERE ((p.id = ( SELECT auth.uid() AS uid)) AND (p.network_id IS NOT NULL) AND ((customers.network_id IS NULL) OR (customers.network_id = p.network_id))))))`)
- `active agents insert own customers` — **INSERT** للأدوار `{authenticated}` (WITH CHECK: `((agent_id = ( SELECT auth.uid() AS uid)) AND is_active_user(( SELECT auth.uid() AS uid)) AND (EXISTS ( SELECT 1    FROM profiles p   WHERE ((p.id = ( SELECT auth.uid() AS uid)) AND (p.network_id IS NOT NULL) AND ((customers.network_id IS NULL) OR (customers.network_id = p.network_id))))))`)
- `active agents read own customers` — **SELECT** للأدوار `{authenticated}` (USING: `((agent_id = ( SELECT auth.uid() AS uid)) AND is_active_user(( SELECT auth.uid() AS uid)) AND (EXISTS ( SELECT 1    FROM profiles p   WHERE ((p.id = ( SELECT auth.uid() AS uid)) AND (p.network_id IS NOT NULL) AND ((customers.network_id IS NULL) OR (customers.network_id = p.network_id))))))`)
- `active agents update own customers` — **UPDATE** للأدوار `{authenticated}` (USING: `((agent_id = ( SELECT auth.uid() AS uid)) AND is_active_user(( SELECT auth.uid() AS uid)) AND (EXISTS ( SELECT 1    FROM profiles p   WHERE ((p.id = ( SELECT auth.uid() AS uid)) AND (p.network_id IS NOT NULL) AND ((customers.network_id IS NULL) OR (customers.network_id = p.network_id))))))` | WITH CHECK: `((agent_id = ( SELECT auth.uid() AS uid)) AND is_active_user(( SELECT auth.uid() AS uid)) AND (EXISTS ( SELECT 1    FROM profiles p   WHERE ((p.id = ( SELECT auth.uid() AS uid)) AND (p.network_id IS NOT NULL) AND ((customers.network_id IS NULL) OR (customers.network_id = p.network_id))))))`)
- `admins view network customers` — **SELECT** للأدوار `{authenticated}` (USING: `((network_id IS NOT NULL) AND (network_id = admin_network(auth.uid())))`)

#### جدول `public.device_tokens`

رموز أجهزة FCM المسجلة لإشعارات Push لكل مستخدم ومنصة.

| العمود | النوع (`data_type` / `udt`) | يقبل NULL | القيمة الافتراضية |
|---|---|---|---|
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `user_id` | `uuid` | NO | `—` |
| `token` | `text` | NO | `—` |
| `platform` | `text` | NO | `'android'::text` |
| `created_at` | `timestamp with time zone` (`timestamptz`) | NO | `now()` |
| `updated_at` | `timestamp with time zone` (`timestamptz`) | NO | `now()` |

**القيود والمفاتيح (Constraints / PK / FK / CHECK / UNIQUE):**

- `device_tokens_user_id_fkey` (FOREIGN KEY): `FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE`
- `device_tokens_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`
- `device_tokens_token_key` (UNIQUE): `UNIQUE (token)`

**الفهارس (Indexes):**

- `device_tokens_pkey`: `CREATE UNIQUE INDEX device_tokens_pkey ON public.device_tokens USING btree (id)`
- `device_tokens_token_key`: `CREATE UNIQUE INDEX device_tokens_token_key ON public.device_tokens USING btree (token)`
- `device_tokens_user_idx`: `CREATE INDEX device_tokens_user_idx ON public.device_tokens USING btree (user_id)`

**سياسات RLS (1 سياسات):**

- `own device tokens` — **ALL** للأدوار `{authenticated}` (USING: `(auth.uid() = user_id)` | WITH CHECK: `(auth.uid() = user_id)`)

#### جدول `public.join_requests`

طلبات انضمام المناديب الجدد إلى الشبكات بانتظار موافقة مدير الشبكة.

| العمود | النوع (`data_type` / `udt`) | يقبل NULL | القيمة الافتراضية |
|---|---|---|---|
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `network_id` | `uuid` | NO | `—` |
| `agent_id` | `uuid` | NO | `—` |
| `agent_username` | `text` | NO | `—` |
| `agent_full_name` | `text` | YES | `—` |
| `agent_phone` | `text` | YES | `—` |
| `status` | `text` | NO | `'PENDING'::text` |
| `reject_reason` | `text` | YES | `—` |
| `requested_at` | `timestamp with time zone` (`timestamptz`) | NO | `now()` |
| `decided_at` | `timestamp with time zone` (`timestamptz`) | YES | `—` |
| `decided_by` | `uuid` | YES | `—` |

**القيود والمفاتيح (Constraints / PK / FK / CHECK / UNIQUE):**

- `join_requests_status_check` (CHECK): `CHECK ((status = ANY (ARRAY['PENDING'::text, 'APPROVED'::text, 'REJECTED'::text])))`
- `join_requests_agent_id_fkey` (FOREIGN KEY): `FOREIGN KEY (agent_id) REFERENCES auth.users(id) ON DELETE CASCADE`
- `join_requests_decided_by_fkey` (FOREIGN KEY): `FOREIGN KEY (decided_by) REFERENCES auth.users(id) ON DELETE SET NULL`
- `join_requests_network_id_fkey` (FOREIGN KEY): `FOREIGN KEY (network_id) REFERENCES networks(id) ON DELETE CASCADE`
- `join_requests_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`

**الفهارس (Indexes):**

- `join_requests_agent_idx`: `CREATE INDEX join_requests_agent_idx ON public.join_requests USING btree (agent_id)`
- `join_requests_network_status_idx`: `CREATE INDEX join_requests_network_status_idx ON public.join_requests USING btree (network_id, status)`
- `join_requests_pkey`: `CREATE UNIQUE INDEX join_requests_pkey ON public.join_requests USING btree (id)`

**سياسات RLS (2 سياسات):**

- `jr admin update` — **UPDATE** للأدوار `{authenticated}` (USING: `(network_id = admin_network(auth.uid()))` | WITH CHECK: `(network_id = admin_network(auth.uid()))`)
- `jr read` — **SELECT** للأدوار `{authenticated}` (USING: `((agent_id = auth.uid()) OR (network_id = admin_network(auth.uid())))`)

#### جدول `public.login_attempts`

سجل محاولات تسجيل الدخول الفاشلة والقفل المؤقت حسب رقم الجوال (حماية من التخمين Brute-Force).

| العمود | النوع (`data_type` / `udt`) | يقبل NULL | القيمة الافتراضية |
|---|---|---|---|
| `phone_key` | `text` | NO | `—` |
| `attempts` | `integer` (`int4`) | NO | `0` |
| `first_attempt_at` | `timestamp with time zone` (`timestamptz`) | NO | `now()` |
| `last_attempt_at` | `timestamp with time zone` (`timestamptz`) | NO | `now()` |
| `locked_until` | `timestamp with time zone` (`timestamptz`) | YES | `—` |

**القيود والمفاتيح (Constraints / PK / FK / CHECK / UNIQUE):**

- `login_attempts_pkey` (PRIMARY KEY): `PRIMARY KEY (phone_key)`

**الفهارس (Indexes):**

- `login_attempts_pkey`: `CREATE UNIQUE INDEX login_attempts_pkey ON public.login_attempts USING btree (phone_key)`

**سياسات RLS:** لا توجد سياسات عامة (مقفل بالكامل أمام `anon`/`authenticated`؛ يُقرأ ويُكتب فقط عبر دوال `SECURITY DEFINER` أو `service_role`).

#### جدول `public.logs`

سجل التدقيق والعمليات (Audit Logs) داخل النظام.

| العمود | النوع (`data_type` / `udt`) | يقبل NULL | القيمة الافتراضية |
|---|---|---|---|
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `user_id` | `uuid` | YES | `—` |
| `actor_username` | `text` | YES | `—` |
| `action` | `text` | NO | `—` |
| `entity` | `text` | YES | `—` |
| `entity_id` | `uuid` | YES | `—` |
| `metadata` | `jsonb` | YES | `—` |
| `created_at` | `timestamp with time zone` (`timestamptz`) | NO | `now()` |

**القيود والمفاتيح (Constraints / PK / FK / CHECK / UNIQUE):**

- `logs_user_id_fkey` (FOREIGN KEY): `FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL`
- `logs_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`

**الفهارس (Indexes):**

- `logs_created_idx`: `CREATE INDEX logs_created_idx ON public.logs USING btree (created_at DESC)`
- `logs_pkey`: `CREATE UNIQUE INDEX logs_pkey ON public.logs USING btree (id)`

**سياسات RLS (2 سياسات):**

- `logs admin delete` — **DELETE** للأدوار `{authenticated}` (USING: `(EXISTS ( SELECT 1    FROM profiles p   WHERE ((p.id = logs.user_id) AND (p.network_id = admin_network(auth.uid())))))`)
- `logs read` — **SELECT** للأدوار `{authenticated}` (USING: `((user_id = auth.uid()) OR (EXISTS ( SELECT 1    FROM profiles p   WHERE ((p.id = logs.user_id) AND (p.network_id = admin_network(auth.uid()))))))`)

#### جدول `public.mikrotiks`

بيانات اتصال أجهزة MikroTik RouterOS التابعة لكل شبكة (Host, Port, Username, Password, SSL, السماح بالبيع الفوري للمناديب).

| العمود | النوع (`data_type` / `udt`) | يقبل NULL | القيمة الافتراضية |
|---|---|---|---|
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `network_id` | `uuid` | NO | `—` |
| `name` | `text` | NO | `—` |
| `host` | `text` | NO | `—` |
| `username` | `text` | NO | `—` |
| `password` | `text` | NO | `''::text` |
| `port` | `integer` (`int4`) | NO | `8728` |
| `use_https` | `boolean` (`bool`) | NO | `false` |
| `notes` | `text` | YES | `—` |
| `created_by` | `uuid` | YES | `—` |
| `created_at` | `timestamp with time zone` (`timestamptz`) | NO | `now()` |
| `updated_at` | `timestamp with time zone` (`timestamptz`) | NO | `now()` |
| `allow_agent_provision` | `boolean` (`bool`) | NO | `false` |

**القيود والمفاتيح (Constraints / PK / FK / CHECK / UNIQUE):**

- `mikrotiks_network_id_fkey` (FOREIGN KEY): `FOREIGN KEY (network_id) REFERENCES networks(id) ON DELETE CASCADE`
- `mikrotiks_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`

**الفهارس (Indexes):**

- `mikrotiks_pkey`: `CREATE UNIQUE INDEX mikrotiks_pkey ON public.mikrotiks USING btree (id)`

**سياسات RLS (4 سياسات):**

- `mikrotiks admin delete` — **DELETE** للأدوار `{authenticated}` (USING: `(network_id = admin_network(auth.uid()))`)
- `mikrotiks admin insert` — **INSERT** للأدوار `{authenticated}` (WITH CHECK: `(network_id = admin_network(auth.uid()))`)
- `mikrotiks admin read` — **SELECT** للأدوار `{authenticated}` (USING: `(network_id = admin_network(auth.uid()))`)
- `mikrotiks admin update` — **UPDATE** للأدوار `{authenticated}` (USING: `(network_id = admin_network(auth.uid()))` | WITH CHECK: `(network_id = admin_network(auth.uid()))`)

#### جدول `public.networks`

الشبكات اللاسلكية المسجلة في المنصة ومالكها (`owner_id`) وعملتها وألوانها وهويتها.

| العمود | النوع (`data_type` / `udt`) | يقبل NULL | القيمة الافتراضية |
|---|---|---|---|
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `name` | `text` | NO | `—` |
| `description` | `text` | YES | `—` |
| `currency` | `text` | NO | `'ر.س'::text` |
| `primary_color` | `text` | NO | `'#009688'::text` |
| `secondary_color` | `text` | NO | `'#14B8A6'::text` |
| `logo_url` | `text` | YES | `—` |
| `cover_url` | `text` | YES | `—` |
| `is_active` | `boolean` (`bool`) | NO | `true` |
| `created_by` | `uuid` | YES | `—` |
| `created_at` | `timestamp with time zone` (`timestamptz`) | NO | `now()` |
| `updated_at` | `timestamp with time zone` (`timestamptz`) | NO | `now()` |
| `owner_id` | `uuid` | YES | `—` |

**القيود والمفاتيح (Constraints / PK / FK / CHECK / UNIQUE):**

- `networks_created_by_fkey` (FOREIGN KEY): `FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL`
- `networks_owner_id_fkey` (FOREIGN KEY): `FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE SET NULL`
- `networks_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`

**الفهارس (Indexes):**

- `networks_name_lower_uidx`: `CREATE UNIQUE INDEX networks_name_lower_uidx ON public.networks USING btree (lower(name))`
- `networks_owner_idx`: `CREATE INDEX networks_owner_idx ON public.networks USING btree (owner_id)`
- `networks_pkey`: `CREATE UNIQUE INDEX networks_pkey ON public.networks USING btree (id)`

**سياسات RLS (4 سياسات):**

- `networks owner delete` — **DELETE** للأدوار `{authenticated}` (USING: `((owner_id = ( SELECT auth.uid() AS uid)) AND (has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR is_superadmin(( SELECT auth.uid() AS uid))))`)
- `networks owner insert` — **INSERT** للأدوار `{authenticated}` (WITH CHECK: `((owner_id = ( SELECT auth.uid() AS uid)) AND (has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR is_superadmin(( SELECT auth.uid() AS uid))))`)
- `networks owner update` — **UPDATE** للأدوار `{authenticated}` (USING: `((owner_id = ( SELECT auth.uid() AS uid)) AND (has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR is_superadmin(( SELECT auth.uid() AS uid))))` | WITH CHECK: `((owner_id = ( SELECT auth.uid() AS uid)) AND (has_role(( SELECT auth.uid() AS uid), 'admin'::app_role) OR is_superadmin(( SELECT auth.uid() AS uid))))`)
- `networks read own` — **SELECT** للأدوار `{authenticated}` (USING: `((owner_id = auth.uid()) OR (id = ( SELECT profiles.network_id    FROM profiles   WHERE (profiles.id = auth.uid()))))`)

#### جدول `public.packages`

باقات الإنترنت لكل شبكة (الاسم، السعر، الحجم، السرعة، الصلاحية، اللون، بروفايل Hotspot).

| العمود | النوع (`data_type` / `udt`) | يقبل NULL | القيمة الافتراضية |
|---|---|---|---|
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `network_id` | `uuid` | NO | `—` |
| `name` | `text` | NO | `—` |
| `price` | `numeric` | NO | `—` |
| `data_size` | `text` | YES | `—` |
| `speed` | `text` | YES | `—` |
| `validity` | `text` | YES | `—` |
| `description` | `text` | YES | `—` |
| `color` | `text` | YES | `'#009688'::text` |
| `icon` | `text` | YES | `'wifi'::text` |
| `sort_order` | `integer` (`int4`) | NO | `0` |
| `is_active` | `boolean` (`bool`) | NO | `true` |
| `created_at` | `timestamp with time zone` (`timestamptz`) | NO | `now()` |
| `updated_at` | `timestamp with time zone` (`timestamptz`) | NO | `now()` |
| `allowed_time` | `text` | YES | `—` |
| `hotspot_profile` | `text` | YES | `—` |

**القيود والمفاتيح (Constraints / PK / FK / CHECK / UNIQUE):**

- `packages_price_check` (CHECK): `CHECK ((price >= (0)::numeric))`
- `packages_network_id_fkey` (FOREIGN KEY): `FOREIGN KEY (network_id) REFERENCES networks(id) ON DELETE CASCADE`
- `packages_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`

**الفهارس (Indexes):**

- `idx_packages_network`: `CREATE INDEX idx_packages_network ON public.packages USING btree (network_id)`
- `packages_network_idx`: `CREATE INDEX packages_network_idx ON public.packages USING btree (network_id)`
- `packages_pkey`: `CREATE UNIQUE INDEX packages_pkey ON public.packages USING btree (id)`

**سياسات RLS (4 سياسات):**

- `packages admin delete` — **DELETE** للأدوار `{authenticated}` (USING: `(network_id = admin_network(auth.uid()))`)
- `packages admin update` — **UPDATE** للأدوار `{authenticated}` (USING: `(network_id = admin_network(auth.uid()))` | WITH CHECK: `(network_id = admin_network(auth.uid()))`)
- `packages admin write` — **INSERT** للأدوار `{authenticated}` (WITH CHECK: `(network_id = admin_network(auth.uid()))`)
- `packages read` — **SELECT** للأدوار `{authenticated}` (USING: `((network_id = admin_network(auth.uid())) OR (is_active AND is_active_user(auth.uid()) AND (network_id = ( SELECT profiles.network_id    FROM profiles   WHERE (profiles.id = auth.uid())))))`)

#### جدول `public.password_reset_requests`

طلبات استعادة كلمة المرور المقدمة برقم الجوال للمعالجة من مدير التطبيق.

| العمود | النوع (`data_type` / `udt`) | يقبل NULL | القيمة الافتراضية |
|---|---|---|---|
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `phone` | `text` | NO | `—` |
| `note` | `text` | YES | `—` |
| `status` | `text` | NO | `'PENDING'::text` |
| `resolved_by` | `uuid` | YES | `—` |
| `resolved_at` | `timestamp with time zone` (`timestamptz`) | YES | `—` |
| `created_at` | `timestamp with time zone` (`timestamptz`) | NO | `now()` |

**القيود والمفاتيح (Constraints / PK / FK / CHECK / UNIQUE):**

- `password_reset_requests_resolved_by_fkey` (FOREIGN KEY): `FOREIGN KEY (resolved_by) REFERENCES auth.users(id) ON DELETE SET NULL`
- `password_reset_requests_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`

**الفهارس (Indexes):**

- `password_reset_requests_pkey`: `CREATE UNIQUE INDEX password_reset_requests_pkey ON public.password_reset_requests USING btree (id)`

**سياسات RLS (2 سياسات):**

- `superadmin_manages_reset_requests` — **ALL** للأدوار `{authenticated}` (USING: `has_role(auth.uid(), 'superadmin'::app_role)` | WITH CHECK: `has_role(auth.uid(), 'superadmin'::app_role)`)
- `superadmin_reads_reset_requests` — **SELECT** للأدوار `{authenticated}` (USING: `has_role(auth.uid(), 'superadmin'::app_role)`)

#### جدول `public.profiles`

الملفات الشخصية للمستخدمين (اسم المستخدم، الاسم الكامل، الجوال، حالة التفعيل، الشبكة المرتبطة).

| العمود | النوع (`data_type` / `udt`) | يقبل NULL | القيمة الافتراضية |
|---|---|---|---|
| `id` | `uuid` | NO | `—` |
| `username` | `text` | NO | `—` |
| `full_name` | `text` | YES | `—` |
| `is_active` | `boolean` (`bool`) | NO | `false` |
| `created_at` | `timestamp with time zone` (`timestamptz`) | NO | `now()` |
| `updated_at` | `timestamp with time zone` (`timestamptz`) | NO | `now()` |
| `phone` | `text` | YES | `—` |
| `network_id` | `uuid` | YES | `—` |

**القيود والمفاتيح (Constraints / PK / FK / CHECK / UNIQUE):**

- `profiles_id_fkey` (FOREIGN KEY): `FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE`
- `profiles_network_id_fkey` (FOREIGN KEY): `FOREIGN KEY (network_id) REFERENCES networks(id) ON DELETE SET NULL`
- `profiles_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`
- `profiles_username_key` (UNIQUE): `UNIQUE (username)`

**الفهارس (Indexes):**

- `idx_profiles_network`: `CREATE INDEX idx_profiles_network ON public.profiles USING btree (network_id)`
- `profiles_network_idx`: `CREATE INDEX profiles_network_idx ON public.profiles USING btree (network_id)`
- `profiles_pkey`: `CREATE UNIQUE INDEX profiles_pkey ON public.profiles USING btree (id)`
- `profiles_username_key`: `CREATE UNIQUE INDEX profiles_username_key ON public.profiles USING btree (username)`

**سياسات RLS (4 سياسات):**

- `profiles admin delete` — **DELETE** للأدوار `{authenticated}` (USING: `(network_id = admin_network(auth.uid()))`)
- `profiles read` — **SELECT** للأدوار `{authenticated}` (USING: `((id = auth.uid()) OR (network_id = admin_network(auth.uid())) OR (EXISTS ( SELECT 1    FROM join_requests jr   WHERE ((jr.agent_id = profiles.id) AND (jr.network_id = admin_network(auth.uid())) AND (jr.status = 'PENDING'::text)))))`)
- `profiles self insert` — **INSERT** للأدوار `{authenticated}` (WITH CHECK: `(((id = auth.uid()) AND (network_id IS NULL)) OR ((network_id IS NOT NULL) AND (network_id = admin_network(auth.uid()))))`)
- `profiles update` — **UPDATE** للأدوار `{authenticated}` (USING: `((id = auth.uid()) OR (network_id = admin_network(auth.uid())))` | WITH CHECK: `((id = auth.uid()) OR (network_id = admin_network(auth.uid())))`)

#### جدول `public.request_payments`

دفعات السداد المسجلة على طلبات سحب الكروت (`card_requests`).

| العمود | النوع (`data_type` / `udt`) | يقبل NULL | القيمة الافتراضية |
|---|---|---|---|
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `request_id` | `uuid` | NO | `—` |
| `amount` | `numeric` | NO | `—` |
| `note` | `text` | YES | `—` |
| `recorded_by` | `uuid` | NO | `—` |
| `recorded_by_username` | `text` | YES | `—` |
| `created_at` | `timestamp with time zone` (`timestamptz`) | NO | `now()` |

**القيود والمفاتيح (Constraints / PK / FK / CHECK / UNIQUE):**

- `request_payments_amount_check` (CHECK): `CHECK ((amount > (0)::numeric))`
- `request_payments_request_id_fkey` (FOREIGN KEY): `FOREIGN KEY (request_id) REFERENCES card_requests(id) ON DELETE CASCADE`
- `request_payments_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`

**الفهارس (Indexes):**

- `idx_request_payments_request`: `CREATE INDEX idx_request_payments_request ON public.request_payments USING btree (request_id)`
- `request_payments_pkey`: `CREATE UNIQUE INDEX request_payments_pkey ON public.request_payments USING btree (id)`

**سياسات RLS (1 سياسات):**

- `rp read` — **SELECT** للأدوار `{authenticated}` (USING: `(EXISTS ( SELECT 1    FROM card_requests r   WHERE ((r.id = request_payments.request_id) AND ((r.agent_id = auth.uid()) OR (r.network_id = admin_network(auth.uid()))))))`)

#### جدول `public.sales`

سجل عمليات بيع الكروت (رقم الفاتورة، الكرت، الباقة، المندوب، الزبون، السعر، داخلي/خارجي).

| العمود | النوع (`data_type` / `udt`) | يقبل NULL | القيمة الافتراضية |
|---|---|---|---|
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `transaction_no` | `text` | NO | `((('TX-'::text \|\| to_char(now(), 'YYYYMMDD'::text)) \|\| '-'::text) \|\| lpad((floor((random() * (100000)::double precision)))::text, 5, '0'::text))` |
| `card_id` | `uuid` | YES | `—` |
| `package_id` | `uuid` | NO | `—` |
| `network_id` | `uuid` | NO | `—` |
| `agent_id` | `uuid` | YES | `—` |
| `price` | `numeric` | NO | `—` |
| `package_name` | `text` | NO | `—` |
| `network_name` | `text` | NO | `—` |
| `agent_username` | `text` | NO | `—` |
| `sold_at` | `timestamp with time zone` (`timestamptz`) | NO | `now()` |
| `buyer_name` | `text` | YES | `—` |
| `customer_id` | `uuid` | YES | `—` |
| `card_number` | `text` | YES | `—` |
| `is_external` | `boolean` (`bool`) | NO | `false` |
| `agent_full_name` | `text` | YES | `—` |

**القيود والمفاتيح (Constraints / PK / FK / CHECK / UNIQUE):**

- `sales_agent_id_fkey` (FOREIGN KEY): `FOREIGN KEY (agent_id) REFERENCES auth.users(id) ON DELETE SET NULL`
- `sales_card_id_fkey` (FOREIGN KEY): `FOREIGN KEY (card_id) REFERENCES cards(id) ON DELETE CASCADE`
- `sales_customer_id_fkey` (FOREIGN KEY): `FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE SET NULL`
- `sales_network_id_fkey` (FOREIGN KEY): `FOREIGN KEY (network_id) REFERENCES networks(id) ON DELETE CASCADE`
- `sales_package_id_fkey` (FOREIGN KEY): `FOREIGN KEY (package_id) REFERENCES packages(id) ON DELETE CASCADE`
- `sales_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`
- `sales_transaction_no_key` (UNIQUE): `UNIQUE (transaction_no)`

**الفهارس (Indexes):**

- `idx_sales_network`: `CREATE INDEX idx_sales_network ON public.sales USING btree (network_id)`
- `idx_sales_package`: `CREATE INDEX idx_sales_package ON public.sales USING btree (package_id)`
- `sales_agent_idx`: `CREATE INDEX sales_agent_idx ON public.sales USING btree (agent_id)`
- `sales_card_id_unique`: `CREATE UNIQUE INDEX sales_card_id_unique ON public.sales USING btree (card_id) WHERE (card_id IS NOT NULL)`
- `sales_customer_idx`: `CREATE INDEX sales_customer_idx ON public.sales USING btree (customer_id)`
- `sales_date_idx`: `CREATE INDEX sales_date_idx ON public.sales USING btree (sold_at DESC)`
- `sales_pkey`: `CREATE UNIQUE INDEX sales_pkey ON public.sales USING btree (id)`
- `sales_pkg_idx`: `CREATE INDEX sales_pkg_idx ON public.sales USING btree (package_id)`
- `sales_transaction_no_key`: `CREATE UNIQUE INDEX sales_transaction_no_key ON public.sales USING btree (transaction_no)`

**سياسات RLS (4 سياسات):**

- `admin update sales in network` — **UPDATE** للأدوار `{authenticated}` (USING: `(network_id = admin_network(auth.uid()))` | WITH CHECK: `(network_id = admin_network(auth.uid()))`)
- `agents update own sale customer` — **UPDATE** للأدوار `{authenticated}` (USING: `(agent_id = auth.uid())` | WITH CHECK: `(agent_id = auth.uid())`)
- `sales read` — **SELECT** للأدوار `{authenticated}` (USING: `((network_id = admin_network(auth.uid())) OR (agent_id = auth.uid()))`)
- `sales update buyer_name by agent` — **UPDATE** للأدوار `{authenticated}` (USING: `(agent_id = auth.uid())` | WITH CHECK: `(agent_id = auth.uid())`)

#### جدول `public.user_notifications`

السجل الدائم لإشعارات المستخدم وحالة القراءة لحساب عدّاد الأيقونة الحقيقي (`App Icon Badge`).

| العمود | النوع (`data_type` / `udt`) | يقبل NULL | القيمة الافتراضية |
|---|---|---|---|
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `user_id` | `uuid` | NO | `—` |
| `network_id` | `uuid` | YES | `—` |
| `kind` | `text` | NO | `—` |
| `title` | `text` | NO | `—` |
| `body` | `text` | NO | `''::text` |
| `path` | `text` | NO | `'/app'::text` |
| `tag` | `text` | YES | `—` |
| `dedupe_key` | `text` | YES | `—` |
| `is_read` | `boolean` (`bool`) | NO | `false` |
| `read_at` | `timestamp with time zone` (`timestamptz`) | YES | `—` |
| `created_at` | `timestamp with time zone` (`timestamptz`) | NO | `now()` |

**القيود والمفاتيح (Constraints / PK / FK / CHECK / UNIQUE):**

- `user_notifications_network_id_fkey` (FOREIGN KEY): `FOREIGN KEY (network_id) REFERENCES networks(id) ON DELETE CASCADE`
- `user_notifications_user_id_fkey` (FOREIGN KEY): `FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE`
- `user_notifications_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`

**الفهارس (Indexes):**

- `user_notifications_pkey`: `CREATE UNIQUE INDEX user_notifications_pkey ON public.user_notifications USING btree (id)`
- `user_notifications_user_dedupe_uidx`: `CREATE UNIQUE INDEX user_notifications_user_dedupe_uidx ON public.user_notifications USING btree (user_id, dedupe_key) WHERE (dedupe_key IS NOT NULL)`
- `user_notifications_user_unread_idx`: `CREATE INDEX user_notifications_user_unread_idx ON public.user_notifications USING btree (user_id, is_read, created_at DESC)`

**سياسات RLS (3 سياسات):**

- `Users can delete own notifications` — **DELETE** للأدوار `{authenticated}` (USING: `(user_id = ( SELECT auth.uid() AS uid))`)
- `Users can select own notifications` — **SELECT** للأدوار `{authenticated}` (USING: `(user_id = ( SELECT auth.uid() AS uid))`)
- `Users can update own notifications` — **UPDATE** للأدوار `{authenticated}` (USING: `(user_id = ( SELECT auth.uid() AS uid))` | WITH CHECK: `(user_id = ( SELECT auth.uid() AS uid))`)

#### جدول `public.user_orders`

طلبات شراء الكروت المباشرة مع إيصال الدفع (`receipt_path` في Storage).

| العمود | النوع (`data_type` / `udt`) | يقبل NULL | القيمة الافتراضية |
|---|---|---|---|
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `user_id` | `uuid` | NO | `—` |
| `package_id` | `uuid` | NO | `—` |
| `network_id` | `uuid` | NO | `—` |
| `package_name` | `text` | NO | `—` |
| `network_name` | `text` | NO | `—` |
| `price` | `numeric` | NO | `—` |
| `status` | `text` | NO | `'PENDING'::text` |
| `bank_account` | `text` | YES | `—` |
| `bank_ref` | `text` | YES | `—` |
| `card_id` | `uuid` | YES | `—` |
| `card_username` | `text` | YES | `—` |
| `card_password` | `text` | YES | `—` |
| `paid_at` | `timestamp with time zone` (`timestamptz`) | YES | `—` |
| `created_at` | `timestamp with time zone` (`timestamptz`) | NO | `now()` |
| `updated_at` | `timestamp with time zone` (`timestamptz`) | NO | `now()` |
| `customer_name` | `text` | YES | `—` |
| `note` | `text` | YES | `—` |
| `reject_reason` | `text` | YES | `—` |
| `approved_by` | `uuid` | YES | `—` |
| `approved_at` | `timestamp with time zone` (`timestamptz`) | YES | `—` |
| `receipt_path` | `text` | YES | `—` |

**القيود والمفاتيح (Constraints / PK / FK / CHECK / UNIQUE):**

- `user_orders_card_id_fkey` (FOREIGN KEY): `FOREIGN KEY (card_id) REFERENCES cards(id) ON DELETE SET NULL`
- `user_orders_network_id_fkey` (FOREIGN KEY): `FOREIGN KEY (network_id) REFERENCES networks(id) ON DELETE RESTRICT`
- `user_orders_package_id_fkey` (FOREIGN KEY): `FOREIGN KEY (package_id) REFERENCES packages(id) ON DELETE RESTRICT`
- `user_orders_user_id_fkey` (FOREIGN KEY): `FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE`
- `user_orders_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`

**الفهارس (Indexes):**

- `user_orders_pkey`: `CREATE UNIQUE INDEX user_orders_pkey ON public.user_orders USING btree (id)`
- `user_orders_user_idx`: `CREATE INDEX user_orders_user_idx ON public.user_orders USING btree (user_id, created_at DESC)`

**سياسات RLS (4 سياسات):**

- `network admin orders select` — **SELECT** للأدوار `{authenticated}` (USING: `(network_id = admin_network(auth.uid()))`)
- `network admin orders update` — **UPDATE** للأدوار `{authenticated}` (USING: `(network_id = admin_network(auth.uid()))` | WITH CHECK: `(network_id = admin_network(auth.uid()))`)
- `own orders insert` — **INSERT** للأدوار `{authenticated}` (WITH CHECK: `((user_id = auth.uid()) AND (status = 'PENDING'::text))`)
- `own orders select` — **SELECT** للأدوار `{authenticated}` (USING: `(auth.uid() = user_id)`)

#### جدول `public.user_roles`

جدول الأدوار المعزول (`admin`, `agent`, `superadmin`, `user`) لتطبيق صلاحيات RLS بأمان.

| العمود | النوع (`data_type` / `udt`) | يقبل NULL | القيمة الافتراضية |
|---|---|---|---|
| `id` | `uuid` | NO | `gen_random_uuid()` |
| `user_id` | `uuid` | NO | `—` |
| `role` | `USER-DEFINED` (`app_role`) | NO | `—` |
| `created_at` | `timestamp with time zone` (`timestamptz`) | NO | `now()` |

**القيود والمفاتيح (Constraints / PK / FK / CHECK / UNIQUE):**

- `user_roles_user_id_fkey` (FOREIGN KEY): `FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE`
- `user_roles_pkey` (PRIMARY KEY): `PRIMARY KEY (id)`
- `user_roles_user_id_role_key` (UNIQUE): `UNIQUE (user_id, role)`

**الفهارس (Indexes):**

- `user_roles_pkey`: `CREATE UNIQUE INDEX user_roles_pkey ON public.user_roles USING btree (id)`
- `user_roles_user_id_role_key`: `CREATE UNIQUE INDEX user_roles_user_id_role_key ON public.user_roles USING btree (user_id, role)`

**سياسات RLS (1 سياسات):**

- `user_roles read` — **SELECT** للأدوار `{authenticated}` (USING: `((user_id = auth.uid()) OR (EXISTS ( SELECT 1    FROM profiles p   WHERE ((p.id = user_roles.user_id) AND (p.network_id = admin_network(auth.uid()))))))`)


### 3.3 المشغّلات (Triggers) — 19 مشغّلًا فعليًا

| الجدول | اسم المشغّل | التوقيت والحدث | الدالة المنفّذة |
|---|---|---|---|
| `auth.users` | `on_auth_user_created` | `AFTER INSERT` | `handle_new_user()` |
| `public.card_requests` | `card_requests_touch` | `BEFORE UPDATE` | `touch_updated_at()` |
| `public.card_requests` | `trg_enforce_card_request_price` | `BEFORE INSERT` | `enforce_card_request_price()` |
| `public.customers` | `customers_touch_updated_at` | `BEFORE UPDATE` | `touch_updated_at()` |
| `public.customers` | `trg_prevent_duplicate_customer` | `BEFORE INSERT OR UPDATE OF name, whatsapp` | `prevent_duplicate_customer()` |
| `public.customers` | `trg_protect_customer_credit_limit` | `BEFORE INSERT OR UPDATE` | `protect_customer_credit_limit()` |
| `public.mikrotiks` | `mikrotiks_touch_updated_at` | `BEFORE UPDATE` | `touch_updated_at()` |
| `public.networks` | `networks_touch` | `BEFORE UPDATE` | `touch_updated_at()` |
| `public.networks` | `trg_networks_sync_owner_profile` | `AFTER INSERT OR UPDATE OF owner_id` | `sync_owner_profile_network()` |
| `public.packages` | `packages_touch` | `BEFORE UPDATE` | `touch_updated_at()` |
| `public.profiles` | `prevent_non_admin_activation` | `BEFORE UPDATE` | `prevent_non_admin_activation()` |
| `public.profiles` | `profiles_touch` | `BEFORE UPDATE` | `touch_updated_at()` |
| `public.profiles` | `trg_prevent_profile_network_self_insert` | `BEFORE INSERT` | `prevent_profile_network_self_insert()` |
| `public.profiles` | `trg_prevent_profile_privilege_escalation` | `BEFORE UPDATE` | `prevent_profile_privilege_escalation()` |
| `public.sales` | `trg_enforce_customer_credit_limit` | `BEFORE INSERT OR UPDATE OF customer_id` | `enforce_customer_credit_limit()` |
| `public.sales` | `trg_prevent_resell_card` | `BEFORE INSERT` | `prevent_resell_card()` |
| `public.sales` | `trg_restrict_agent_sales_update` | `BEFORE UPDATE` | `restrict_agent_sales_update()` |
| `public.sales` | `trg_sales_fill_card_number` | `BEFORE INSERT` | `sales_fill_card_number()` |
| `public.user_orders` | `user_orders_touch` | `BEFORE UPDATE` | `touch_updated_at()` |

### 3.4 جميع الدوال المخزنة (SQL Functions & RPCs) — 120 دالة

| اسم الدالة | المعاملات | نوع الإرجاع | اللغة | `SECURITY DEFINER` |
|---|---|---|---|---|
| `_admin_check_agent` | `_agent uuid` | `void` | `plpgsql` | نعم |
| `admin_add_agent_customer` | `_agent uuid, _name text, _whatsapp text` | `uuid` | `plpgsql` | نعم |
| `admin_agent_cabin` | `_agent uuid` | `TABLE(package_id uuid, package_name text, price numeric, color text...` | `plpgsql` | نعم |
| `admin_agent_customers` | `_agent uuid` | `TABLE(id uuid, name text, whatsapp text)` | `plpgsql` | نعم |
| `admin_cabin_agents` | `—` | `TABLE(id uuid, username text, full_name text)` | `sql` | نعم |
| `admin_delete_agent` | `_agent_id uuid` | `jsonb` | `plpgsql` | نعم |
| `admin_delete_cards` | `_ids uuid[]` | `TABLE(deleted integer, skipped_sold integer)` | `plpgsql` | نعم |
| `admin_delete_cards` | `_ids uuid[], _force boolean` | `TABLE(deleted integer, skipped_sold integer)` | `plpgsql` | نعم |
| `admin_delete_network` | `_network_id uuid` | `void` | `plpgsql` | نعم |
| `admin_delete_package` | `_package_id uuid` | `void` | `plpgsql` | نعم |
| `admin_delete_request_payment` | `_payment_id uuid` | `TABLE(paid_amount numeric, remaining numeric)` | `plpgsql` | نعم |
| `admin_delete_user_orders` | `_ids uuid[]` | `integer` | `plpgsql` | نعم |
| `admin_list_cards` | `_network_id uuid, _package_id uuid, _agent_id uuid, _search text, _limit integer` | `TABLE(id uuid, username text, password text, status text, package_i...` | `plpgsql` | نعم |
| `admin_merge_customers` | `_source uuid, _target uuid` | `void` | `plpgsql` | نعم |
| `admin_network` | `_uid uuid` | `uuid` | `sql` | نعم |
| `admin_reset_balance` | `—` | `TABLE(cleared numeric, requests_updated integer, payments_deleted i...` | `plpgsql` | نعم |
| `admin_reset_paid` | `_agent_id uuid` | `TABLE(cleared numeric, requests_updated integer, payments_deleted i...` | `plpgsql` | نعم |
| `admin_reverse_sale` | `_sale_id uuid` | `jsonb` | `plpgsql` | نعم |
| `admin_sell_for_agent` | `_agent uuid, _package_id uuid, _customer_id uuid` | `TABLE(sale_id uuid, transaction_no text, card_username text, card_p...` | `plpgsql` | نعم |
| `admin_set_customer_limit` | `_customer_id uuid, _limit numeric` | `void` | `plpgsql` | نعم |
| `admin_settle_customer_via_agent` | `_customer_id uuid, _amount numeric, _note text` | `TABLE(customer_paid numeric, customer_balance numeric, agent_applie...` | `plpgsql` | نعم |
| `admin_stats` | `—` | `jsonb` | `plpgsql` | نعم |
| `admin_transfer_customer` | `_customer_id uuid, _to_agent uuid` | `TABLE(moved_cards integer, moved_sales integer, amount numeric)` | `plpgsql` | نعم |
| `admin_transfer_customer_merge` | `_customer_id uuid, _to_agent uuid, _merge_into uuid` | `TABLE(moved_cards integer, moved_sales integer, amount numeric)` | `plpgsql` | نعم |
| `admin_transfer_sold_cards` | `_ids uuid[], _to_agent uuid, _force_customer uuid` | `TABLE(moved integer, amount numeric)` | `plpgsql` | نعم |
| `admin_unassign_cards` | `_ids uuid[]` | `integer` | `plpgsql` | نعم |
| `admin_update_agent` | `_agent_id uuid, _full_name text, _phone text, _password text, _update_full_name boolean...` | `jsonb` | `plpgsql` | نعم |
| `admin_update_request_payment` | `_payment_id uuid, _amount numeric, _note text` | `TABLE(paid_amount numeric, remaining numeric)` | `plpgsql` | نعم |
| `admin_user_orders` | `_status text` | `TABLE(id uuid, user_id uuid, customer_name text, username text, pho...` | `sql` | نعم |
| `admin_wipe_database` | `—` | `jsonb` | `plpgsql` | نعم |
| `agent_cabin` | `—` | `TABLE(package_id uuid, package_name text, network_id uuid, network_...` | `plpgsql` | نعم |
| `agent_hotspot_router` | `—` | `TABLE(id uuid, name text, host text, port integer, use_https boolea...` | `plpgsql` | نعم |
| `agent_list_package_cards` | `_package_id uuid` | `TABLE(id uuid, username text, status card_status, assigned_at times...` | `sql` | نعم |
| `agent_push_targets` | `_agent_id uuid` | `TABLE(user_id uuid, token text)` | `sql` | نعم |
| `agent_push_tokens` | `_agent_id uuid` | `TABLE(token text)` | `sql` | نعم |
| `approve_card_request` | `_request_id uuid` | `TABLE(approved integer, remaining integer)` | `plpgsql` | نعم |
| `approve_join_request` | `_request_id uuid` | `void` | `plpgsql` | نعم |
| `approve_user_order` | `_order_id uuid` | `TABLE(card_username text, card_password text)` | `plpgsql` | نعم |
| `bulk_upload_cards` | `_package_id uuid, _entries jsonb` | `TABLE(inserted integer, duplicates integer, errors integer)` | `plpgsql` | نعم |
| `create_my_network` | `_name text` | `uuid` | `plpgsql` | نعم |
| `dashboard_breakdown` | `—` | `jsonb` | `plpgsql` | نعم |
| `delete_customer` | `_customer_id uuid, _delete_cards boolean` | `void` | `plpgsql` | نعم |
| `delete_customer_payment` | `_payment_id uuid` | `void` | `plpgsql` | نعم |
| `delete_my_orders` | `_ids uuid[]` | `integer` | `plpgsql` | نعم |
| `delete_sale` | `_sale_id uuid` | `void` | `plpgsql` | نعم |
| `delete_sale` | `_sale_id uuid, _delete_card boolean` | `void` | `plpgsql` | نعم |
| `enforce_card_request_price` | `—` | `trigger` | `plpgsql` | نعم |
| `enforce_customer_credit_limit` | `—` | `trigger` | `plpgsql` | نعم |
| `handle_new_user` | `—` | `trigger` | `plpgsql` | نعم |
| `has_role` | `_user_id uuid, _role app_role` | `boolean` | `sql` | نعم |
| `is_active_user` | `_user_id uuid` | `boolean` | `sql` | نعم |
| `is_superadmin` | `_uid uuid` | `boolean` | `sql` | نعم |
| `list_active_networks` | `—` | `TABLE(id uuid, name text)` | `sql` | نعم |
| `login_guard_check` | `_phone text` | `integer` | `plpgsql` | نعم |
| `login_guard_record` | `_phone text, _ok boolean` | `integer` | `plpgsql` | نعم |
| `mark_notifications_read` | `_ids uuid[], _path text` | `integer` | `plpgsql` | نعم |
| `my_orders` | `—` | `TABLE(id uuid, package_name text, network_name text, price numeric,...` | `sql` | نعم |
| `my_owned_network_id` | `—` | `uuid` | `sql` | نعم |
| `network_admin_push_targets` | `_network_id uuid` | `TABLE(user_id uuid, token text)` | `sql` | نعم |
| `network_admin_push_tokens` | `_network_id uuid` | `TABLE(token text)` | `sql` | نعم |
| `network_agent_push_targets` | `_network_id uuid` | `TABLE(user_id uuid, token text)` | `sql` | نعم |
| `network_agent_push_tokens` | `_network_id uuid` | `TABLE(token text)` | `sql` | نعم |
| `network_customers` | `—` | `TABLE(id uuid, name text, whatsapp text, created_at timestamp with ...` | `plpgsql` | نعم |
| `next_invoice_number` | `—` | `bigint` | `sql` | نعم |
| `norm_customer_name` | `_n text` | `text` | `sql` | لا |
| `norm_customer_phone` | `_p text` | `text` | `sql` | لا |
| `package_counts` | `_network_id uuid` | `TABLE(package_id uuid, available integer, assigned integer, sold in...` | `plpgsql` | نعم |
| `prevent_duplicate_customer` | `—` | `trigger` | `plpgsql` | نعم |
| `prevent_non_admin_activation` | `—` | `trigger` | `plpgsql` | نعم |
| `prevent_profile_network_self_insert` | `—` | `trigger` | `plpgsql` | نعم |
| `prevent_profile_privilege_escalation` | `—` | `trigger` | `plpgsql` | نعم |
| `prevent_resell_card` | `—` | `trigger` | `plpgsql` | لا |
| `protect_customer_credit_limit` | `—` | `trigger` | `plpgsql` | نعم |
| `reconcile_agent_debts` | `_network_id uuid` | `TABLE(created integer, total_value numeric)` | `plpgsql` | نعم |
| `record_customer_charge` | `_customer_id uuid, _amount numeric, _note text` | `uuid` | `plpgsql` | نعم |
| `record_customer_repayment` | `_customer_id uuid, _amount numeric, _payment_kind text, _note text` | `TABLE(customer_paid numeric, customer_balance numeric, agent_applie...` | `plpgsql` | نعم |
| `record_external_sale` | `_customer_id uuid, _package_id uuid, _quantity integer, _card_number text, _unit_price ...` | `integer` | `plpgsql` | نعم |
| `record_request_payment` | `_request_id uuid, _amount numeric, _note text` | `TABLE(paid_amount numeric, remaining numeric)` | `plpgsql` | نعم |
| `register_device_token` | `_token text, _platform text` | `void` | `plpgsql` | نعم |
| `reject_card_request` | `_request_id uuid, _reason text` | `void` | `plpgsql` | نعم |
| `reject_join_request` | `_request_id uuid, _reason text` | `void` | `plpgsql` | نعم |
| `reject_user_order` | `_order_id uuid, _reason text` | `void` | `plpgsql` | نعم |
| `request_cards` | `_package_id uuid, _quantity integer, _notes text, _payment_method text` | `uuid` | `plpgsql` | نعم |
| `restore_create_agent` | `_username text, _full_name text, _phone text` | `uuid` | `plpgsql` | نعم |
| `restore_insert_rows` | `_table text, _rows jsonb` | `integer` | `plpgsql` | نعم |
| `restore_profile_index` | `—` | `jsonb` | `plpgsql` | نعم |
| `restore_wipe_my_network` | `—` | `jsonb` | `plpgsql` | نعم |
| `restrict_agent_sales_update` | `—` | `trigger` | `plpgsql` | نعم |
| `sales_fill_card_number` | `—` | `trigger` | `plpgsql` | نعم |
| `sell_card` | `_package_id uuid` | `TABLE(sale_id uuid, transaction_no text, card_username text, card_p...` | `plpgsql` | نعم |
| `sell_instant_card` | `_package_id uuid, _username text, _password text` | `TABLE(sale_id uuid, transaction_no text, card_username text, card_p...` | `plpgsql` | نعم |
| `set_agent_active` | `_agent_id uuid, _active boolean` | `void` | `plpgsql` | نعم |
| `set_agent_network` | `_agent_id uuid, _network_id uuid` | `void` | `plpgsql` | نعم |
| `settle_agent_debt` | `_agent_id uuid, _amount numeric, _note text` | `TABLE(applied numeric, remaining_debt numeric, payments_count integer)` | `plpgsql` | نعم |
| `sold_card_credentials` | `_card_ids uuid[]` | `TABLE(id uuid, username text, password text)` | `sql` | نعم |
| `submit_password_reset_request` | `_phone text, _note text` | `void` | `plpgsql` | نعم |
| `superadmin_agents` | `—` | `TABLE(id uuid, username text, full_name text, phone text, is_active...` | `plpgsql` | نعم |
| `superadmin_cards` | `_network_id uuid, _package_id uuid, _status text, _search text, _limit integer` | `TABLE(id uuid, username text, password text, status text, package_i...` | `plpgsql` | نعم |
| `superadmin_create_network` | `_name text, _currency text` | `uuid` | `plpgsql` | نعم |
| `superadmin_create_package` | `_network_id uuid, _name text, _price numeric, _data_size text, _speed text, _validity t...` | `uuid` | `plpgsql` | نعم |
| `superadmin_delete_agent` | `_agent_id uuid` | `jsonb` | `plpgsql` | نعم |
| `superadmin_delete_network` | `_network_id uuid` | `jsonb` | `plpgsql` | نعم |
| `superadmin_delete_reset_requests` | `_ids uuid[]` | `integer` | `plpgsql` | نعم |
| `superadmin_networks` | `—` | `TABLE(id uuid, name text, currency text, is_active boolean, owner_i...` | `plpgsql` | نعم |
| `superadmin_packages` | `—` | `TABLE(id uuid, name text, price numeric, currency text, network_id ...` | `plpgsql` | نعم |
| `superadmin_reset_password` | `_target_user_id uuid, _new_password text` | `void` | `plpgsql` | نعم |
| `superadmin_reset_requests` | `—` | `TABLE(id uuid, phone text, note text, status text, created_at times...` | `sql` | نعم |
| `superadmin_resolve_reset_request` | `_id uuid, _status text` | `void` | `plpgsql` | نعم |
| `superadmin_set_agent_active` | `_agent_id uuid, _active boolean` | `void` | `plpgsql` | نعم |
| `superadmin_set_network_active` | `_network_id uuid, _active boolean` | `void` | `plpgsql` | نعم |
| `superadmin_stats` | `—` | `jsonb` | `plpgsql` | نعم |
| `superadmin_update_network` | `_network_id uuid, _name text, _currency text` | `void` | `plpgsql` | نعم |
| `superadmin_update_user_phone` | `_user_id uuid, _phone text` | `jsonb` | `plpgsql` | نعم |
| `sync_owner_profile_network` | `—` | `trigger` | `plpgsql` | نعم |
| `touch_updated_at` | `—` | `trigger` | `plpgsql` | لا |
| `user_create_order` | `_package_id uuid` | `uuid` | `plpgsql` | نعم |
| `user_fulfill_order` | `_order_id uuid, _user_id uuid, _bank_account text, _bank_ref text` | `TABLE(card_username text, card_password text, package_name text, ne...` | `plpgsql` | نعم |
| `user_request_card` | `_package_id uuid, _customer_name text, _note text, _receipt_path text` | `uuid` | `plpgsql` | نعم |
| `user_store` | `—` | `TABLE(package_id uuid, package_name text, network_id uuid, network_...` | `sql` | نعم |
| `username_from_phone` | `_phone text` | `text` | `sql` | نعم |

### 3.5 ملفات Migrations وترتيب تنفيذها
- يوجد **131 ملف Migration** داخل `supabase/migrations/` بأسماء تبدأ بطابع زمني `YYYYMMDDHHMMSS_<uuid>.sql`، وتُنفَّذ تصاعديًا بالترتيب الأبجدي/الزمني.
- **أول 10 ملفات:**
- `20260702154223_0e0b3b24-9702-417c-b7f7-abdf638567f1.sql`
- `20260704124240_1e483d2a-1b25-409a-a67d-9b3f012caf14.sql`
- `20260704124332_dd801a7a-965a-4e6f-96f3-ff45e77f899c.sql`
- `20260705125734_223c35db-9303-488d-9c36-76e0479f0877.sql`
- `20260708171706_9afb2f52-3c20-4c40-a83b-6e2c9d5a5d89.sql`
- `20260709144321_26c44820-62d0-4212-8e25-11cc976d86fb.sql`
- `20260715224125_6834add2-0adb-43d4-814b-13cd3f870c54.sql`
- `20260715224342_3681939c-dc86-4c70-aadd-f30dc9e760a9.sql`
- `20260715224722_a8277568-4770-4037-9209-1e6944378162.sql`
- `20260715231125_48768da9-6d98-4c28-92fb-b5b34ab25074.sql`
- **آخر 15 ملفًا (أحدث التعديلات والإصلاحات الأمنية والإشعارات):**
- `20260820192826_120877f9-cba9-477a-ba6f-f8b1687980ed.sql`
- `20260824112504_c6a0802d-2b0a-4869-9285-a8b3583722b5.sql`
- `20260826130057_19fda5ee-a62f-4530-8a44-2efd801c3938.sql`
- `20260906195215_25758482-aaf2-4ddc-8280-8d5d37cb1351.sql`
- `20260906200350_3341aac0-f0b5-499f-af0c-042724ebd72a.sql`
- `20260906201040_d718b6f0-4fb7-4e3e-934d-df99fc98ddeb.sql`
- `20260907135421_0e9d5850-3fc4-4e56-87cc-49fd63bd2e52.sql`
- `20260921150504_4fa183b6-c35a-4151-8753-39bf7dedbb91.sql`
- `20260921151954_582e5cde-c067-4573-9768-2c42707a03be.sql`
- `20260929175947_583f0cb8-52a9-4c02-a53c-05189a5f74de.sql`
- `20260929181413_0f231250-01f8-4c5f-a301-180adb28f3a4.sql`
- `20260929181429_820f2425-05c1-43ea-83ed-e8cdb15a93f0.sql`
- `20260929182655_823364f3-ca4d-463b-88aa-cc09fda2792d.sql`
- `20260929205820_61c86e06-20cf-4004-8f42-5a1f8755589c.sql`
- `20260929213920_623694f5-37c6-4971-9801-a78bc21e65c9.sql`

> **ملاحظة مهمة حول إعادة البناء:** بعض ملفات Migrations الوسطى تحتوي على تعديلات بيانات تخص الحسابات السابقة للمشروع. عند إنشاء قاعدة بيانات نظيفة جديدة، يُفضَّل تشغيل الـ Migrations بالترتيب عبر `supabase db push` ثم مراجعة/إزالة أي أسطر تخص مستخدمين ثابتين أو تغيير كلمات المرور فورًا (راجع القسم 4.7 والقسم 14).

### 3.6 خطوات إنشاء قاعدة البيانات من الصفر
1. إنشاء مشروع Supabase جديد.
2. تثبيت Supabase CLI وربط المشروع:
   ```bash
   npx supabase login
   npx supabase link --project-ref <NEW_PROJECT_REF>
   ```
3. دفع جميع الـ Migrations بالترتيب:
   ```bash
   npx supabase db push
   ```
4. التأكد من تفعيل Realtime على الجداول المطلوبة (`card_requests`, `join_requests`, `sales`, `cards`, `customers`, `customer_payments`, `announcements`, `user_notifications`) وتأكد من وجود حاوية التخزين `order-receipts` كـ Private Bucket.
5. إنشاء حساب `superadmin` أولي وإضافة صفه في `public.user_roles` (`role = 'superadmin'`) وتفعيل `profiles.is_active = true`.

### 3.7 آلية النسخ الاحتياطي والاستعادة
- **نسخ احتياطي لشبكة المدير (`src/lib/network-backup.functions.ts` → `backupMyNetwork`):** يتحقق من أن المتصل `admin` نشط ومالك للشبكة، ثم يصدّر ملف JSON يشمل الشبكة، الباقات، المناديب، الكروت، الطلبات، الدفعات، الزبائن، المبيعات، والتنبيهات.
- **استعادة شبكة المدير (`src/lib/network-restore.functions.ts` → `restoreMyNetwork`):**
  1. فحص أولي إلزامي (`assertNetworkRestoreAccess` في `src/lib/network-restore-access.ts`) قبل أي عملية حذف.
  2. مسح بيانات الشبكة عبر RPC `restore_wipe_my_network`.
  3. إعادة إنشاء حسابات المناديب عبر RPC `restore_create_agent` باستخدام علم المعاملة المحلي `app.restore_agent` (لا يثق أبدًا في signup metadata لتجاوز فحوصات التسجيل).
  4. إعادة إدراج الصفوف عبر RPC `restore_insert_rows`.
- **نسخ/استعادة المندوب (`src/lib/agent-backup.functions.ts`):** `backupMyAgentData` و`restoreMyAgentData` لبيانات زبائن ومدفوعات ومبيعات المندوب.
- **نسخ احتياطي لمدير التطبيق (`src/lib/superadmin-backup.functions.ts`):** `superadminBackupNetwork` لتصدير أي شبكة من لوحة الإدارة العامة.

---

## 4. نظام المصادقة والأمان

### 4.1 تسجيل الدخول وإنشاء الحسابات
- **البريد الداخلي الاصطناعي:** لا يستخدم المستخدم بريدًا إلكترونيًا حقيقيًا؛ بل يُحوَّل اسم المستخدم إلى بريد داخلي عبر `usernameToEmail(u)` بالشكل `<username>@wificards.local`.
- **دخول برقم الجوال أو اسم المستخدم (`src/lib/auth.functions.ts` → `signInWithPhoneOrUsername`):**
  1. يتحقق من القفل المؤقت عبر `login_guard_check` (جدول `login_attempts`).
  2. إذا كان المُدخل أرقامًا، يستدعي `username_from_phone` (مقيد على `service_role` فقط، ممنوع استدعاؤه من `anon` — مغطى باختبار وحدة). يفضّل الحساب النشط ثم الأقدم عند وجود تكرار.
  3. يسجّل الدخول عبر `supabase.auth.signInWithPassword` على عميل Publishable خادمي بدون حفظ جلسة.
  4. يتحقق من تطابق نوع الحساب (`admin` أو `agent` أو `superadmin`).
  5. يسجل النجاح أو الفشل في `login_guard_record` ويعيد `access_token` و`refresh_token` للعميل ليضبطهما عبر `supabase.auth.setSession`.
- **التسجيل الجديد:**
  - تسجيل مندوب (`/register-agent`): ينشئ المستخدم بحالة `is_active = false` ويرسل طلب انضمام `join_requests` للشبكة المختارة.
  - تسجيل مدير شبكة (`/register-network`): ينشئ المستخدم والشبكة بحالة `is_active = false` بانتظار موافقة `superadmin`.
  - المشغّل `on_auth_user_created` → `handle_new_user()` ينشئ الصف في `profiles` و`user_roles` تلقائيًا، وتمنع مشغلات `trg_prevent_profile_network_self_insert` و`trg_prevent_profile_privilege_escalation` و`prevent_non_admin_activation` أي رفع صلاحيات ذاتي.

### 4.2 إدارة الجلسات والمستخدمين
- يُدار السياق عبر `AuthProvider` في `src/lib/auth-context.tsx`.
- **على Android (Capacitor):** تُحفظ الجلسة في `@capacitor/preferences` (`src/lib/auth-persistence.ts`) لضمان بقاء تسجيل الدخول حتى بعد إغلاق التطبيق تمامًا.
- **دعم العمل دون اتصال:** تُخزن نسخة من `profile` و`role` في `localStorage` بمفتاح `app.account.v1.<uid>` حتى يفتح التطبيق دون إنترنت.
- **تسجيل الخروج الآمن:** قبل استدعاء `supabase.auth.signOut()`، يستدعي `clearPushTokenForSignOut()` لحذف `device_tokens` الخاص بالجهاز تحت جلسة RLS الخاصة بالمستخدم لمنع وصول إشعاراته لمستخدم آخر على نفس الهاتف.

### 4.3 استعادة كلمات المرور
- يقدم المستخدم طلب استعادة برقم الجوال عبر RPC `submit_password_reset_request` (يُحفظ في `password_reset_requests`).
- يراجع مدير التطبيق الطلبات في `/app/password-resets` (`src/components/reset-requests-panel.tsx`) ويعيد تعيين كلمة المرور أو يتواصل عبر واتساب.

### 4.4 الأدوار والصلاحيات
- تُحفظ الأدوار حصريًا في `public.user_roles` (لا يُسمح بأي `INSERT/UPDATE/DELETE` من العميل).
- تُستخدم دالتا `has_role(auth.uid(), 'admin')` و`is_superadmin(auth.uid())` و`admin_network(auth.uid())` و`is_active_user(auth.uid())` في جميع سياسات RLS ودوال RPC.

### 4.5 حماية المسارات وواجهات API
- **تخطيط `/app` (`src/routes/app.tsx`):**
  - يعيد توجيه غير المسجلين إلى `/auth`.
  - يحصر `superadmin` في `/app/superadmin` (و`/app/password-resets`).
  - يمنع الحسابات غير المفعلة (`!profile.is_active`) من دخول التطبيق ويعرض شاشة انتظار التفعيل.
- **Server Functions:** كل دالة خادمية محمية بـ `.middleware([requireSupabaseAuth])` الذي يتحقق من JWT عبر `supabase.auth.getUser()` ويحقن `context.supabase` المقيد بـ RLS.
- **استخدام `supabaseAdmin`:** يُستورد ديناميكيًا (`await import('@/integrations/supabase/client.server')`) داخل الدالة الخادمية فقط وبعد التحقق من هوية ودور المتصل عبر `context.supabase`.
- **ترويسات الأمان في `src/server.ts`:**
  - `Content-Security-Policy` (CSP) على مستندات HTML
  - `Strict-Transport-Security` (HSTS), `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `Cross-Origin-Opener-Policy: same-origin`
  - CORS مقيد بقائمة `TRUSTED_ORIGIN_PATTERNS` فقط
  - إزالة ترويسات `server` و`x-powered-by`
- **حماية SSRF في تكامل MikroTik (`src/lib/mikrotik.server.ts`):** الدالتان `isBlockedIpAddress` و`validateMikrotikEndpoint` تمنعان الاتصال بعناوين Loopback والـ Link-Local (`169.254.169.254`) والشبكات الخاصة والمنافذ الداخلية الحساسة (22, 23, 25, 53, 80, 443, 3306, 5432, 6379...).

### 4.6 آلية تخزين البيانات الحساسة
- مفاتيح `SUPABASE_SERVICE_ROLE_KEY` و`FIREBASE_SERVICE_ACCOUNT_JSON` / `FIREBASE_SERVICE_ACCOUNT` و`LOVABLE_API_KEY` تُقرأ من `process.env` داخل الكود الخادمي فقط ولا تُرسل للمتصفح أبدًا.
- كلمات مرور أجهزة MikroTik مخزنة في جدول `public.mikrotiks` ومحمية بـ RLS تقتصر على مدير الشبكة المالك فقط.
- ملفات `.env` و`.dev.vars` ومجلد `android/` مستبعدة في `.gitignore`.

### 4.7 المشكلات والثغرات الأمنية الحالية (نتيجة الفحص الفعلي)
أظهر أحدث فحص أمني آلي (`agent_security_v2`, `lov_pgscan`, `supply_chain`) ما يلي:
- **0 ثغرات** في `lov_pgscan` و`supply_chain` و`app_mcp`.
- **ملاحظتان (2) حرجتان مفتوحتان من نوع `SECRETS_EXPOSED`:**
  1. وجود كلمة مرور ثابتة قديمة في ملف Migration تاريخي (`supabase/migrations/20260726003342_bad4e9ef-7689-4278-ab0d-40393113d4f8.sql`) لحساب مدير التطبيق؛ يجب تغيير كلمة مرور هذا الحساب يدويًا من داخل التطبيق (أو حذف ذلك الـ Migration عند إعادة البناء من الصفر).
  2. وجود كلمة مرور ثابتة مشابهة في الـ Migrations التاريخية لحساب مالك شبكة؛ يجب تغيير كلمة مروره يدويًا كذلك.
- **ملاحظات أمنية إضافية جديرة بالانتباه:**
  - جدول `mikrotiks` يخزن كلمة مرور الراوتر كنص عادي (Plaintext) محمي بـ RLS؛ يُنصح مستقبلاً بتشفيرها على مستوى التطبيق.
  - وجود ملف `schema-with-data.sql` في جذر المستودع يجب مراجعته قبل أي نشر عام للمستودع للتأكد من خلوه من بيانات حساسة للمستخدمين.

---

## 5. جميع واجهات المشروع (Routes & UI)

### 5.1 المسارات والصفحات (26 ملفًا في `src/routes/`)

| المسار | الملف | الأسطر | الأدوار | الوظيفة الرئيسية والجداول/الـ RPCs |
|---|---|---|---|---|
| `/` | `index.tsx` | 57 | الجميع | إعادة توجيه ذكية إلى `/app` (إذا مسجل) أو `/auth` (مع مهلة أمان 6 ثوانٍ) |
| `/auth` | `auth.tsx` | 378 | غير مسجل | تسجيل الدخول (مندوب / مدير شبكة)، طلب استعادة كلمة المرور، روابط التسجيل والدعم |
| `/register-agent` | `register-agent.tsx` | 201 | غير مسجل | إنشاء حساب مندوب جديد واختيار الشبكة لإرسال طلب انضمام |
| `/register-network` | `register-network.tsx` | 187 | غير مسجل | إنشاء حساب مدير شبكة وشبكة جديدة بانتظار التفعيل |
| `/app` (Layout) | `app.tsx` | 109 | مسجل | غلاف الحماية، حصر `superadmin`، بوابة الحساب غير المفعل، وتشغيل `useRequestNotifications` |
| `/app/` | `app.index.tsx` | 645 | admin, agent | لوحة الإحصائيات الرئيسية، مقارنات الفترات، رسوم الباقات والمناديب، وتصفير الرصيد (`admin_stats`, `dashboard_breakdown`, `admin_reset_balance`) |
| `/app/cabin` | `app.cabin.tsx` | 1510 | agent | كبينة البيع للمندوب: عرض الباقات المسندة، بيع كرت (`sell_card`)، بيع فوري عبر مايكروتك (`sell_instant_card`)، اختيار/إضافة زبون، إرسال واتساب، طباعة القسائم |
| `/app/admin-cabin` | `app.admin-cabin.tsx` | 202 | admin | كبينة بيع مدير الشبكة بالنيابة عن أي مندوب (`admin_cabin_agents`, `admin_agent_cabin`, `admin_sell_for_agent`) |
| `/app/customers` | `app.customers.tsx` | 2807 | admin, agent | إدارة الزبائن الكاملة: كشف الحساب PDF، مشاركة الفاتورة كصورة، إضافة مبلغ، سداد مصنف (`SALE`/`ADDED`) عبر `record_customer_repayment`، سقف السحب، نقل زبون (4 خطوات + اقتراح AI)، دمج المكررين (`admin_merge_customers`)، اختيار جهة اتصال من الهاتف |
| `/app/packages` | `app.packages.tsx` | 818 | admin, agent | إدارة الباقات (إضافة/تعديل/حذف/ألوان/بروفايل Hotspot) للمدير، وطلب سحب كروت (`request_cards`) للمندوب |
| `/app/cards` | `app.cards.tsx` | 310 | admin | رفع كروت جماعي (`bulk_upload_cards`) عبر نص أو استخلاص تلقائي من ملفات PDF (`pdf-extract.ts`) |
| `/app/manage-cards` | `app.manage-cards.tsx` | 1059 | admin | إدارة مخزون الكروت (`admin_list_cards`): بحث، فلترة، حذف جماعي (`admin_delete_cards`)، إلغاء إسناد (`admin_unassign_cards`)، طباعة الكروت |
| `/app/requests` | `app.requests.tsx` | 572 | admin, agent | طلبات سحب الكروت: موافقة/رفض (`approve_card_request`, `reject_card_request`) وتسجيل دفعات (`record_request_payment`) وإرسال إشعارات Push |
| `/app/join-requests` | `app.join-requests.tsx` | 269 | admin | طلبات انضمام المناديب الجدد: قبول (`approve_join_request`) أو رفض (`reject_join_request`) مع إشعار Push |
| `/app/sales` | `app.sales.tsx` | 1036 | admin, agent | سجل المبيعات مع فلتر تاريخ وبحث، عرض بيانات الكرت المباع (`sold_card_credentials`)، حذف بيع مع خيار إرجاع الكرت، وإعادة إرسال عبر واتساب |
| `/app/agents` | `app.agents.tsx` | 1038 | admin | إدارة المناديب: تفعيل/تعطيل (`set_agent_active`)، تعديل بيانات وكلمة مرور المندوب (`adminUpdateAgent`)، حذف مندوب (`adminDeleteAgent`)، وتصفير المسدد (`admin_reset_paid`) |
| `/app/agent-accounts` | `app.agent-accounts.tsx` | 704 | admin | كشوفات وحسابات المناديب التفصيلية، ومطابقة الديون (`reconcile_agent_debts`) وتصدير التقارير |
| `/app/payments` | `app.payments.tsx` | 618 | admin | تسوية ديون المناديب (`settle_agent_debt`)، تعديل وحذف الدفعات، وإصدار سندات قبض PDF وإرسالها عبر واتساب |
| `/app/networks` | `app.networks.tsx` & `app.networks.index.tsx` | 393 | admin | عرض وإدارة الشبكات التابعة للمدير |
| `/app/networks/$id` | `app.networks.$id.tsx` | 862 | admin, agent | صفحة تفاصيل شبكة محددة وباقاتها وطلب/بيع الكروت منها |
| `/app/mikrotiks` | `app.mikrotiks.tsx` | 1203 | admin | إدارة أجهزة MikroTik: إضافة/تعديل/حذف راوتر، اختبار الاتصال، عرض المتصلين وطردهم، إدارة مستخدمي وبروفايلات Hotspot (خادمي أو محلي LAN) |
| `/app/logs` | `app.logs.tsx` | 174 | admin | عرض سجل التدقيق والعمليات (`logs`) |
| `/app/settings` | `app.settings.tsx` | 578 | admin, agent | الإعدادات: الملف الشخصي، تشخيص الإشعارات، إرسال تنبيه جماعي للمناديب (`AnnounceAgentsCard`)، النسخ الاحتياطي والاستعادة، اختيار تطبيق واتساب المفضل، ومنطقة الخطر (مسح البيانات المالية) |
| `/app/superadmin` | `app.superadmin.tsx` | 1644 | superadmin | لوحة مدير التطبيق العام: إحصائيات شاملة، تفعيل/إدارة الشبكات والمناديب، تغيير أرقام الجوال وكلمات المرور، تبديل أعلام الميزات (`app_flags`)، النسخ الاحتياطي العام |
| `/app/password-resets` | `app.password-resets.tsx` | 38 | superadmin | لوحة طلبات استعادة كلمات المرور (`ResetRequestsPanel`) |

### 5.2 المكونات المخصصة والخطافات (Components & Hooks)
- **المكونات (`src/components/`):**
  - `app-shell.tsx`: الهيكل الرئيسي للتطبيق (الشريط الجانبي للديسكتوب، القائمة السفلية للموبايل، الشريط العلوي مع زر الإشعارات والوضع الليلي، و`PageHeader`).
  - `notifications-button.tsx`: زر الجرس مع شارة العدد غير المقروء وقائمة الإشعارات وتحديد المقروء.
  - `announce-agents-card.tsx`: نموذج إرسال تنبيه جماعي للمناديب (يحفظ في `announcements` ويرسل Push عبر `notifyNetworkAgents`).
  - `card-template-dialog.tsx`: محرر قالب طباعة الكروت (أبعاد، خطوط، شعار، نصوص مخصصة).
  - `dashboard-charts.tsx`: رسوم بيانية للباقات والمناديب (`PackagesChart`, `AgentsChart`).
  - `reset-requests-panel.tsx`: لوحة إدارة طلبات استعادة كلمة المرور.
  - `offline-banner.tsx`: شريط تنبيه انقطاع الاتصال وعدد العمليات المعلقة في الطابور.
  - `refresh-button.tsx`, `reveal-text.tsx`, `page-footer.tsx`, `site-footer.tsx`, `auth/auth-parts.tsx`.
  - **مكونات غير مستخدمة حاليًا (0 استيراد):** `mobile-data-card.tsx`, `period-sales-card.tsx`, `scroll-container.tsx`.
- **الخطافات (`src/hooks/`):**
  - `use-realtime-sync.ts`: الاشتراك في تغييرات Supabase Realtime لتحديث كاش React Query تلقائيًا.
  - `use-realtime-keepalive.ts`: مراقبة اتصال Realtime وإعادة الاشتراك عند استعادة الشبكة أو عودة التطبيق للواجهة.
  - `use-request-notifications.ts`: استقبال الإشعارات الحية وتحديث العدّاد وتشغيل الإشعارات المحلية مع منع التكرار.
  - `use-app-flag.ts`: قراءة أعلام الميزات من `app_flags`.
  - `use-mobile.tsx`: اكتشاف عرض شاشة الجوال.

### 5.3 إدارة الحالة وجلب البيانات والتصميم (RTL & Theme)
- **إدارة الحالة:** TanStack Query (`staleTime: 60s`, `gcTime: 24h`, `networkMode: "offlineFirst"`) مع استمرارية في IndexedDB (`src/lib/local-db.ts`) لمدة 7 أيام، ومزامنة تلقائية عند عودة الإنترنت (`src/lib/auto-sync.ts`)، بالإضافة إلى React Context للمصادقة (`AuthProvider`).
- **التصميم والألوان والخطوط:**
  - اتجاه عالمي `dir="rtl"` و`lang="ar"` في `src/routes/__root.tsx`.
  - خط **Cairo** العربي محمّل محليًا عبر `@fontsource/cairo` (أوزان 400-800) مع حجم أساس مضغوط `12px` على `html`.
  - نظام ألوان OKLCH في `src/styles.css` مع دعم كامل للوضعين الفاتح والداكن (`.dark`)؛ اللون الأساسي Teal (`#009688` / `oklch(0.58 0.11 190)`).
  - دعم Safe Area لأجهزة Android/iOS عبر متغيرات `--app-safe-top` و`--app-safe-bottom` وفئة `.capacitor-native`.

---

## 6. التكاملات والخدمات الخارجية

| الخدمة | الاستخدام الفعلي في المشروع | الملفات المسؤولة | طريقة الإعداد من الصفر |
|---|---|---|---|
| **Supabase** | قاعدة البيانات PostgreSQL، المصادقة، RLS، Realtime، وتخزين `order-receipts` | `src/integrations/supabase/*` | إنشاء مشروع، دفع 131 Migration، ضبط `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY` |
| **Firebase (FCM HTTP v1)** | إرسال إشعارات Push لأجهزة Android (حتى عند إغلاق التطبيق) مع العدّاد | `src/lib/fcm.server.ts`, `src/lib/push.functions.ts`, `scripts/setup-android-firebase.mjs` | إنشاء مشروع Firebase، إضافة تطبيق Android بحزمة `com.mofeed.karti`، تحميل `google-services.json` إلى `resources/firebase/`، إنشاء Service Account JSON وحفظه في سر الخادم `FIREBASE_SERVICE_ACCOUNT_JSON` (أو `FIREBASE_SERVICE_ACCOUNT`) |
| **Cloudflare Workers** | استضافة وتنفيذ SSR وServer Functions والأصول الثابتة (إنتاج حالي عبر Nitro) | `DEPLOY_CLOUDFLARE.md`, `capacitor.config.ts` | إنشاء `wrangler.jsonc`، البناء بـ `NITRO_PRESET=cloudflare-module`، النشر عبر `wrangler deploy`، وإضافة الأسرار بـ `wrangler secret put` |
| **Render** | خيار استضافة Node.js بديل جاهز في المستودع | `render.yaml`, `vite.config.ts`, `DEPLOY_RENDER.md` | ربط مستودع GitHub في Render، استخدام Bun للبناء و`node .output/server/index.mjs` للتشغيل |
| **GitHub** | حفظ الكود المصدري والمزامنة التلقائية (وبناء APK عبر GitHub Actions عند إضافة workflow) | `.gitignore` (لا يوجد مجلد `.github/` حاليًا في المستودع) | ربط المستودع وإضافة Secrets إذا تم إعداد GitHub Actions |
| **Capacitor 8** | تغليف التطبيق كـ Android APK/AAB مع إضافات أصلية | `capacitor.config.ts`, `build-android.ps1`, `scripts/*` | تثبيت JDK 17/21 وAndroid SDK، تشغيل `build-android.ps1` أو أوامر `cap add/sync` |
| **AI Gateway** | اقتراح المندوب الأنسب لنقل الزبون ومراجعة الزبائن المكررين (نموذج `openai/gpt-6-astra`) | `src/lib/ai-transfer.functions.ts`, `src/lib/ai-duplicates.functions.ts` | يتطلب `LOVABLE_API_KEY` على الخادم؛ عند التشغيل المستقل خارج Lovable يمكن استبدال نقطة النهاية `https://ai.gateway.lovable.dev/v1/responses` بأي مزود OpenAI-compatible |
| **MikroTik RouterOS** | إدارة Hotspot والبيع الفوري للكروت | `src/lib/mikrotik.server.ts`, `src/lib/mikrotik.functions.ts`, `src/lib/mikrotik-local.ts`, `src/lib/hotspot-provision.ts` | تفعيل API (8728/8729) أو REST API على الراوتر وإدخال بياناته في `/app/mikrotiks` |
| **Google Fonts CDN (PDF)** | تحميل ملفي خط `Cairo` TTF لتوليد تقارير وفواتير PDF عبر `pdfmake` | `src/lib/pdfmake-report.ts`, `src/lib/customer-invoice-pdf.ts`, `src/lib/receipt-pdf.ts`, `src/lib/card-print.ts` | يعمل تلقائيًا عند توفر الإنترنت (لا يحتاج مفتاح API) |
| **WhatsApp Deep Links** | فتح محادثة واتساب لإرسال الكرت أو السند أو كشف الحساب | `src/lib/wa-open.ts` | يعمل عبر `https://wa.me/` أو تطبيق واتساب العادي/الأعمال المثبت على الهاتف |
| **Sentry (اختياري)** | مراقبة أخطاء الواجهة في الإنتاج | `src/lib/sentry.ts` | اختياري: ضبط `VITE_SENTRY_DSN` في `.env` |

---

## 7. نظام الإشعارات (FCM & App Icon Badge)

### 7.1 المعمارية الكاملة للإشعارات
يعتمد النظام على طبقتين متكاملتين دون تكرار:
1. **الطبقة الخادمية (Push via FCM HTTP v1):** تضمن وصول الإشعار عندما يكون التطبيق في الخلفية أو مغلقًا أو مقفل الشاشة.
2. **طبقة سجل الإشعارات الدائم (`public.user_notifications`) والعدّاد الحقيقي:** يُحفظ كل إشعار في قاعدة البيانات لكل مستلم مع `dedupe_key`، ويُحسب عدد غير المقروء الحقيقي ويُرسل مع رسالة FCM ويُزامن مع أيقونة التطبيق.

### 7.2 تسجيل وتحديث وحذف FCM Tokens
- عند تشغيل التطبيق على Android، يستدعي `src/routes/__root.tsx` الدالة `initPushNotifications(router)` من `src/lib/push-notifications.ts`.
- تطلب الإذن (`PushNotifications.requestPermissions()`) ثم `PushNotifications.register()`.
- عند استلام حدث `registration` بالـ Token، تُستدعى `persistPushToken(supabase, token, platform)` (`src/lib/push-token-registration.ts`) والتي:
  1. تتحقق من وجود جلسة مصادقة نشطة (`supabase.auth.getSession()`).
  2. تستدعي RPC `register_device_token(_token, _platform)` وتتحقق صراحةً من عدم وجود خطأ (`PUSH_TOKEN_SAVE_FAILED`).
  3. تعيد المحاولة تلقائيًا عند تسجيل الدخول (`onAuthStateChange`).
- عند تسجيل الخروج، تحذف `clearPushTokenForSignOut()` الرمز من `device_tokens` تحت جلسة المستخدم الحالية قبل إنهاء الجلسة.

### 7.3 إرسال الإشعارات من الخادم (`src/lib/fcm.server.ts` و`src/lib/push.functions.ts`)
- يوقّع الخادم JWT بحساب خدمة Firebase (`RS256` عبر Web Crypto API — متوافق مع Cloudflare Workers وNode.js) ويبدّله بـ OAuth2 Access Token من `https://oauth2.googleapis.com/token`.
- يفضّل `FIREBASE_SERVICE_ACCOUNT_JSON` على `FIREBASE_SERVICE_ACCOUNT` عند وجود كليهما (`getFcmProjectId()`).
- **بنية رسالة FCM (`buildFcmMessage`):**
  - `android.priority = "HIGH"` و`ttl = "86400s"`
  - `android.notification.channel_id = "karti_requests"`
  - `default_sound: true`, `default_vibrate_timings: true`, `default_light_settings: true`
  - `notification_priority: "PRIORITY_MAX"`, `visibility: "PUBLIC"` (للظهور على شاشة القفل)
  - `notification_count: badge` (العدد الحقيقي لغير المقروء)
  - `data`: يحمل `path`, `tag`, `title`, `body`, `badge`, `notification_id` لفتح الصفحة الصحيحة عند الضغط.
- **حذف الرموز المنتهية بأمان (`isStaleFcmError`):** يُحذف الرمز من `device_tokens` فقط عند وجود إثبات صريح من FCM أنه `UNREGISTERED`؛ ولا تُحذف الرموز عند أخطاء مؤقتة أو `403 SENDER_ID_MISMATCH` أو `429/500`.
- **دوال الإرسال المتاحة في `src/lib/push.functions.ts`:**
  - `checkMyPushConfiguration`: تشخيص ذاتي آمن باستخدام `validate_only: true` (لا يحذف رموزًا ولا يكشف أسرارًا).
  - `notifyNewCardRequest`, `notifyRequestDecision`, `notifyNewJoinRequest`, `notifyJoinDecision`, `notifyNewSale`, `notifyNetworkAgents`.
- **تقرير التسليم الموحد (`src/lib/push-delivery-status.ts` و`src/lib/push-delivery.ts`):** يميز بين قبول المزود (`accepted`) والفشل (`failed`) والتسليم الجزئي (`partial`) وعدم التوفر (`unavailable`)، ولا يعيد تنفيذ أي معاملة مالية عند فشل الإشعار.

### 7.4 الإشعارات أثناء فتح التطبيق، الإغلاق، القنوات، الأذونات، والعدّاد
- **أثناء فتح التطبيق (Foreground):** يعرض `push-notifications.ts` إشعارًا محليًا عبر `@capacitor/local-notifications` مع منع التكرار (`src/lib/notification-dedupe.ts`) عبر نافذة زمنية لوسم `tag`.
- **أثناء الخلفية أو الإغلاق (Background / Killed):** يتولى نظام Android + Firebase عرض الإشعار مباشرة عبر قناة `karti_requests` ذات الأهمية العالية `IMPORTANCE_HIGH`.
- **عند الضغط على الإشعار:** يحلل `parseNotificationPath` الرابط (ويرفض الروابط الخارجية لحماية التطبيق من Open Redirect) وينقل المستخدم للصفحة المستهدفة مع معاملات البحث، ويمرّر `mark_notifications_read`.
- **قناة الإشعارات والأذونات (Android):** يضبطها `scripts/setup-android-firebase.mjs` تلقائيًا في `AndroidManifest.xml` و`MainActivity.java`:
  - الأذونات: `POST_NOTIFICATIONS`, `VIBRATE`, `WAKE_LOCK`, `RECEIVE_BOOT_COMPLETED`, وأذونات عدّاد المشغّلات (Samsung/Huawei/Sony).
  - القناة: `karti_requests` بـ `IMPORTANCE_HIGH` و`setShowBadge(true)` و`VISIBILITY_PUBLIC`.
- **عدّاد أيقونة التطبيق (`src/lib/app-badge.ts`):**
  - على Android: `@capawesome/capacitor-badge` (`Badge.set({ count })` / `Badge.clear()`).
  - على الويب/PWA: `navigator.setAppBadge` / `navigator.clearAppBadge`.
  - تُزامن الدالة `syncAppBadgeFromDb()` العدد الحقيقي من `user_notifications` (`is_read = false`) عند فتح التطبيق، استئنافه، استلام إشعار، أو قراءة الإشعارات، وتُخفي الشارة عند الصفر.

---

## 8. تطبيق Android (Capacitor)

### 8.1 إعدادات Capacitor (`capacitor.config.ts`)
- **Application ID / Package Name:** `com.mofeed.karti`
- **App Name:** `كرتي`
- **webDir:** `.output/public`
- **وضع التشغيل:** Remote URL WebView يشير إلى `VITE_APP_URL` أو الرابط الافتراضي `https://tanstack-start-ts.zarymofeed.workers.dev` (مع `androidScheme: "https"`, `cleartext: true`, `allowMixedContent: true` لدعم الاتصال المحلي بأجهزة MikroTik داخل LAN).
- **الألوان:** `backgroundColor: "#009688"`، شاشة بداية Splash بلون `#009688`، StatusBar فاتح (`LIGHT`).
- **التصحيح:** `webContentsDebuggingEnabled: false` (مغلق في الإنتاج).

### 8.2 إعدادات AndroidManifest.xml وGradle (المولّدة عبر السكربتات)
مجلد `android/` غير محفوظ في Git (موجود في `.gitignore`)، بل يُنشأ من الصفر في كل بناء وتُحقن فيه التعديلات تلقائيًا بواسطة:
1. `scripts/ensure-capacitor-contacts.mjs`:
   - يضيف `READ_CONTACTS` و`WRITE_CONTACTS` إلى `AndroidManifest.xml`.
   - يسجّل `ContactsPlugin` داخل `MainActivity.java` (أو `.kt`).
2. `scripts/setup-android-firebase.mjs`:
   - ينسخ `resources/firebase/google-services.json` إلى `android/app/google-services.json` ويتحقق من تطابق `package_name` مع `applicationId` (`com.mofeed.karti`).
   - يضيف `com.google.gms:google-services:4.4.2` إلى `android/build.gradle` ويفعّل الإضافة في `android/app/build.gradle`.
   - يضيف `implementation 'com.google.firebase:firebase-messaging:24.1.0'` إلى `android/app/build.gradle`.
   - يضيف أذونات الإشعارات والعدّاد + `default_notification_channel_id = karti_requests` + `default_notification_icon` + `App Links` في `AndroidManifest.xml`.
   - ينشئ دالة `createKartiNotificationChannel()` في `MainActivity.java`.

### 8.3 الإصدارات المطلوبة لبيئة البناء
- **Node.js:** `20+` (محدد في `.node-version` بـ `20`)
- **JDK:** `17` أو `21` (متوافق مع Capacitor 8 وAndroid Gradle Plugin)
- **Android SDK:** Platform 34+ وAndroid SDK Build-Tools (عبر Android Studio أو `android-actions/setup-android@v3`)
- **الـ Plugins المثبتة (11 إضافة أصلية):** `@capacitor/app`, `@capacitor/app-launcher`, `@capacitor/browser`, `@capacitor/filesystem`, `@capacitor/local-notifications`, `@capacitor/preferences`, `@capacitor/push-notifications`, `@capacitor/share`, `@capacitor/splash-screen`, `@capacitor/status-bar`, `@capacitor-community/contacts`, `@capacitor-community/file-opener`, `@capawesome/capacitor-badge`.

### 8.4 خطوات بناء APK وAAB وتوقيع التطبيق (Keystore)
1. ضع ملف Firebase الصحيح في: `resources/firebase/google-services.json` (تأكد أن `project_id` يطابق `FIREBASE_SERVICE_ACCOUNT_JSON` على الخادم وأن `package_name` هو `com.mofeed.karti`).
2. شغّل سكربت التجهيز (أو الأوامر اليدوية):
   ```bash
   npm install
   npm run build
   rm -rf android
   npx cap add android
   npx cap sync android
   node scripts/ensure-capacitor-contacts.mjs
   node scripts/setup-android-firebase.mjs
   ```
3. **لبناء Debug APK (للاختبار):**
   ```bash
   cd android
   ./gradlew assembleDebug --no-daemon
   # الناتج: android/app/build/outputs/apk/debug/app-debug.apk
   ```
4. **لبناء Release APK / AAB موقّع (للإنتاج / Google Play):**
   - أنشئ Keystore مرة واحدة فقط واحتفظ به في مكان آمن خارج Git:
     ```bash
     keytool -genkey -v -keystore karti-release.keystore -alias karti -keyalg RSA -keysize 2048 -validity 10000
     ```
   - في `android/app/build.gradle` اضبط `signingConfigs.release` أو استخدم Android Studio (**Build → Generate Signed Bundle / APK**).
   - أو عبر Gradle: `./gradlew bundleRelease` (ينتج `android/app/build/outputs/bundle/release/app-release.aab`) أو `./gradlew assembleRelease`.

### 8.5 تحديث `versionCode` و`versionName` والتوافق مع الإصدارات السابقة
- لأن `build-android.ps1` يحذف مجلد `android/` ويعيد إنشاءه، يعود `versionCode` إلى `1` و`versionName` إلى `"1.0"` ما لم يتم تحديثهما قبل التوقيع.
- **للحفاظ على توافق التحديثات على هواتف المستخدمين (تحديث فوق النسخة السابقة دون حذف البيانات):**
  1. حافظ على نفس `applicationId` (`com.mofeed.karti`) تمامًا.
  2. وقّع كل إصدار جديد بنفس ملف **Keystore** والـ **Alias** الأصلي.
  3. ارفع `versionCode` برقم صحيح أكبر في كل إصدار (`1` → `2` → `3`...) وحدّث `versionName` (`"1.0.0"` → `"1.1.0"`) داخل `android/app/build.gradle` قبل تشغيل `assembleRelease` / `bundleRelease`.

---

## 9. متغيرات البيئة (Environment Variables)

### 9.1 جدول المتغيرات المستخدمة فعليًا في الكود

| المتغير | النطاق | مطلوب؟ | الوظيفة والمصدر |
|---|---|---|---|
| `VITE_SUPABASE_URL` | العميل + البناء | نعم | رابط مشروع Supabase (يُقرأ في `client.ts` و`auth.functions.ts`) |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | العميل + البناء | نعم | المفتاح العام (Anon / Publishable Key) لمشروع Supabase |
| `VITE_SUPABASE_PROJECT_ID` | العميل + البناء | اختياري | معرّف مشروع Supabase (مرجعي في `.env`) |
| `SUPABASE_URL` | الخادم | نعم | نفس رابط مشروع Supabase للاستخدام في `auth-middleware.ts` و`client.server.ts` و`auth.functions.ts` |
| `SUPABASE_PUBLISHABLE_KEY` | الخادم | نعم | نفس المفتاح العام للاستخدام الخادمي |
| `SUPABASE_SERVICE_ROLE_KEY` | الخادم (سري) | نعم للوظائف الإدارية | مفتاح Service Role (يُستخدم في `client.server.ts` لوظائف الدخول، الإشعارات، والاستعادة) — **ممنوع وضعه في العميل** |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | الخادم (سري) | نعم للإشعارات | محتوى JSON الكامل لحساب خدمة Firebase (الأولوية الأولى في `fcm.server.ts`) |
| `FIREBASE_SERVICE_ACCOUNT` | الخادم (سري) | بديل | بديل لـ `FIREBASE_SERVICE_ACCOUNT_JSON` (يُستخدم فقط إذا كان الأول غير مضبوط) |
| `VITE_APP_URL` | Capacitor + البناء | موصى به | رابط الإنتاج الذي يفتحه تطبيق Android WebView (`capacitor.config.ts`) |
| `VITE_SITE_URL` | العميل + SEO | موصى به | الرابط العلني للموقع في JSON-LD والروابط المشاركة |
| `LOVABLE_API_KEY` | الخادم (سري) | اختياري | مطلوب فقط لميزتي الذكاء الاصطناعي (`suggestTransferAgent`, `reviewDuplicateCustomers`) |
| `VITE_SENTRY_DSN` | العميل | اختياري | رابط Sentry لتتبع أخطاء الواجهة في الإنتاج |
| `NITRO_PRESET` | وقت البناء | حسب الاستضافة | `cloudflare-module` للنشر على Cloudflare Workers، أو `node-server` (الافتراضي) لـ Render/VPS |

### 9.2 نموذج `.env.example` الآمن
*(موجود فعليًا في جذر المشروع، وهذا القالب الكامل الموصى به متضمنًا المتغيرات الخادمية الاختيارية)*:

```env
# === متغيرات Supabase (مطلوبة) ===
SUPABASE_PROJECT_ID="your-project-id"
SUPABASE_URL="https://your-project-id.supabase.co"
SUPABASE_PUBLISHABLE_KEY="your-anon-or-publishable-key"

VITE_SUPABASE_PROJECT_ID="your-project-id"
VITE_SUPABASE_URL="https://your-project-id.supabase.co"
VITE_SUPABASE_PUBLISHABLE_KEY="your-anon-or-publishable-key"

# === روابط التطبيق والموقع ===
VITE_APP_URL="https://your-domain.com"
VITE_SITE_URL="https://your-domain.com"

# === متغيرات خادمية سرية (لا تُضف لها بادئة VITE_ ولا تُرفع إلى Git) ===
SUPABASE_SERVICE_ROLE_KEY="your-service-role-key"
FIREBASE_SERVICE_ACCOUNT_JSON='{"type":"service_account","project_id":"...","client_email":"...","private_key":"..."}'

# === متغيرات اختيارية ===
LOVABLE_API_KEY=""
VITE_SENTRY_DSN=""
```

---

## 10. تشغيل المشروع من الصفر

```bash
# 1. استنساخ المشروع من GitHub
git clone <YOUR_GITHUB_REPO_URL> karti
cd karti

# 2. التحقق من المتطلبات (Node.js 20+ و/أو Bun 1.1+)
node -v
bun -v   # أو: npm -v

# 3. إعداد متغيرات البيئة
cp .env.example .env
# عدّل .env بقيم مشروع Supabase الجديد وروابطك

# 4. تثبيت المكتبات
bun install
# أو: npm install

# 5. إعداد قاعدة البيانات (على مشروع Supabase جديد)
npx supabase login
npx supabase link --project-ref <NEW_PROJECT_REF>
npx supabase db push

# 6. تشغيل بيئة التطوير
bun run dev
# يعمل عادة على http://localhost:3000

# 7. تشغيل الاختبارات الآلية والتحقق
bun test src/lib/*.test.ts

# 8. بناء نسخة Production
# لخادم Node.js (Render / VPS):
bun run build
bun run start

# أو لـ Cloudflare Workers:
NITRO_PRESET=cloudflare-module bun run build

# 9. بناء تطبيق Android (يتطلب JDK 17/21 + Android SDK + resources/firebase/google-services.json)
rm -rf android
npx cap add android
npx cap sync android
node scripts/ensure-capacitor-contacts.mjs
node scripts/setup-android-firebase.mjs
cd android && ./gradlew assembleDebug --no-daemon
```

---

## 11. النشر والاستضافة (Cloudflare & Render)

### 11.1 النشر على Cloudflare Workers
*(موثق تفصيليًا أيضًا في `DEPLOY_CLOUDFLARE.md`)*:
1. أنشئ `wrangler.jsonc` في جذر المشروع:
   ```jsonc
   {
     "$schema": "node_modules/wrangler/config-schema.json",
     "name": "karti-app",
     "main": ".output/server/index.mjs",
     "compatibility_date": "2026-01-01",
     "compatibility_flags": ["nodejs_compat"],
     "assets": { "directory": ".output/public" },
     "vars": {
       "SUPABASE_URL": "https://YOUR_PROJECT_ID.supabase.co",
       "SUPABASE_PUBLISHABLE_KEY": "YOUR_PUBLISHABLE_KEY"
     }
   }
   ```
2. اضبط متغيرات `VITE_*` في `.env` بقيم الإنتاج (تُدمج وقت البناء).
3. ابنِ المشروع وانشره:
   ```bash
   NITRO_PRESET=cloudflare-module bun run build
   npx wrangler login
   npx wrangler deploy
   ```
4. أضف الأسرار الخادمية المشفرة:
   ```bash
   npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY
   npx wrangler secret put FIREBASE_SERVICE_ACCOUNT_JSON
   ```
5. **إعداد النطاق المخصص (Custom Domain):** من لوحة Cloudflare → Workers & Pages → المشروع → Settings → Domains & Routes → Add Custom Domain، ثم حدّث `VITE_APP_URL` و`VITE_SITE_URL` وأعد البناء والنشر.
6. **التراجع لإصدار سابق (Rollback):**
   ```bash
   npx wrangler deployments list
   npx wrangler rollback <VERSION_ID>
   ```

### 11.2 النشر على Render (البديل الجاهز في `render.yaml`)
- يستخدم `render.yaml` بيئة `node` (إصدار 20)، ويبني عبر `bun install --frozen-lockfile && bun run build`، ويشغل عبر `node .output/server/index.mjs`.
- ملاحظة: خطة Render المجانية تدخل في وضع السكون بعد 15 دقيقة خمول.

### 11.3 GitHub CI/CD
- **الحالة الفعلية:** لا يوجد حاليًا مجلد `.github/workflows/` داخل المستودع.
- يمكن إضافة ملف `.github/workflows/build-apk.yml` لبناء APK سحابيًا عبر GitHub Actions (باستخدام أسرار `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `GOOGLE_SERVICES_JSON`)، وكذلك workflow للنشر التلقائي على Cloudflare عبر `cloudflare/wrangler-action`.

---

## 12. الاختبارات وتشخيص الأخطاء

### 12.1 جميع الاختبارات الآلية الموجودة (22 اختبارًا ناجحًا في 7 ملفات)
تم تشغيلها فعليًا بالأمر `bun test src/lib/*.test.ts` ونجحت جميعها (**22 pass, 0 fail**):

| ملف الاختبار | عدد الاختبارات | ما يختبره |
|---|---|---|
| `src/lib/customer-payment-totals.test.ts` | 2 | فصل سداد المبالغ المضافة عن سداد المبيعات، وبقاء التسديدات القديمة غير مصنفة ضمن الرصيد الموحد |
| `src/lib/fcm.server.test.ts` | 5 | حذف الرموز `UNREGISTERED` فقط، بناء رسالة FCM عالية الأولوية والعدّاد وشاشة القفل، وأولوية `FIREBASE_SERVICE_ACCOUNT_JSON` |
| `src/lib/network-restore-access.test.ts` | 3 | منع استعادة الشبكة بدون دور `admin` وملكية فعلية للشبكة |
| `src/lib/notification-dedupe.test.ts` | 3 | منع تكرار الوسم، ثبات معرّف الإشعار، وتحليل مسار الإشعار ورفض الروابط الخارجية |
| `src/lib/phone-login-resolution.test.ts` | 2 | منع استدعاء `username_from_phone` من `anon`، وحماية SSRF لمنافذ وعناوين MikroTik |
| `src/lib/push-delivery-status.test.ts` | 4 | تصنيف حالات تسليم Push (`accepted`, `failed`, `partial`, `unavailable`) |
| `src/lib/push-token-registration.test.ts` | 3 | رفض حفظ الرمز بدون جلسة، وتمرير أخطاء RPC بدل إخفائها |

### 12.2 طريقة اختبار الوظائف الرئيسية يدويًا
1. **المصادقة:** الدخول برقم الجوال لحساب مندوب وحساب مدير، التحقق من القفل بعد محاولات خاطئة، وتسجيل الخروج مع التأكد من حذف `device_tokens`.
2. **دورة الكروت والبيع:** رفع كروت → طلب سحب من المندوب → موافقة المدير → بيع كرت من كبينة المندوب → التحقق من عدم إمكانية بيعه مجددًا.
3. **ديون الزبائن:** إضافة مبلغ لزبون + بيع كرت → سداد من المضاف (`ADDED`) وسداد من البيع (`SALE`) → التحقق من انفصال الإجماليين ودقة الرصيد وكشف حساب PDF.
4. **الإشعارات (جهاز Android حقيقي):** فتح الإعدادات → فحص تشخيص Push → إغلاق التطبيق تمامًا → إرسال طلب كرت أو تنبيه → التحقق من الصوت والاهتزاز وشاشة القفل وعدّاد الأيقونة وفتح الصفحة الصحيحة عند الضغط.

### 12.3 الأخطاء المعروفة وطريقة قراءة السجلات (Logs)
- **قراءة السجلات:**
  - محليًا: مخرجات الطرفية وBrowser DevTools Console/Network.
  - Cloudflare Workers: `npx wrangler tail` أو لوحة Cloudflare Workers Logs.
  - Android: `adb logcat | grep -iE "capacitor|firebase|fcm|karti"`.
  - Sentry: عند ضبط `VITE_SENTRY_DSN`.
- **أشهر الأعطال وحلولها:**
  - `403 SENDER_ID_MISMATCH` في FCM: عدم تطابق `project_id` بين `FIREBASE_SERVICE_ACCOUNT_JSON` على الخادم و`google-services.json` داخل APK. الحل: توحيدهما لنفس مشروع Firebase وإعادة بناء APK.
  - `Firebase not initialized` على Android: ملف `resources/firebase/google-services.json` مفقود أو لم يُشغَّل `scripts/setup-android-firebase.mjs`.
  - فشل تحميل Chunk بعد نشر تحديث: يعالجه `src/routes/__root.tsx` تلقائيًا بإعادة تحميل الصفحة (مع حماية من حلقات التكرار).
  - خطأ `Expected 3 parts in JWT; got 1`: يحدث إذا استُخدم مفتاح `sb_publishable_` كـ Bearer Token؛ الكود الحالي يعالج ذلك تلقائيًا بإرسال `apikey` وحذف `Authorization` الزائد.

---

## 13. حالة المشروع الحالية والديون التقنية

### 13.1 المميزات المكتملة
- نظام تعدد الشبكات والعزل الكامل بـ RLS (20 جدولًا، 57 سياسة، 120 دالة).
- دورة العمل الكاملة: شبكات، باقات، رفع واستخلاص PDF للكروت، طلبات انضمام، طلبات كروت، كبينة المندوب، كبينة المدير، مبيعات، زبائن بسقف سحب وسداد مصنف، سداد المناديب بسندات PDF، وتقارير Excel/PDF.
- تكامل MikroTik (خادمي + محلي) مع حماية SSRF وعلم تفعيل/إخفاء.
- النسخ الاحتياطي والاستعادة الآمنة للشبكة والمندوب ومدير التطبيق.
- البنية البرمجية الكاملة لإشعارات FCM HTTP v1 وسجل `user_notifications` وعدّاد الأيقونة وإعدادات Android.

### 13.2 المميزات غير المكتملة أو التي تحتاج تحققًا ميدانيًا
- **اختبار وصول Push والعدّاد على جهاز Android حقيقي والتطبيق مغلق:** تم التحقق من الكود والاختبارات الآلية، لكن لم يُبنَ APK محليًا في بيئة التطوير السحابية (لعدم توفر Java/Gradle) ولم يُختبر ميدانيًا على هاتف فعلي بعد آخر تعديلات.
- **واجهة دور `user` (`user_orders`):** الجدول والدوال والحاوية `order-receipts` موجودة في قاعدة البيانات، لكن لا توجد صفحات متجر عملاء نهائيين نشطة لها في شريط التنقل.
- **ميزة مراجعة الزبائن المكررين بالذكاء الاصطناعي:** الدالة الخادمية `reviewDuplicateCustomers` موجودة وتعمل، لكن واجهتها مخفية حاليًا بناءً على طلب المستخدم.
- **تغيير كلمتي المرور للحسابين المذكورين في الفحص الأمني:** لا يزال مطلوبًا يدويًا من داخل التطبيق.

### 13.3 الأكواد غير المستخدمة والديون التقنية (Technical Debt)
1. **ملفات مكونات غير مستوردة (0 استخدام):** `src/components/mobile-data-card.tsx`, `src/components/period-sales-card.tsx`, `src/components/scroll-container.tsx`.
2. **ملفات ضخمة جدًا تحتاج تقسيمًا (Refactoring):**
   - `src/routes/app.customers.tsx` (2,807 سطرًا)
   - `src/routes/app.superadmin.tsx` (1,644 سطرًا)
   - `src/routes/app.cabin.tsx` (1,510 سطرًا)
   - `src/routes/app.mikrotiks.tsx` (1,203 سطرًا)
   - `src/routes/app.manage-cards.tsx` (1,059 سطرًا)
   - `src/routes/app.agents.tsx` (1,038 سطرًا)
   - `src/routes/app.sales.tsx` (1,036 سطرًا)
3. **ملفات مساعدة متبقية في جذر المستودع:** `schema-with-data.sql` (205KB), `query_policies.sql`, `repair_auth_users.sql`, `MASTER_PROJECT_PROMPT.md`, `roadmap.md`, `drizzle/schema.ts` (فارغ غير مستخدم فعليًا).
4. **تعدد ملفات قفل الحزم:** وجود كل من `bun.lock` و`package-lock.json` معًا.
5. **تخزين كلمة مرور MikroTik:** محفوظة في `mikrotiks.password` دون تشفير على مستوى التطبيق.

### 13.4 تحسينات الأداء والتوصيات المستقبلية (مرتبة حسب الأولوية)
1. **[أولوية قصوى - أمان]** تغيير كلمتي المرور للحسابين المكشوفين في الـ Migrations التاريخية، وإزالة `schema-with-data.sql` من المستودع العام إن كان يحتوي بيانات حقيقية.
2. **[أولوية قصوى - إشعارات]** بناء APK جديد بملف `google-services.json` المطابق لمشروع `FIREBASE_SERVICE_ACCOUNT_JSON` واختبار الإشعارات والعدّاد على جهاز Android حقيقي.
3. **[أولوية عالية - CI/CD]** إضافة `.github/workflows/build-apk.yml` وworkflow للنشر التلقائي وتشغيل `bun test` عند كل Push.
4. **[أولوية متوسطة - صيانة]** تفكيك `app.customers.tsx` و`app.superadmin.tsx` و`app.cabin.tsx` إلى مكونات فرعية أصغر (<250 سطرًا لكل ملف).
5. **[أولوية متوسطة - أمان]** تشفير `mikrotiks.password` في الخادم قبل الحفظ، وتوسيع الاختبارات لتشمل اختبارات تكامل E2E (Playwright) للمسارات المالية.
6. **[أولوية منخفضة - تنظيف]** حذف المكونات الثلاثة غير المستخدمة وتوحيد مدير الحزم (Bun فقط أو npm فقط).

---

## 14. دليل إعادة بناء المشروع بالكامل من الصفر

هذا الدليل ينشئ نسخة مستقلة تمامًا على حساب GitHub جديد، مشروع Supabase جديد، مشروع Firebase جديد، وحساب Cloudflare جديد دون أي اعتماد على Lovable:

1. **إعداد مستودع GitHub جديد:**
   - انسخ ملفات المشروع (باستثناء `.env`, `node_modules/`, `.output/`, `android/`, وملفات `.sql` التجريبية في الجذر).
   - راجع `supabase/migrations/` واحذف أو عدّل أي سطر `UPDATE auth.users SET encrypted_password = ...` قديم يخص حسابات سابقة.
2. **إنشاء مشروع Supabase جديد:**
   - أنشئ المشروع واحفظ: `Project URL`, `Anon/Publishable Key`, `Service Role Key`.
   - شغّل `npx supabase link --project-ref <NEW_REF>` ثم `npx supabase db push`.
   - أنشئ حساب `superadmin` من لوحة Auth أو عبر SQL، ثم أضف صفه في `public.user_roles` (`role = 'superadmin'`) واجعل `profiles.is_active = true`.
3. **إنشاء مشروع Firebase جديد:**
   - أنشئ مشروعًا في Firebase Console، أضف تطبيق Android بمعرّف الحزمة `com.mofeed.karti` (أو معرّفك الجديد بعد تحديثه في `capacitor.config.ts`).
   - حمّل `google-services.json` وضعه في `resources/firebase/google-services.json`.
   - من **Project Settings → Service Accounts** أنشئ مفتاحًا خاصًا (JSON) واحفظه لاستخدامه في `FIREBASE_SERVICE_ACCOUNT_JSON`.
4. **تعديل الروابط الثابتة:**
   - حدّث `PRODUCTION_APP_URL` و`allowNavigation` في `capacitor.config.ts` إلى نطاقك الجديد.
   - حدّث `TRUSTED_ORIGIN_PATTERNS` في `src/server.ts` لتشمل نطاق الإنتاج الجديد.
   - *(اختياري)* إذا أردت ميزات الذكاء الاصطناعي خارج Lovable، عدّل نقطة النهاية في `src/lib/ai-transfer.functions.ts` و`src/lib/ai-duplicates.functions.ts` إلى مزود OpenAI مباشرة مع `OPENAI_API_KEY`.
5. **النشر على Cloudflare Workers:**
   - أنشئ `wrangler.jsonc`، اضبط `.env`، نفّذ `NITRO_PRESET=cloudflare-module bun run build`، ثم `npx wrangler deploy`، ثم `wrangler secret put` لكل من `SUPABASE_SERVICE_ROLE_KEY` و`FIREBASE_SERVICE_ACCOUNT_JSON`.
6. **بناء تطبيق Android وتوقيعه:**
   - نفّذ خطوات القسم 8.4 باستخدام Keystore جديد للنسخة المستقلة، واختبر الدخول والبيع والإشعارات.

---

## 15. دليل المطور والذكاء الاصطناعي

### 15.1 القواعد المعمارية الإلزامية (من `AGENTS.md` والفحص الفعلي)
- **التحقق قبل الاستعادة:** يجب التحقق من دور `admin` وملكية الشبكة عبر `assertNetworkRestoreAccess` قبل استدعاء أي RPC هدامة.
- **تجاوز فحص التسجيل أثناء الاستعادة فقط:** يُسمح بتجاوز فحوصات التسجيل العام للمناديب المعاد إنشاؤهم حصريًا عبر العلم المحلي للمعاملة `app.restore_agent` داخل `restore_create_agent`؛ يُمنع الوثوق بـ signup metadata.
- **تسجيل وحذف رموز الإشعارات:** يجب التحقق من الجلسة وأخطاء RPC عند حفظ الرمز، وحذف الرمز تحت جلسة RLS قبل تسجيل الخروج، وعدم حذف الرموز إلا عند `UNREGISTERED` الصريح.
- **عدم تكرار المعاملات عند فشل الإشعار:** فشل إرسال Push لا يوقف أو يعيد حفظ معاملة مالية أو بيع تم حفظه بالفعل.
- **تصنيف سداد الزبائن:** استخدام `record_customer_repayment` مع `payment_kind` الصريح (`SALE` / `ADDED`) وإبقاء السجلات القديمة (`NULL`) ضمن الرصيد الموحد دون تخمين.
- **المسارات والتوجيه:** لا تستخدم `react-router-dom` أبدًا؛ التوجيه حصريًا عبر `@tanstack/react-router` ولا تعدّل `src/routeTree.gen.ts` يدويًا.
- **العمل على Workers (`workerd`):** تجنب مكتبات Node-only غير المتوافقة مع `nodejs_compat` في الدوال الخادمية الموجهة لـ Cloudflare.

### 15.2 الملفات الحساسة (لا تُعدّل إلا بمراجعة دقيقة)
- `src/integrations/supabase/*` (ملفات مولّدة تلقائيًا — لا تُعدّل يدويًا).
- `src/routeTree.gen.ts` (مولّد تلقائيًا من Vite/TanStack Router).
- `src/server.ts` و`src/start.ts` (ترويسات الأمان وإرفاق التوكن).
- `src/lib/fcm.server.ts` و`src/lib/mikrotik.server.ts` (توقيع Firebase وحماية SSRF).
- `scripts/setup-android-firebase.mjs` و`scripts/ensure-capacitor-contacts.mjs` (تعديلهما الخاطئ يكسر بناء APK أو الإشعارات).

### 15.3 كيفية إضافة ميزة جديدة أو تعديل قاعدة البيانات بأمان
1. **تعديل قاعدة البيانات:**
   - أضف ملف Migration جديدًا في `supabase/migrations/` بتاريخ أحدث (لا تعدّل الـ Migrations المنفذة مسبقًا في الإنتاج).
   - فعّل `ENABLE ROW LEVEL SECURITY` وأضف سياسات RLS صريحة و`GRANT` لكل جدول جديد.
   - لا تضع مفاتيح أجنبية تشير إلى `auth.users` إلا عند الضرورة القصوى (فضّل `public.profiles`).
   - اختبر أي تعديل على `handle_new_user` لأن فشله يعطّل تسجيل المستخدمين الجدد.
2. **إضافة ميزة في الكود:**
   - أنشئ المسار في `src/routes/app.<feature>.tsx` وأضفه إلى مصفوفة `NAV` في `src/components/app-shell.tsx` بالصلاحية المناسبة (`adminOnly` / `agentOnly` / `superOnly`).
   - للعمليات الحساسة أو الخارجية، أنشئ `createServerFn` في `src/lib/<feature>.functions.ts` محمية بـ `.middleware([requireSupabaseAuth])` وتحقق من المدخلات بـ `zod`.
   - أضف اختبار وحدة في `src/lib/<feature>.test.ts` وشغّل `bun test src/lib/*.test.ts`.
3. **تحديث التطبيق دون التأثير على المستخدمين الحاليين:**
   - تحديثات الواجهة والخادم تنعكس فورًا على جميع مستخدمي تطبيق Android دون الحاجة لتحديث APK (لأن Capacitor يحمّل رابط الإنتاج).
   - عند تعديل إعدادات Android أو الإضافات أو Firebase، ارفع `versionCode` ووقّع بنفس `Keystore` الأصلي.

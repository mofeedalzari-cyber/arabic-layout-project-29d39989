# 📱 بناء تطبيق APK لمتجر كروت الواي فاي

هذا الدليل يشرح كيفية تحويل الموقع إلى تطبيق Android حقيقي (`.apk`) باستخدام **Capacitor** و **Android Studio** على جهازك.

---

## ✅ ما تم تجهيزه في المشروع

- `capacitor.config.ts` — إعدادات التطبيق (اسم، هوية، رابط الموقع، ألوان)
- `www/index.html` — صفحة انتقال احتياطية
- `public/app-icon.png` — أيقونة التطبيق (1024×1024)
- الحزم المثبتة: `@capacitor/core`, `@capacitor/cli`, `@capacitor/android`, `@capacitor/splash-screen`, `@capacitor/status-bar`, `@capacitor-community/contacts`

---

## 🔧 المتطلبات على جهازك (لمرة واحدة فقط)

1. **Node.js 22+** — https://nodejs.org
2. **JDK 21** — https://adoptium.net
3. **Android Studio** (أحدث إصدار) — https://developer.android.com/studio
   - داخل Android Studio: **SDK Manager** → ثبّت **Android SDK Platform 36** و **Android SDK Build-Tools 36.0.0**، واضبط `ANDROID_HOME` و`JAVA_HOME`.
4. **Git** — لتحميل المشروع من Lovable

---

## 🚀 خطوات البناء

### المسار التلقائي المعتمد

1. اضبط `VITE_APP_URL` على رابط HTTPS منشور يمكن فتحه من الهاتف؛ التطبيق يعتمد على هذا الموقع والخادم.
2. ضع ملف Firebase المعتمد في `resources/firebase/google-services.json`، أو مرّر محتواه عبر متغير البناء `GOOGLE_SERVICES_JSON`. لا تستخدم ملف حساب خدمة Firebase داخل APK.
3. نفّذ:

```bash
npm ci
npm run build:apk
```

ينفّذ الأمر بناء الويب وتجهيز Capacitor وFirebase ثم Gradle؛ الناتج `release-output/Karti-debug.apk`. يمكن استخدام `build-android.cmd` أو `build-android.ps1` على Windows للنتيجة نفسها.

`npm run prepare:android` يجهز Android فقط، ولا يشغّل بناء إنتاج ولا ينتج APK. لا تحذف مجلد Android الموجود؛ السكربت ينشئه فقط عندما يكون مفقودًا ويحافظ على التخصيصات والأيقونات الموجودة.

### GitHub Actions

في **Settings → Secrets and variables → Actions** تأكد من وجود الأسرار الثلاثة: `VITE_SUPABASE_URL` و`VITE_SUPABASE_PUBLISHABLE_KEY` و`GOOGLE_SERVICES_JSON` (محتوى ملف Android المعتمد). لا تضع حساب خدمة Firebase الخاص في هذه الأسرار الثلاثة.

يمكن إضافة المتغير غير السري `FIREBASE_PROJECT_ID` باسم مشروع Firebase المعتمد ليوقف البناء عند اختلاف الملف عنه. هذا فحص إعداد، وليس اختبارًا لوصول Push من الخادم.

افتح **Actions → Build Karti APK → Run workflow** وأدخل الرابط المنشور ورقم إصدار أعلى من النسخة المثبتة. تحصل على الملف من **Artifacts → Karti-App-Debug** بعد النجاح. المسار يثبت Node 22 وJava 21 وSDK 36، ويوقف البناء عند غياب الأسرار أو عدم توفر صفحة الدخول.

**تحديث النسخة المثبتة:** APK التجريبي يستخدم توقيع debug؛ لا تفترض أنه يصلح كتحديث للنسخة المنشورة. للتحديث دون فقد البيانات، استخدم مفتاح التوقيع السابق في Android Studio، ورقم إصدار أعلى. بعد ضبط التوقيع يمكنك تشغيل `npm run build:apk:release`. يتوقف الأمر إذا كان الناتج unsigned بدل APK موقّع. لا تنشئ مفتاحًا جديدًا لنسخة مطلوب تحديثها بالمفتاح السابق، ولا ترفع ملفات keystore أو كلمات مرورها إلى Git.

لتحديد رقم إصدار محليًا مرّر `ANDROID_VERSION_CODE` و`ANDROID_VERSION_NAME` في بيئة البناء؛ عند عدم تمريرهما يحتفظ السكربت بالرقم الحالي. يجب أن يكون الرقم الجديد أعلى من الرقم الموجود في المشروع، وعليك أيضًا التأكد أنه أعلى من النسخة المثبتة.

### 1) حمّل المشروع إلى جهازك
اذهب في Lovable إلى **GitHub → Connect to GitHub** ثم استنسخ المستودع:
```bash
git clone <رابط-مستودعك>
cd <اسم-المشروع>
```

### 2) ثبّت الحزم
```bash
bun install
# أو: npm ci
```

### 3) أضف منصة Android (لمرة واحدة)
يُنفّذ المسار التلقائي هذه الخطوة بعد تجهيز ملفات الويب؛ لا تنفذها قبل توفر `.output/public` عند استخدام المسار اليدوي.
```bash
npx cap add android
```
سيتم إنشاء مجلد `android/` يحتوي على مشروع Android Studio كامل.

### 4) زامن الإعدادات
```bash
npx cap sync android
npm run prepare:android
```

### 5) افتح المشروع في Android Studio
```bash
npx cap open android
```
انتظر حتى ينتهي **Gradle Sync** (قد يستغرق أول مرة 5-10 دقائق).

---

## 🎨 استبدال أيقونة التطبيق

1. من قائمة Android Studio: **File → New → Image Asset**
2. **Icon Type**: `Launcher Icons (Adaptive & Legacy)`
3. **Path**: اختر `public/app-icon.png` من مجلد المشروع
4. اضغط **Next → Finish**

### شاشة البداية (Splash)
1. ضع نفس صورة الأيقونة في: `android/app/src/main/res/drawable/splash.png`
2. تم ضبط اللون والأنميشن مسبقاً في `capacitor.config.ts`

---

## 📦 توليد ملف APK

### للاختبار الشخصي (Debug APK)
من قائمة Android Studio:
- **Build → Build Bundle(s)/APK(s) → Build APK(s)**
- انتظر انتهاء البناء، ثم اضغط **locate** لتجد الملف في:
  ```
  android/app/build/outputs/apk/debug/app-debug.apk
  ```
- انقل الملف إلى هاتفك وثبّته (فعّل "مصادر غير معروفة" في الإعدادات).

### للنشر على Google Play (Release AAB موقّع)
1. **Build → Generate Signed Bundle / APK → Android App Bundle**
2. أنشئ **Keystore** جديد:
   - اختر مساراً آمناً (احتفظ به للأبد — تحتاجه لكل تحديث!)
   - أدخل كلمة سر قوية
   - املأ بياناتك (الاسم، الشركة، الدولة)
3. اختر **release** → **V1 + V2 signature**
4. الملف الناتج:
   ```
   android/app/build/outputs/bundle/release/app-release.aab
   ```
5. ارفعه إلى https://play.google.com/console

---

## 🔄 عند تحديث الموقع

التطبيق يفتح الموقع المحدد في `VITE_APP_URL`؛ تظهر تحديثات الموقع بعد نشرها فعليًا إلى هذا العنوان، ولا يكفي حفظ التعديل داخل Lovable.

تحتاج إعادة بناء APK فقط عند:
- تغيير اسم التطبيق أو الأيقونة
- تغيير رابط الاستضافة (عدّل `capacitor.config.ts` ثم `npx cap sync`)
- تغيير رقم الإصدار في `android/app/build.gradle`

---

## ⚠️ ملاحظات مهمة

1. **Render Free Plan** — الموقع ينام بعد 15 دقيقة خمول. أول فتح للتطبيق قد يستغرق 30-40 ثانية. الحل: ترقية إلى Starter ($7/شهر).
2. **الاتصال بالإنترنت مطلوب** — التطبيق يفتح موقعاً بعيداً، لن يعمل بدون إنترنت.
3. **الأذونات** — تم تجهيز أذونات جهات الاتصال تلقائياً عند تشغيل سكربت البناء أو `npm run prepare:android`.
4. **إذا فشل Gradle Sync**: تأكد من JDK 21:
   ```bash
   java -version
   ```

---

## 📞 مشاكل شائعة

| المشكلة | الحل |
|---|---|
| `SDK location not found` | Android Studio → File → Project Structure → SDK Location |
| `Failed to install the following Android SDK` | افتح SDK Manager وثبّت المطلوب |
| شاشة بيضاء عند فتح التطبيق | تأكد أن رابط `VITE_APP_URL` المنشور يعمل من الهاتف |
| `INSTALL_FAILED_UPDATE_INCOMPATIBLE` | استخدم مفتاح التوقيع السابق؛ لا تحذف النسخة القديمة إذا أردت الحفاظ على بياناتها |
| `Contacts plugin is not implemented on android` | شغّل `npm install` ثم `npx cap sync android` ثم `npm run prepare:android`، وبعدها أعد بناء APK وثبّته من جديد |

---

**تم بحمد الله** 🎉 — لأي مشكلة تواصل: مفيد الزري / 778492884

---

## 🎨 توليد أيقونة التطبيق و Splash بجميع المقاسات تلقائياً

تم تجهيز مصادر التصميم داخل مجلد `resources/`:
- `resources/icon.png` — 1024×1024 (الأيقونة الرئيسية)
- `resources/splash.png` — 1920×1920 (شاشة البداية)

بعد إضافة منصة Android (`npx cap add android`)، شغّل الأمر التالي **مرة واحدة** لتوليد جميع مقاسات الأيقونات و Splash لكل الكثافات (mdpi / hdpi / xhdpi / xxhdpi / xxxhdpi):

```bash
npx @capacitor/assets generate --android
```

سيتم إنشاء الملفات في:
- `android/app/src/main/res/mipmap-*/ic_launcher*.png`
- `android/app/src/main/res/drawable-*/splash.png`

لتغيير التصميم لاحقاً: استبدل `resources/icon.png` أو `resources/splash.png` ثم شغّل الأمر مرة أخرى.

---

## 🚀 شاشة البداية (Splash Screen)

تم تفعيلها في `capacitor.config.ts` مع:
- مدة عرض: 2 ثانية
- لون خلفية: `#009688` (Teal)
- Spinner أبيض في المنتصف
- إخفاء يدوي بعد جاهزية التطبيق (من `src/lib/capacitor-native.ts`)

لا حاجة لأي إعداد إضافي.

---

## 🔔 إشعارات Push (Firebase / FCM)

### لماذا تحتاج خطوة إضافية؟
سكربتات البناء تحتفظ الآن بمجلد `android/` وتطبق تجهيز Firebase بطريقة قابلة للتكرار. المصدر الدائم هو `resources/firebase/google-services.json` أو سر البناء `GOOGLE_SERVICES_JSON`، وليس ملفًا يدويًا داخل مجلد Android فقط.

### الخطوة المطلوبة (مرة واحدة)
1. افتح [Firebase Console](https://console.firebase.google.com) واستخدم مشروعك المعتمد الحالي؛ لا تنشئ مشروعًا بديلًا.
2. **Project settings → Your apps → تطبيق Android الحالي**.
3. اكتب اسم الحزمة تمامًا كما في `android/app/build.gradle`: `com.mofeed.karti`.
4. نزّل ملف `google-services.json`.
5. ضعه في: `resources/firebase/google-services.json`

عند التشغيل التالي لسكربت البناء سيقوم `scripts/setup-android-firebase.mjs` تلقائيًا بـ:
- نسخ الملف إلى `android/app/google-services.json`
- التحقق أن اسم الحزمة في الملف مطابق لـ `applicationId`
- تفعيل إضافة `com.google.gms.google-services` في `build.gradle` (الجذر والتطبيق)
- إضافة إذن `POST_NOTIFICATIONS` وقناة الإشعارات `karti_requests` إلى `AndroidManifest.xml`
- تطبيق روابط App Links بنفس عنوان `VITE_APP_URL` الذي يفتحه التطبيق، أو العنوان الافتراضي عند عدم ضبطه

إذا كان الملف مفقودًا يتوقف البناء برسالة توضّح مكان وضعه.

### التحقق
- بعد `npx cap sync android` تأكد أن `android/app/google-services.json` موجود.
- افتح التطبيق، واسحب شاشة الإشعارات: يجب أن تصل رسالة "طلب سحب جديد" أو "عملية بيع جديدة".
- إذا لم تصل: راجع `getPushDiagnostics()` — تُظهر سبب الفشل (إذن مرفوض، أو رمز غير مسجّل).

---

## 🔗 Deep Links (فتح صفحات محددة من روابط خارجية)

يدعم التطبيق نوعين من الروابط:

### 1) Custom Scheme — `wificards://`
مثال: `wificards://app/cabin` سيفتح صفحة كبينة البيع مباشرة.

### 2) App Links (HTTPS)
مثال: `https://tanstack-start-ts.zarymofeed.workers.dev/app/cabin`

**خطوة إضافية مطلوبة** — بعد `npx cap add android`، افتح الملف:
`android/app/src/main/AndroidManifest.xml`

وأضف داخل `<activity android:name=".MainActivity" ...>` (بعد `<intent-filter>` الافتراضي):

```xml
<!-- Custom Scheme: wificards://... -->
<intent-filter android:autoVerify="false">
    <action android:name="android.intent.action.VIEW" />
    <category android:name="android.intent.category.DEFAULT" />
    <category android:name="android.intent.category.BROWSABLE" />
    <data android:scheme="wificards" />
</intent-filter>

<!-- App Links: https://tanstack-start-ts.zarymofeed.workers.dev/... -->
<intent-filter android:autoVerify="true">
    <action android:name="android.intent.action.VIEW" />
    <category android:name="android.intent.category.DEFAULT" />
    <category android:name="android.intent.category.BROWSABLE" />
    <data android:scheme="https"
          android:host="tanstack-start-ts.zarymofeed.workers.dev" />
</intent-filter>
```

معالجة الرابط تتم تلقائياً في `src/lib/capacitor-native.ts` (المستمع `appUrlOpen`) الذي ينتقل مباشرة إلى المسار داخل التطبيق.

---

## 💾 الكاش وتحسين العمل عند ضعف الإنترنت

### 1) مؤشر عدم الاتصال داخل التطبيق
تم إضافة `OfflineBanner` في `src/components/offline-banner.tsx` يظهر تلقائياً بلون كهرماني عند فقد الاتصال ويختفي عند رجوعه.

### 2) تفعيل كاش WebView (Android)
افتح `android/app/src/main/java/.../MainActivity.java` (أو `.kt`) وأضف داخل `onCreate` بعد `super.onCreate(savedInstanceState);`:

```java
// كاش WebView — يحسّن الأداء عند ضعف/انقطاع الإنترنت
android.webkit.WebSettings settings = this.bridge.getWebView().getSettings();
settings.setCacheMode(android.webkit.WebSettings.LOAD_DEFAULT);
settings.setDomStorageEnabled(true);
settings.setDatabaseEnabled(true);

// عند غياب الإنترنت، حمّل النسخة المخزنة إن وجدت
android.net.ConnectivityManager cm =
    (android.net.ConnectivityManager) getSystemService(CONNECTIVITY_SERVICE);
android.net.NetworkInfo ni = cm != null ? cm.getActiveNetworkInfo() : null;
if (ni == null || !ni.isConnected()) {
    settings.setCacheMode(android.webkit.WebSettings.LOAD_CACHE_ELSE_NETWORK);
}
```

### 3) زر الرجوع (Back Button)
تم ربطه في `capacitor-native.ts` بحيث يرجع خطوة داخل التطبيق، وعند الوصول للصفحة الأولى يعمل Minimize بدل إغلاق التطبيق.

---

## 📋 ملخص الأوامر السريعة

```bash
# تثبيت الحزم ثم إخراج APK فعلي
npm ci
npm run build:apk
```

بعد أي تعديل في `capacitor.config.ts` أو الكود، شغّل:
```bash
npm run build:apk
```

---

## 🔁 إعادة المحاولة والطابور الأوفلاين

تم تفعيل تلقائياً في `src/router.tsx` و `src/lib/offline-queue.ts`:

- **Exponential Backoff**: أي طلب فاشل يعاد تلقائياً حتى 3 مرات (1s → 2s → 4s → 8s ... حتى 30s كحد أقصى) — إلا أخطاء 4xx (لا معنى لإعادتها).
- **networkMode: "offlineFirst"**: React Query يعرض البيانات المخزنة أولاً حتى في حال ضعف الاتصال.
- **طابور العمليات**: عند غياب الإنترنت يتم حفظ العمليات في `localStorage` ومزامنتها تلقائياً عند عودة الاتصال (event `online`) أو عند فتح التطبيق.

استخدام الطابور من أي كود جديد:
```ts
import { registerOfflineHandler, enqueueOrRun } from "@/lib/offline-queue";

// عند بدء التطبيق (مرة واحدة) — سجّل كيف تنفذ العملية عند المزامنة
registerOfflineHandler("sale.create", async (payload) => {
  await supabase.from("sales").insert(payload as any);
});

// عند تنفيذ العملية من المستخدم
await enqueueOrRun("sale.create", payload, async () => {
  await supabase.from("sales").insert(payload as any);
});
```

## 💾 التخزين المحلي (Cache)

React Query Persist يحفظ نتائج queries أساسية (`packages`, `cards-available`, `networks`) في `localStorage` لمدة 24 ساعة → يفتح التطبيق مباشرة ويعرض البيانات القديمة حتى أثناء عدم الاتصال.

## 🐛 تتبع الأخطاء (Sentry)

- الملف: `src/lib/sentry.ts`
- التفعيل: عيّن المتغير في **Render** (وأيضاً في `.env.local` للتطوير):
  ```
  VITE_SENTRY_DSN=https://xxxx@oXXXX.ingest.sentry.io/YYY
  ```
- بدون DSN التطبيق يعمل عادي بدون أي أثر.
- عند التفعيل: كل أخطاء React + خطاء طلبات Supabase + أحداث Deep Links (breadcrumbs) تُرسل تلقائياً إلى Sentry مع tag يوضّح إذا كان التشغيل من WebView Android أو من المتصفح.

### كيفية إنشاء DSN مجاني:
1. سجّل حساب على [sentry.io](https://sentry.io) (Free tier: 5k events/month).
2. أنشئ مشروع من نوع **React**.
3. انسخ الـ DSN وضعه في متغيرات Render.
4. أعد نشر الموقع → أي خطأ سيظهر في Sentry Dashboard مع stack trace كامل.


## إصدار Google Play (AAB) — المسار المعتمد الجديد

استخدم `npm run build:aab` أو **Actions → Build Karti AAB**، وليس APK التجريبي. يتوقف الإصدار عند نقص متطلبات التوقيع أو عدم مطابقة الشهادة.

يلزم Node 22+ وJDK 21 وSDK/Build Tools 36 وPython 3 وملف Firebase الحالي. وفّر في بيئة البناء الآمنة:

- `ANDROID_VERSION_CODE` أعلى من جميع نسخ Play والمثبتة، و`ANDROID_VERSION_NAME`.
- `KARTI_KEYSTORE_PATH` مسار مطلق لمفتاح الرفع المعتمد السابق، و`KARTI_KEYSTORE_PASSWORD` و`KARTI_KEY_ALIAS` و`KARTI_KEY_PASSWORD`.
- `KARTI_UPLOAD_CERT_SHA256` بصمة شهادة الرفع المعتمدة، و`BUNDLETOOL_PATH` لمسار bundletool موثوق.
- لا تُنشئ مفتاحًا جديدًا لتحديث التطبيق ولا تشارك ملف المفتاح أو كلمات المرور في المحادثة أو Git.

في GitHub اضبط environment باسم `play-release` مع حماية ومراجعين معتمدين. أضف سر `KARTI_KEYSTORE_BASE64` من المفتاح الحالي (Base64 ليس تشفيرًا)، وأسرار كلمات المرور وFirebase وإعدادات الواجهة، ومتغيري `KARTI_UPLOAD_CERT_SHA256` و`BUNDLETOOL_SHA256` لبصمة ملف bundletool 1.18.3 الذي ينزله السير من المصدر الرسمي. لا تُتاح هذه الأسرار لطلبات PR.

الناتج بعد نجاح جميع الفحوص: `release-output/Karti-release.aab` و`Karti-release.verification.json`، أو artifact باسم `Karti-Play-Release`. التقرير يتضمن الحجم وSHA-256 ورقم commit، ولا يتضمن الأسرار. يتم فحص JAR signature بواسطة jarsigner وkeytool، وليس apksigner الذي يختص بـAPK.

يُحافظ على مجلد Android الموجود والأيقونة والتخصيصات؛ يُرفع targetSdk إلى 36 إن كان أقل دون تخفيض نسخة أحدث. يُستخدم منتقي جهة واحدة بلا أذونات دفتر الهاتف. يتأكد فحص الحزمة النهائي من إزالة أذونات المكتبات المدمجة. لا تخطَّ أخطاء التحقق.

لـApp Links، مرّر بصمة شهادة **Play App signing** في `KARTI_APP_SIGNING_CERT_SHA256` ثم شغّل `node scripts/generate-android-app-links.mjs`، وانشر الموقع والتحقق من `/.well-known/assetlinks.json` على نطاق الإنتاج. لا تستبدلها ببصمة Upload بلا تحقق. تغير الملف الناتج يحتاج حفظه ونشره مع الموقع. إعداد الروابط في Android وحده لا يثبت ملكية النطاق.

يلزم بعد البناء اختبار هاتف حقيقي ونسخة Play، FCM والعداد وتحديث النسخة السابقة دون حذفها، و64-bit و16 KB (ELF ثم APK ZIP alignment والتشغيل). لا تعتبر نجاح سكربت البناء موافقة Google. الحالة الحالية والخطوات الباقية: `docs/GOOGLE_PLAY_RELEASE_STATUS.md`، ومسودة بيانات المتجر: `docs/GOOGLE_PLAY_STORE_DRAFT.md`.

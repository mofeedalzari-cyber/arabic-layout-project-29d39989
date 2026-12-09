// T setup-android-firebase.mjs
// يجهّز مشروع Android لإشعارات Firebase (FCM) بعد كل `npx cap add android`.
//
// لماذا هذا الملف؟
//   يحتفظ البناء بمجلد android/ ويعيد تطبيق تجهيز Firebase بطريقة قابلة للتكرار.
//
// ما يفعله:
//   1) ينسخ resources/firebase/google-services.json إلى android/app/
//   2) يتأكد أن الحزمة (applicationId) مطابقة لملف Firebase
//   3) يفعّل إضافة google-services في build.gradle (الجذر + التطبيق)
//   4) يضيف إذن POST_NOTIFICATIONS وقناة الإشعارات الافتراضية إلى AndroidManifest
//   5) يعيد إضافة روابط App Links بنفس رابط الإنتاج الحالي
//   6) يضيف إعداد توقيع إصدار يعتمد فقط على متغيرات البيئة، بلا أسرار في Git
//
// الاستخدام: node scripts/setup-android-firebase.mjs
//   (يُنفَّذ تلقائيًا من build-android.ps1 بعد npx cap add android)

import { existsSync, copyFileSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { config as loadEnv } from "dotenv";
import { provisionFirebaseConfig, resolveAndroidAppUrl } from "./android-build-config.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(here, "..");
loadEnv({ path: join(projectRoot, ".env"), quiet: true });
const androidRoot = join(projectRoot, "android");
const appDir = join(androidRoot, "app");
const manifestPath = join(appDir, "src", "main", "AndroidManifest.xml");
const appGradlePath = join(appDir, "build.gradle");
const rootGradlePath = join(androidRoot, "build.gradle");
const firebaseSource = join(projectRoot, "resources", "firebase", "google-services.json");
const firebaseTarget = join(appDir, "google-services.json");

const NOTIFICATION_CHANNEL = "karti_requests";
const GOOGLE_SERVICES_PLUGIN = "com.google.gms.google-services";
const GOOGLE_SERVICES_VERSION = "4.4.2";

function read(path) {
  return readFileSync(path, "utf8");
}

function write(path, content) {
  writeFileSync(path, content, "utf8");
}

function fail(message) {
  console.error(`✗ ${message}`);
  process.exit(1);
}

function note(message) {
  console.log(`• ${message}`);
}

function ok(message) {
  console.log(`✓ ${message}`);
}

// ---------------------------------------------------------------- google-services.json

function readCapacitorAppUrl() {
  // رابط الإنتاج من capacitor.config.ts حتى تتطابق روابط App Links معه.
  const configPath = join(projectRoot, "capacitor.config.ts");
  if (!existsSync(configPath)) return "";
  const source = read(configPath);
  const match = source.match(/PRODUCTION_APP_URL\s*=\s*["']([^"']+)["']/);
  return resolveAndroidAppUrl(process.env['VITE_APP_URL'], match?.[1]?.trim() ?? "");
}

function loadFirebaseConfig() {
  try {
    return provisionFirebaseConfig(firebaseSource, readApplicationId());
  } catch (error) {
    fail(error instanceof Error ? error.message : "تعذر تجهيز ملف Firebase.");
  }
}

function installGoogleServicesJson(config) {
  mkdirSync(dirname(firebaseTarget), { recursive: true });
  copyFileSync(firebaseSource, firebaseTarget);
  ok("نُسخ ملف Firebase المعتمد إلى android/app/ دون عرض محتواه.");
}

// ---------------------------------------------------------------- package name check

function readApplicationId() {
  if (!existsSync(appGradlePath)) fail("لم أجد android/app/build.gradle — شغّل npx cap add android أولًا.");
  const source = read(appGradlePath);
  const match = source.match(/applicationId\s+["']([^"']+)["']/);
  return match?.[1] ?? "";
}

function checkPackageName(config) {
  const applicationId = readApplicationId();
  if (!applicationId) fail("لم أجد applicationId في android/app/build.gradle.");
  if (applicationId !== config.packageName) {
    fail(
      `اسم الحزمة غير مطابق:\n` +
        `  android/app/build.gradle → applicationId = ${applicationId}\n` +
        `  google-services.json     → package_name = ${config.packageName}\n` +
        "  أنشئ عميل Android في Firebase بنفس applicationId، أو عدّل applicationId ثم أعد البناء.",
    );
  }
  ok(`اسم الحزمة مطابق: ${applicationId}`);
}

// ---------------------------------------------------------------- gradle wiring

function ensureRootGradle() {
  if (!existsSync(rootGradlePath)) {
    note("لم أجد android/build.gradle — تخطيت فحص الجذر.");
    return;
  }
  let source = read(rootGradlePath);
  if (source.includes(GOOGLE_SERVICES_PLUGIN) || /com\.google\.gms:google-services:/.test(source)) {
    ok("إضافة google-services مذكورة في build.gradle للجذر.");
    return;
  }

  if (/buildscript\s*\{[\s\S]*?dependencies\s*\{/.test(source)) {
    source = source.replace(
      /(buildscript\s*\{[\s\S]*?dependencies\s*\{)/,
      `$1\n\t\tclasspath 'com.google.gms:google-services:${GOOGLE_SERVICES_VERSION}'`,
    );
    write(rootGradlePath, source);
    ok("أُضيفت classpath الخاصة بـ google-services إلى build.gradle للجذر.");
    return;
  }

  if (/plugins\s*\{/.test(source)) {
    source = source.replace(
      /(plugins\s*\{)/,
      `$1\n\tid '${GOOGLE_SERVICES_PLUGIN}' version '${GOOGLE_SERVICES_VERSION}' apply false`,
    );
    write(rootGradlePath, source);
    ok("أُضيفت google-services إلى كتلة plugins في build.gradle للجذر.");
    return;
  }

  fail("لا أستطيع ربط google-services في android/build.gradle — البنية غير متوقعة.");
}

function ensureAppGradle() {
  let source = read(appGradlePath);
  const signingVariables = `def kartiKeystorePath = System.getenv('KARTI_KEYSTORE_PATH')
def kartiKeystorePassword = System.getenv('KARTI_KEYSTORE_PASSWORD')
def kartiKeyAlias = System.getenv('KARTI_KEY_ALIAS') ?: 'karti'
def kartiKeyPassword = System.getenv('KARTI_KEY_PASSWORD') ?: kartiKeystorePassword`;
  const signingConfig = `    signingConfigs {
        release {
            if (kartiKeystorePath && kartiKeystorePassword) {
                storeFile file(kartiKeystorePath)
                storePassword kartiKeystorePassword
                keyAlias kartiKeyAlias
                keyPassword kartiKeyPassword
                enableV1Signing true
                enableV2Signing true
                enableV3Signing true
            }
        }
    }
`;

  if (!source.includes("def kartiKeystorePath = System.getenv('KARTI_KEYSTORE_PATH')")) {
    source = source.replace(/(apply plugin: 'com\.android\.application'\s*)/, `$1\n${signingVariables}\n`);
  }
  if (!/\bsigningConfigs\s*\{/.test(source)) {
    source = source.replace(/(\n\s*buildTypes\s*\{)/, `\n${signingConfig}$1`);
  }
  if (!source.includes("signingConfig signingConfigs.release")) {
    source = source.replace(
      /(buildTypes\s*\{\s*release\s*\{)/,
      `$1\n            if (kartiKeystorePath && kartiKeystorePassword) {\n                signingConfig signingConfigs.release\n            }`,
    );
  }

  if (!source.includes(`apply plugin: 'com.google.gms.google-services'`)) {
    source = `${source.trimEnd()}\n\napply plugin: 'com.google.gms.google-services'\n`;
    ok("أُفعّلت إضافة google-services في android/app/build.gradle.");
  } else {
    ok("إضافة google-services مفعّلة في android/app/build.gradle.");
  }

  write(appGradlePath, source);
  ok("إعداد توقيع الإصدار يعتمد على KARTI_KEYSTORE_* دون حفظ أسرار في Android.");

  source = read(appGradlePath);
  if (/com\.google\.firebase:firebase-messaging/.test(source)) {
    ok("مكتبة firebase-messaging مذكورة في android/app/build.gradle.");
    return;
  }
  if (/dependencies\s*\{/.test(source)) {
    source = source.replace(
      /(dependencies\s*\{)/,
      `$1\n    implementation 'com.google.firebase:firebase-messaging:24.1.0'`,
    );
    write(appGradlePath, source);
    ok("أُضيفت مكتبة firebase-messaging إلى android/app/build.gradle.");
  }
}

// ---------------------------------------------------------------- manifest

function ensureManifest(config, appUrl) {
  if (!existsSync(manifestPath)) fail("لم أجد android/app/src/main/AndroidManifest.xml.");

  let manifest = read(manifestPath);
  const before = manifest;
  manifest = manifest.replace(/android:usesCleartextTraffic=["'][^"']+["']/g, 'android:usesCleartextTraffic="false"');

  if (!manifest.includes('xmlns:tools=')) {
    manifest = manifest.replace(
      /<manifest\s+/,
      '<manifest xmlns:tools="http://schemas.android.com/tools" ',
    );
  }

  const requiredPermissions = [
    "android.permission.POST_NOTIFICATIONS",
    "android.permission.VIBRATE",
    "android.permission.WAKE_LOCK",
    "android.permission.RECEIVE_BOOT_COMPLETED",
    "com.sec.android.provider.badge.permission.READ",
    "com.sec.android.provider.badge.permission.WRITE",
    "com.huawei.android.launcher.permission.CHANGE_BADGE",
    "com.sonyericsson.home.permission.BROADCAST_BADGE",
  ];
  const missingPermissions = requiredPermissions.filter((p) => !manifest.includes(p));
  if (missingPermissions.length > 0) {
    const block = missingPermissions
      .map((p) => `    <uses-permission android:name="${p}" />`)
      .join("\n");
    manifest = manifest.replace(/<application\b/, `${block}\n\n    <application`);
    ok(`أُضيفت أذونات الإشعارات والعدّاد (${missingPermissions.length}) إلى AndroidManifest.xml.`);
  } else {
    ok("جميع أذونات الإشعارات والعدّاد موجودة مسبقًا.");
  }

  const channelMeta = `<meta-data android:name="com.google.firebase.messaging.default_notification_channel_id" android:value="${NOTIFICATION_CHANNEL}" />`;
  if (!manifest.includes("com.google.firebase.messaging.default_notification_channel_id")) {
    manifest = manifest.replace(/<application\b[^>]*>/, (tag) => `${tag}\n        ${channelMeta}`);
    ok(`أُضيفت قناة الإشعارات الافتراضية "${NOTIFICATION_CHANNEL}" إلى AndroidManifest.xml.`);
  } else {
    ok("قناة الإشعارات الافتراضية مضبوطة مسبقًا.");
  }

  const iconMeta = `<meta-data android:name="com.google.firebase.messaging.default_notification_icon" android:resource="@mipmap/ic_launcher" />`;
  if (!manifest.includes("com.google.firebase.messaging.default_notification_icon")) {
    manifest = manifest.replace(/<application\b[^>]*>/, (tag) => `${tag}\n        ${iconMeta}`);
    ok("أُضيفت أيقونة الإشعار الافتراضية إلى AndroidManifest.xml.");
  }

  // Capacitor registers its own Firebase service. Replace that manifest entry
  // with a subclass that still forwards to Capacitor and also applies data-only
  // unread-count sync messages while the WebView is not running.
  if (!manifest.includes(".KartiMessagingService")) {
    const badgeService = `
        <service
            android:name="com.capacitorjs.plugins.pushnotifications.MessagingService"
            tools:node="remove" />
        <service android:name=".KartiMessagingService" android:exported="false">
            <intent-filter>
                <action android:name="com.google.firebase.MESSAGING_EVENT" />
            </intent-filter>
        </service>
        <receiver android:name=".KartiBadgeBootReceiver" android:exported="false">
            <intent-filter>
                <action android:name="android.intent.action.BOOT_COMPLETED" />
            </intent-filter>
        </receiver>`;
    manifest = manifest.replace(/<application\b[^>]*>/, (tag) => `${tag}${badgeService}`);
    ok("أُضيفت خدمة مزامنة عدّاد FCM واستعادة العداد بعد الإقلاع.");
  }

  const host = appUrl ? new URL(appUrl).hostname : "";
  if (host && !manifest.includes(`android:host="${host}"`)) {
    const appLinks =
      `<!-- App Links: ${appUrl} -->\n` +
      `            <intent-filter android:autoVerify="true">\n` +
      `                <action android:name="android.intent.action.VIEW" />\n` +
      `                <category android:name="android.intent.category.DEFAULT" />\n` +
      `                <category android:name="android.intent.category.BROWSABLE" />\n` +
      `                <data android:scheme="https" android:host="${host}" />\n` +
      `            </intent-filter>`;
    if (/<activity[\s\S]*?<\/activity>/.test(manifest)) {
      manifest = manifest.replace(/(<activity[\s\S]*?)(<\/activity>)/, (_m, head, tail) =>
        head.includes("android.intent.action.VIEW") ? `${head}${appLinks}\n            ${tail}` : `${head}${appLinks}\n            ${tail}`,
      );
      ok(`أُضيفت روابط App Links للمضيف ${host}.`);
    }
  } else if (host) {
    ok(`روابط App Links للمضيف ${host} موجودة مسبقًا.`);
  }

  if (manifest !== before) write(manifestPath, manifest);
}

function ensureBadgeSyncService(packageName, appUrl) {
  const packageDir = join(appDir, "src", "main", "java", ...packageName.split("."));
  mkdirSync(packageDir, { recursive: true });

  const messagingService = join(packageDir, "KartiMessagingService.java");
  const messagingSource = `package ${packageName};

import android.app.NotificationManager;
import android.app.ActivityManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.app.PendingIntent;
import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import com.capacitorjs.plugins.pushnotifications.MessagingService;
import com.google.firebase.messaging.RemoteMessage;
import me.leolin.shortcutbadger.ShortcutBadger;

/** Handles data-only FCM messages when the Capacitor WebView is backgrounded. */
public class KartiMessagingService extends MessagingService {
    private static final String BADGE_PREFS = "capacitor.badge";
    private static final String BADGE_KEY = "capacitor.badge";
    private static final int MAX_BADGE = 99;
    private static final String CHANNEL_ID = "karti_requests";

    @Override
    public void onMessageReceived(@NonNull RemoteMessage remoteMessage) {
        super.onMessageReceived(remoteMessage);
        if (!remoteMessage.getData().containsKey("badge")) return;

        int count = parseCount(remoteMessage.getData().get("badge"));
        applyBadge(count);
        if (count == 0 && "true".equals(remoteMessage.getData().get("clear_notifications"))) {
            NotificationManager manager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (manager != null) manager.cancelAll();
            return;
        }
        showNotificationWhenBackgrounded(remoteMessage.getData(), count);
    }

    private int parseCount(String raw) {
        try {
            return Math.min(MAX_BADGE, Math.max(0, Integer.parseInt(raw)));
        } catch (Exception ignored) {
            return 0;
        }
    }

    private void applyBadge(int count) {
        try {
            SharedPreferences prefs = getSharedPreferences(BADGE_PREFS, Context.MODE_PRIVATE);
            prefs.edit().putInt(BADGE_KEY, count).apply();
            ShortcutBadger.applyCount(getApplicationContext(), count);
        } catch (Exception ignored) {
            // Unsupported launchers simply ignore numeric badges.
        }
    }

    private void showNotificationWhenBackgrounded(java.util.Map<String, String> data, int count) {
        if (!"true".equals(data.get("display_notification")) || isAppInForeground()) return;
        String path = data.get("path");
        if (path == null || !path.matches("^/app(?:[/?#].*)?$")) path = "/app";
        Intent openIntent = new Intent(this, MainActivity.class)
            .setAction(Intent.ACTION_VIEW)
            .setData(Uri.parse("${appUrl}" + path))
            .setFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent contentIntent = PendingIntent.getActivity(
            this,
            notificationId(data),
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        NotificationCompat.Builder notification = new NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(getApplicationInfo().icon)
            .setContentTitle(valueOr(data.get("title"), "كرتي"))
            .setContentText(valueOr(data.get("body"), "لديك إشعار جديد"))
            .setContentIntent(contentIntent)
            .setAutoCancel(true)
            .setCategory(NotificationCompat.CATEGORY_MESSAGE)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setDefaults(NotificationCompat.DEFAULT_ALL)
            .setNumber(count)
            .setBadgeIconType(NotificationCompat.BADGE_ICON_SMALL);
        NotificationManager manager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager != null) manager.notify(notificationId(data), notification.build());
    }

    private boolean isAppInForeground() {
        ActivityManager manager = (ActivityManager) getSystemService(Context.ACTIVITY_SERVICE);
        if (manager == null) return false;
        for (ActivityManager.RunningAppProcessInfo process : manager.getRunningAppProcesses()) {
            if (getPackageName().equals(process.processName)) {
                return process.importance <= ActivityManager.RunningAppProcessInfo.IMPORTANCE_VISIBLE;
            }
        }
        return false;
    }

    private int notificationId(java.util.Map<String, String> data) {
        String key = data.get("notification_id");
        if (key == null || key.isEmpty()) key = data.get("tag");
        return Math.abs((key == null ? "karti" : key).hashCode());
    }

    private String valueOr(String value, String fallback) {
        return value == null || value.trim().isEmpty() ? fallback : value;
    }
}
`;
  if (!existsSync(messagingService) || read(messagingService) !== messagingSource) {
    write(messagingService, messagingSource);
    ok("جُهزت خدمة Android لمزامنة عدّاد FCM الصامت.");
  }

  const bootReceiver = join(packageDir, "KartiBadgeBootReceiver.java");
  const bootSource = `package ${packageName};

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import me.leolin.shortcutbadger.ShortcutBadger;

/** Restores the persisted launcher count after a normal device reboot. */
public class KartiBadgeBootReceiver extends BroadcastReceiver {
    private static final String BADGE_PREFS = "capacitor.badge";
    private static final String BADGE_KEY = "capacitor.badge";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (!Intent.ACTION_BOOT_COMPLETED.equals(intent.getAction())) return;
        try {
            SharedPreferences prefs = context.getSharedPreferences(BADGE_PREFS, Context.MODE_PRIVATE);
            int count = Math.min(99, Math.max(0, prefs.getInt(BADGE_KEY, 0)));
            ShortcutBadger.applyCount(context.getApplicationContext(), count);
        } catch (Exception ignored) {
            // The active launcher may not support numeric app badges.
        }
    }
}
`;
  if (!existsSync(bootReceiver) || read(bootReceiver) !== bootSource) {
    write(bootReceiver, bootSource);
    ok("جُهز مستقبل Android لاستعادة عدّاد الإشعارات بعد الإقلاع.");
  }
}

// ---------------------------------------------------------------- native notification channel

function ensureMainActivityChannel(packageName) {
  const pkgPath = join(appDir, "src", "main", "java", ...packageName.split("."), "MainActivity.java");
  if (!existsSync(pkgPath)) {
    note("لم أجد MainActivity.java — تخطيت إنشاء القناة الأصلية.");
    return;
  }
  let src = read(pkgPath);
  if (src.includes("createKartiNotificationChannel")) {
    ok("قناة الإشعارات الأصلية مضبوطة مسبقًا في MainActivity.java.");
    return;
  }
  const imports = [
    "import android.app.Notification;",
    "import android.app.NotificationChannel;",
    "import android.app.NotificationManager;",
    "import android.os.Build;",
    "import android.os.Bundle;",
  ].filter((imp) => !src.includes(imp));
  if (imports.length > 0) {
    src = src.replace(/(package\s+[^;]+;)/, `$1\n\n${imports.join("\n")}`);
  }
  const methodCode = `
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        createKartiNotificationChannel();
    }

    private void createKartiNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                "${NOTIFICATION_CHANNEL}",
                "طلبات وإشعارات كرتي",
                NotificationManager.IMPORTANCE_HIGH
            );
            channel.setDescription("إشعارات طلبات سحب الكروت والمبيعات والموافقات");
            channel.enableVibration(true);
            channel.enableLights(true);
            channel.setShowBadge(true);
            channel.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) {
                manager.createNotificationChannel(channel);
            }
        }
    }
`;
  if (src.includes("public void onCreate(")) {
    src = src.replace(
      /super\.onCreate\(savedInstanceState\);/,
      "super.onCreate(savedInstanceState);\n        createKartiNotificationChannel();",
    );
    src = src.replace(/\}\s*$/, `\n    private void createKartiNotificationChannel() {\n        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {\n            NotificationChannel channel = new NotificationChannel("${NOTIFICATION_CHANNEL}", "طلبات وإشعارات كرتي", NotificationManager.IMPORTANCE_HIGH);\n            channel.setDescription("إشعارات طلبات سحب الكروت والمبيعات والموافقات");\n            channel.enableVibration(true);\n            channel.enableLights(true);\n            channel.setShowBadge(true);\n            channel.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);\n            NotificationManager manager = getSystemService(NotificationManager.class);\n            if (manager != null) manager.createNotificationChannel(channel);\n        }\n    }\n}\n`);
  } else {
    src = src.replace(/\}\s*$/, `${methodCode}\n}\n`);
  }
  write(pkgPath, src);
  ok(`أُنشئت قناة الإشعارات الأصلية "${NOTIFICATION_CHANNEL}" مع دعم العدّاد وشاشة القفل في MainActivity.java.`);
}

// ---------------------------------------------------------------- run

function main() {
  if (!existsSync(androidRoot)) {
    console.log("مجلد android غير موجود. شغّل npx cap add android أولًا.");
    process.exit(1);
  }

  const appUrl = readCapacitorAppUrl();
  const config = loadFirebaseConfig();
  installGoogleServicesJson(config);
  checkPackageName(config);
  ensureRootGradle();
  ensureAppGradle();
  ensureManifest(config, appUrl);
  ensureBadgeSyncService(config.packageName, appUrl);
  ensureMainActivityChannel(config.packageName);

  console.log("اكتمل تجهيز Firebase لإشعارات Android.");
}

main();

import { existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync, chmodSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { config as loadEnv } from "dotenv";
import { provisionFirebaseConfig, resolveAndroidAppUrl, updateAndroidVersion, validateAndroidToolchain } from "./android-build-config.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
process.chdir(root);
loadEnv({ path: join(root, ".env"), quiet: true });
const args = new Set(process.argv.slice(2));
const prepareOnly = args.has("--prepare-only");
const release = args.has("--release");
const bundle = args.has("--bundle");

function normalizeFingerprint(value) {
  return value?.replace(/[:\s]/g, "").toUpperCase() || "";
}

function requireBundleSigning() {
  const path = process.env.KARTI_KEYSTORE_PATH;
  const expected = normalizeFingerprint(process.env.KARTI_UPLOAD_CERT_SHA256);
  if (!release || prepareOnly) throw new Error("--bundle requires --release without --prepare-only.");
  if (!path || !existsSync(resolve(root, path)) || !process.env.KARTI_KEYSTORE_PASSWORD) {
    throw new Error("Release AAB requires the existing upload keystore and its password.");
  }
  if (!/^[A-F0-9]{64}$/.test(expected)) {
    throw new Error("Set KARTI_UPLOAD_CERT_SHA256 to the approved upload certificate fingerprint.");
  }
  if (!/^[1-9]\d*$/.test(process.env.ANDROID_VERSION_CODE || "") || !process.env.ANDROID_VERSION_NAME?.trim()) {
    throw new Error("Set ANDROID_VERSION_CODE and ANDROID_VERSION_NAME explicitly for release.");
  }
  process.env.KARTI_KEYSTORE_PATH = resolve(root, path);
}

function verifyBundleSignature(artifact) {
  const locale = ["-J-Duser.language=en", "-J-Duser.country=US"];
  const verified = spawnSync("jarsigner", [...locale, "-verify", artifact], { encoding: "utf8" });
  if (verified.error || verified.status !== 0 || !/^jar verified\./m.test(verified.stdout || "")) {
    throw new Error("AAB signature verification failed.");
  }
  const cert = spawnSync("keytool", [...locale, "-printcert", "-jarfile", artifact], { encoding: "utf8" });
  const fingerprints = [...(cert.stdout || "").matchAll(/^\s*SHA256:\s*([A-Fa-f0-9:]+)\s*$/gm)]
    .map((match) => normalizeFingerprint(match[1]));
  if (cert.error || cert.status !== 0 || fingerprints.length !== 1 ||
      fingerprints[0] !== normalizeFingerprint(process.env.KARTI_UPLOAD_CERT_SHA256)) {
    throw new Error("AAB signer is not the approved upload certificate.");
  }
}

function run(command, commandArgs, cwd = root) {
  const result = spawnSync(command, commandArgs, { cwd, stdio: "inherit", shell: process.platform === "win32" && /\.(bat|cmd)$/.test(command) });
  if (result.error || result.status !== 0) throw new Error("فشلت خطوة البناء؛ راجع رسالة الأداة أعلاه.");
}

function capacitor(commandArgs) {
  run(process.execPath, [join(root, "node_modules/@capacitor/cli/bin/capacitor"), ...commandArgs]);
}

function checkToolchain() {
  const java = prepareOnly ? { stdout: "", stderr: "" } : spawnSync("java", ["-version"], { encoding: "utf8" });
  const version = `${java.stdout ?? ""}${java.stderr ?? ""}`.match(/version\s+"(\d+)/)?.[1];
  const sdk = process.env['ANDROID_HOME'] || process.env['ANDROID_SDK_ROOT'];
  validateAndroidToolchain({
    nodeVersion: process.versions.node,
    javaVersion: Number(version),
    sdk36Available: Boolean(sdk && existsSync(join(sdk, "platforms/android-36/android.jar"))),
    prepareOnly,
  });
}

async function main() {
  if (bundle) requireBundleSigning();
  checkToolchain();
  const configSource = readFileSync(join(root, "capacitor.config.ts"), "utf8");
  const appId = configSource.match(/appId:\s*["']([^"']+)["']/)?.[1];
  const fallback = configSource.match(/PRODUCTION_APP_URL\s*=\s*["']([^"']+)["']/)?.[1];
  if (!appId || !fallback) throw new Error("تعذر قراءة هوية التطبيق ورابطه.");
  const appUrl = resolveAndroidAppUrl(process.env['VITE_APP_URL'], fallback);
  provisionFirebaseConfig(join(root, "resources/firebase/google-services.json"), appId);

  // Optional CI gate: no credentials or response contents are logged.
  if (process.env['ANDROID_CHECK_APP_URL'] === "true") {
    try {
      const response = await fetch(`${appUrl}/auth`, { redirect: "follow", signal: AbortSignal.timeout(20000) });
      if (!response.ok || !response.headers.get("content-type")?.includes("text/html")) throw new Error("unavailable");
    } catch {
      throw new Error("رابط التطبيق لا يقدم صفحة دخول متاحة من بيئة البناء؛ تحقق من VITE_APP_URL والنشر.");
    }
  }

  if (!prepareOnly) {
    const npmCli = process.env['npm_execpath'];
    if (npmCli?.endsWith(".js")) run(process.execPath, [npmCli, "run", "build"]);
    else run(process.platform === "win32" ? "npm.cmd" : "npm", ["run", "build"]);
  }
  const webDir = join(root, ".output/public");
  if (!prepareOnly && !existsSync(webDir)) throw new Error("لم ينتج بناء الويب المجلد .output/public.");
  // TanStack serves HTML on the server. Capacitor still needs a bundled index
  // even when server.url loads the actual application from its public host.
  mkdirSync(webDir, { recursive: true });
  const index = join(webDir, "index.html");
  if (!existsSync(index)) {
    writeFileSync(index, '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>كرتي</title></head><body></body></html>');
  }

  const android = join(root, "android");
  const freshProject = !existsSync(android);
  // Never delete android: preserve signing, version and native customizations.
  if (freshProject) capacitor(["add", "android"]);
  capacitor(["sync", "android"]);
  run(process.execPath, [join(root, "scripts/ensure-capacitor-contacts.mjs")]);
  run(process.execPath, [join(root, "scripts/setup-android-firebase.mjs")]);

  // Keep existing custom icons; generate Karti resources on a fresh project only.
  const resourceMarker = join(android, ".karti-resources-generated");
  if (freshProject && !existsSync(resourceMarker)) {
    run(process.execPath, [join(root, "node_modules/@capacitor/assets/bin/capacitor-assets"), "generate", "--android"]);
    writeFileSync(resourceMarker, "generated\n");
  }
  const appGradle = join(android, "app/build.gradle");
  const source = readFileSync(appGradle, "utf8");
  const updated = updateAndroidVersion(source, process.env['ANDROID_VERSION_CODE'], process.env['ANDROID_VERSION_NAME']);
  if (updated !== source) writeFileSync(appGradle, updated);
  if (prepareOnly) {
    console.log("اكتمل تجهيز Android دون تجميع APK.");
    return;
  }
  const wrapper = join(android, process.platform === "win32" ? "gradlew.bat" : "gradlew");
  if (process.platform !== "win32") chmodSync(wrapper, 0o755);
  if (bundle) {
    run(wrapper, [":app:bundleRelease", "--no-daemon", "--max-workers=2"], android);
    const aab = join(android, "app/build/outputs/bundle/release/app-release.aab");
    if (!existsSync(aab)) throw new Error("Release AAB was not generated.");
    verifyBundleSignature(aab);
    const output = join(root, "release-output");
    mkdirSync(output, { recursive: true });
    copyFileSync(aab, join(output, "Karti-release.aab"));
    console.log("اكتمل إنشاء AAB والتحقق من توقيع الرفع: release-output/Karti-release.aab");
    return;
  }
  run(wrapper, [release ? "assembleRelease" : "assembleDebug", "--no-daemon", "--max-workers=2"], android);
  const variant = release ? "release" : "debug";
  const apk = join(android, `app/build/outputs/apk/${variant}/app-${variant}.apk`);
  if (!existsSync(apk)) throw new Error("لم يُنتج APK موقّعًا؛ اضبط توقيع الإصدار في Android Studio باستخدام مفتاح التطبيق السابق.");
  const output = join(root, "release-output");
  mkdirSync(output, { recursive: true });
  copyFileSync(apk, join(output, `Karti-${variant}.apk`));
  console.log(`اكتمل البناء: release-output/Karti-${variant}.apk`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "تعذر بناء APK.");
  process.exitCode = 1;
});
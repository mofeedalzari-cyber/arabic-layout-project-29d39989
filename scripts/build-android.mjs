import { existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync, chmodSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { config as loadEnv } from "dotenv";
import { provisionFirebaseConfig, resolveAndroidAppUrl, updateAndroidVersion, validateAndroidToolchain } from "./android-build-config.mjs";

import { validateReleaseInputs, verifyKeystore, verifyAab } from "./android-release.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
process.chdir(root);
loadEnv({ path: join(root, ".env"), quiet: true });
const args = new Set(process.argv.slice(2));
const prepareOnly = args.has("--prepare-only");
const release = args.has("--release");
const bundle = args.has("--bundle");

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
  if (bundle && !release) throw new Error("AAB يتطلب إصدار Release");
  if (release) { validateReleaseInputs(process.env, existsSync, bundle); verifyKeystore(process.env, bundle); }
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
  const offlineHtml = readFileSync(join(root, "resources/android-offline.html"), "utf8").replace("__KARTI_APP_URL_JSON__", JSON.stringify(appUrl));
  const index = join(webDir, "index.html");
  if (!existsSync(index)) {
    writeFileSync(index, offlineHtml);
  }

  writeFileSync(join(webDir, "offline.html"), offlineHtml);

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
  const variables = join(android, "variables.gradle");
  const sdkConfig = readFileSync(variables, "utf8");
  writeFileSync(variables, sdkConfig.replace(/(compileSdkVersion|targetSdkVersion)\s*=\s*(\d+)/g, (_match, name, current) => `${name} = ${Math.max(36, Number(current))}`));
  if (prepareOnly) {
    console.log("اكتمل تجهيز Android دون تجميع APK.");
    return;
  }
  const wrapper = join(android, process.platform === "win32" ? "gradlew.bat" : "gradlew");
  if (process.platform !== "win32") chmodSync(wrapper, 0o755);
  run(wrapper, [bundle ? "bundleRelease" : release ? "assembleRelease" : "assembleDebug", "--no-daemon", "--max-workers=2"], android);
  const variant = release ? "release" : "debug";
  const artifact = join(android, bundle ? "app/build/outputs/bundle/release/app-release.aab" : `app/build/outputs/apk/${variant}/app-${variant}.apk`);
  if (!existsSync(artifact)) throw new Error("لم ينتج ملف إصدار موقّع؛ لم يتم تسليم أي ملف");
  if (bundle) verifyAab(artifact, process.env);
  else if (release) {
    const sdk = process.env['ANDROID_HOME'] || process.env['ANDROID_SDK_ROOT'];
    if (!sdk) throw new Error("Android SDK غير متاح للتحقق من التوقيع");
    run(join(sdk, "build-tools/36.0.0", process.platform === "win32" ? "apksigner.bat" : "apksigner"), ["verify", artifact]);
  }
  const output = join(root, "release-output");
  mkdirSync(output, { recursive: true });
  const destination = join(output, `Karti-${variant}.${bundle ? "aab" : "apk"}`);
  copyFileSync(artifact, destination);
  if (bundle) copyFileSync(artifact.replace(/\.aab$/, ".verification.json"), destination.replace(/\.aab$/, ".verification.json"));
  console.log(`اكتمل الإصدار المتحقق منه: ${destination}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "تعذر بناء APK.");
  process.exitCode = 1;
});
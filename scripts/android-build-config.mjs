import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

export function selectFirebaseAndroidClient(config, applicationId) {
  if (!config?.project_info?.project_id || !Array.isArray(config.client)) {
    throw new Error("ملف Firebase ناقص: يلزم project_info وclient.");
  }
  const client = config.client.find(
    (item) => item?.client_info?.android_client_info?.package_name === applicationId,
  );
  if (!client?.client_info?.mobilesdk_app_id) {
    throw new Error(`ملف Firebase لا يتضمن عميل Android صالحًا للحزمة ${applicationId}.`);
  }
  return {
    projectId: config.project_info.project_id,
    packageName: client.client_info.android_client_info.package_name,
    appId: client.client_info.mobilesdk_app_id,
  };
}

// GitHub's encrypted secret is written to a build input, never printed.
export function provisionFirebaseConfig(path, applicationId, env = process.env) {
  let config;
  try {
    const content = env['GOOGLE_SERVICES_JSON']?.trim() || (existsSync(path) ? readFileSync(path, "utf8") : "");
    if (!content) throw new Error("missing");
    config = JSON.parse(content);
  } catch {
    throw new Error("أضف ملف Firebase المعتمد إلى resources/firebase/google-services.json أو السر GOOGLE_SERVICES_JSON في بيئة البناء.");
  }
  const client = selectFirebaseAndroidClient(config, applicationId);
  if (env['GOOGLE_SERVICES_JSON']?.trim() && existsSync(path)) {
    let approved;
    try {
      approved = selectFirebaseAndroidClient(JSON.parse(readFileSync(path, "utf8")), applicationId);
    } catch {
      throw new Error("ملف Firebase المعتمد الموجود غير صالح؛ صححه قبل استبداله بمدخل البناء.");
    }
    if (approved.projectId !== client.projectId || approved.appId !== client.appId) {
      throw new Error("سر بناء Firebase لا يطابق ملف Android المعتمد الموجود؛ لم يتم استبدال الملف.");
    }
  }
  if (env['FIREBASE_PROJECT_ID'] && client.projectId !== env['FIREBASE_PROJECT_ID'].trim()) {
    throw new Error("ملف Android غير مطابق لمشروع Firebase المعتمد في بيئة البناء.");
  }
  if (env['GOOGLE_SERVICES_JSON']?.trim()) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, JSON.stringify(config, null, 2), { mode: 0o600 });
  }
  return client;
}

export function resolveAndroidAppUrl(configuredUrl, fallbackUrl) {
  const url = new URL(configuredUrl?.trim() || fallbackUrl);
  if (url.protocol !== "https:" || url.username || url.password || ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) {
    throw new Error("VITE_APP_URL يجب أن يكون رابط HTTPS منشورًا، وليس عنوانًا محليًا.");
  }
  return url.origin;
}

export function validateAndroidToolchain({ nodeVersion, javaVersion, sdk36Available, prepareOnly = false }) {
  if (Number(nodeVersion.split(".")[0]) < 22) throw new Error("البناء يتطلب Node.js 22 أو أحدث.");
  if (prepareOnly) return;
  if (javaVersion !== 21) throw new Error("ثبّت JDK 21 واضبط JAVA_HOME قبل بناء APK.");
  if (!sdk36Available) throw new Error("ثبّت Android SDK Platform 36 واضبط ANDROID_HOME.");
}

export function updateAndroidVersion(source, versionCode, versionName) {
  if (versionCode === undefined || versionCode === "") return source;
  const next = Number(versionCode);
  const current = source.match(/\bversionCode\s+(\d+)/)?.[1];
  if (!Number.isSafeInteger(next) || next < 1 || next > 2100000000 || !current || next <= Number(current)) {
    throw new Error("ANDROID_VERSION_CODE يجب أن يكون عددًا صحيحًا أعلى من رقم إصدار مشروع Android الحالي.");
  }
  let result = source.replace(/\bversionCode\s+\d+/, `versionCode ${next}`);
  if (versionName) {
    if (!/^[a-zA-Z0-9._+-]+$/.test(versionName)) throw new Error("ANDROID_VERSION_NAME غير صالح.");
    result = result.replace(/\bversionName\s+["'][^"']+["']/, `versionName "${versionName}"`);
  }
  return result;
}
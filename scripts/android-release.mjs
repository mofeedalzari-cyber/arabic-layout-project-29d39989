import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
export function validateReleaseInputs(env, exists = existsSync, bundle = true) {
  for (const key of ['KARTI_KEYSTORE_PATH', 'KARTI_KEYSTORE_PASSWORD', 'KARTI_KEY_ALIAS', 'KARTI_KEY_PASSWORD', 'KARTI_UPLOAD_CERT_SHA256', 'ANDROID_VERSION_CODE', 'ANDROID_VERSION_NAME', ...(bundle ? ['BUNDLETOOL_PATH'] : [])]) {
    if (!env[key]?.trim()) throw new Error(`متطلب إصدار ناقص: ${key}`);
  }
  if (!isAbsolute(env['KARTI_KEYSTORE_PATH']) || !exists(env['KARTI_KEYSTORE_PATH'])) throw new Error('مفتاح التوقيع المعتمد غير متاح');
  if (bundle && !exists(env['BUNDLETOOL_PATH'])) throw new Error('bundletool غير متاح');
  const fingerprint = env['KARTI_UPLOAD_CERT_SHA256'].replaceAll(':', '').toUpperCase();
  if (!/^[A-F0-9]{64}$/.test(fingerprint)) throw new Error('بصمة شهادة الرفع غير صالحة');
  if (!/^[1-9]\d*$/.test(env['ANDROID_VERSION_CODE']) || Number(env['ANDROID_VERSION_CODE']) > 2100000000) throw new Error('رقم الإصدار غير صالح');
  if (!/^[a-zA-Z0-9._+-]+$/.test(env['ANDROID_VERSION_NAME'])) throw new Error('اسم الإصدار غير صالح');
  return fingerprint;
}
function output(command, args) {
  const result = spawnSync(command, args, { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, env: { ...process.env, LANG: 'en_US.UTF-8' } });
  if (result.error || result.status !== 0) throw new Error(`فشل تحقق الإصدار: ${command}`);
  return `${result.stdout ?? ''}\n${result.stderr ?? ''}`;
}
export function verifyKeystore(env, bundle = true) {
  const expected = validateReleaseInputs(env, existsSync, bundle);
  const certificate = output('keytool', ['-J-Duser.language=en', '-list', '-v', '-keystore', env['KARTI_KEYSTORE_PATH'], '-alias', env['KARTI_KEY_ALIAS'], '-storepass:env', 'KARTI_KEYSTORE_PASSWORD']);
  if (certificate.match(/SHA256:\s*([A-Fa-f0-9:]+)/)?.[1]?.replaceAll(':', '').toUpperCase() !== expected) throw new Error('مفتاح التوقيع لا يطابق شهادة الرفع المعتمدة؛ توقف الإصدار');
}
export function validateReleaseManifest(xml, expectedVersion, expectedName) {
  const value = (name) => xml.match(new RegExp(`(?:android:)?${name}="([^" ]+)"`))?.[1];
  if (expectedName && value('versionName') !== expectedName) throw new Error('اسم الإصدار لا يطابق المدخل');
  if (value('package') !== 'com.mofeed.karti') throw new Error('هوية الحزمة تغيرت');
  if (value('versionCode') !== expectedVersion) throw new Error('رقم الإصدار لا يطابق المدخل');
  if (Number(value('targetSdkVersion')) < 36 || !value('targetSdkVersion')) throw new Error('targetSdk يجب أن يكون 36 أو أحدث');
  if (value('debuggable') === 'true' || value('usesCleartextTraffic') === 'true') throw new Error('نسخة غير آمنة للنشر');
  for (const permission of ['READ_CONTACTS', 'WRITE_CONTACTS', 'MANAGE_EXTERNAL_STORAGE', 'REQUEST_INSTALL_PACKAGES']) {
    if (xml.includes(`android.permission.${permission}`)) throw new Error(`إذن غير مسموح في الإصدار: ${permission}`);
  }
}
export function verifyAab(path, env) {
  const expected = validateReleaseInputs(env);
  const verification = output('jarsigner', ['-J-Duser.language=en', '-verify', path]);
  if (!/jar verified\./i.test(verification) || /jar is unsigned|unsigned entries/i.test(verification)) throw new Error('توقيع AAB غير صالح أو جزئي');
  const certificate = output('keytool', ['-J-Duser.language=en', '-printcert', '-jarfile', path]);
  const fingerprints = [...certificate.matchAll(/SHA256:\s*([A-Fa-f0-9:]+)/g)].map(m => m[1].replaceAll(':', '').toUpperCase());
  if (!fingerprints.includes(expected)) throw new Error('شهادة AAB لا تطابق شهادة الرفع المعتمدة');
  const bundletool = (args) => output('java', ['-jar', env['BUNDLETOOL_PATH'], ...args]);
  bundletool(['validate', `--bundle=${path}`]);
  const manifest = bundletool(['dump', 'manifest', `--bundle=${path}`, '--module=base']);
  validateReleaseManifest(manifest, env['ANDROID_VERSION_CODE'], env['ANDROID_VERSION_NAME']);
  const native = output('python3', [join(import.meta.dirname, 'verify-native-libs.py'), path]);
  const bytes = readFileSync(path);
  const revision = output('git', ['rev-parse', 'HEAD']).trim();
  writeFileSync(path.replace(/\.aab$/, '.verification.json'), JSON.stringify({ package: 'com.mofeed.karti', versionCode: env['ANDROID_VERSION_CODE'], versionName: env['ANDROID_VERSION_NAME'], uploadCertificateSha256: expected, sha256: createHash('sha256').update(bytes).digest('hex'), bytes: bytes.length, commit: revision, verified: ['JAR signature', 'approved upload certificate', 'bundletool validation', 'target SDK and permissions', native.trim()], deviceTests: 'Not performed. Play-distributed device testing still required.' }, null, 2));
}

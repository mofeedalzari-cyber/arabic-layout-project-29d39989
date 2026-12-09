import { describe, expect, test } from "bun:test";
import { validateReleaseInputs, validateReleaseManifest } from "../../scripts/android-release.mjs";
const env = { KARTI_KEYSTORE_PATH: '/tmp/test-only.jks', KARTI_KEYSTORE_PASSWORD: 'test-only', KARTI_KEY_ALIAS: 'karti', KARTI_KEY_PASSWORD: 'test-only', KARTI_UPLOAD_CERT_SHA256: 'A'.repeat(64), ANDROID_VERSION_CODE: '4', ANDROID_VERSION_NAME: '1.0.4', BUNDLETOOL_PATH: '/tmp/bundletool.jar' };
const xml = '<manifest package="com.mofeed.karti" android:versionCode="4"><uses-sdk android:targetSdkVersion="36"/><application android:debuggable="false" android:usesCleartextTraffic="false"/></manifest>';
describe('Play release gates', () => {
 test('release cannot proceed without approved signing key', () => { expect(() => validateReleaseInputs({ ...env, KARTI_KEYSTORE_PATH: '' }, () => true)).toThrow(); expect(() => validateReleaseInputs(env, () => false)).toThrow(); });
 test('release requires approved SHA256 upload certificate', () => { expect(validateReleaseInputs(env, () => true)).toBe('A'.repeat(64)); expect(() => validateReleaseInputs({ ...env, KARTI_UPLOAD_CERT_SHA256: 'wrong' }, () => true)).toThrow(); });
 test('release requires explicit valid version', () => { expect(() => validateReleaseInputs({ ...env, ANDROID_VERSION_CODE: '0' }, () => true)).toThrow(); expect(() => validateReleaseInputs({ ...env, ANDROID_VERSION_NAME: '' }, () => true)).toThrow(); });
 test('release requires SDK 36 or newer', () => { expect(() => validateReleaseManifest(xml, '4')).not.toThrow(); expect(() => validateReleaseManifest(xml.replace('36', '35'), '4')).toThrow(); });
 test('release preserves com.mofeed.karti', () => { expect(() => validateReleaseManifest(xml.replace('com.mofeed.karti', 'com.other.app'), '4')).toThrow(); });
 test('merged manifest must not request contact access', () => { for (const name of ['READ_CONTACTS', 'WRITE_CONTACTS']) expect(() => validateReleaseManifest(xml.replace('</manifest>', `<uses-permission android:name="android.permission.${name}"/></manifest>`), '4')).toThrow(); });
 test('debuggable or cleartext releases fail', () => { expect(() => validateReleaseManifest(xml.replace('debuggable="false"', 'debuggable="true"'), '4')).toThrow(); expect(() => validateReleaseManifest(xml.replace('usesCleartextTraffic="false"', 'usesCleartextTraffic="true"'), '4')).toThrow(); });
});

import { describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, writeFileSync, existsSync, rmSync, mkdirSync, cpSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { selectFirebaseAndroidClient, provisionFirebaseConfig, resolveAndroidAppUrl, updateAndroidVersion, validateAndroidToolchain } from "../../scripts/android-build-config.mjs";

const appId = "com.mofeed.karti";
const firebase = {
  project_info: { project_id: "test-project" },
  client: [
    { client_info: { mobilesdk_app_id: "other", android_client_info: { package_name: "com.other.app" } } },
    { client_info: { mobilesdk_app_id: "test-app", android_client_info: { package_name: appId } } },
  ],
};

describe("Android build configuration", () => {
  const toolchain = { nodeVersion: "22.23.5", javaVersion: 21, sdk36Available: true };
  test("Capacitor 8 requires Node 22 rather than the old Node 20 instruction", () => {
    expect(() => validateAndroidToolchain(toolchain)).not.toThrow();
    expect(() => validateAndroidToolchain({ ...toolchain, nodeVersion: "20.0.0" })).toThrow();
  });
  test("Android compilation uses JDK 21 rather than the old JDK 17 instruction", () => {
    expect(() => validateAndroidToolchain({ ...toolchain, javaVersion: 17 })).toThrow();
  });
  test("Android SDK 36 must be installed before compiling", () => {
    expect(() => validateAndroidToolchain({ ...toolchain, sdk36Available: false })).toThrow();
  });
  test("reads the standard Firebase nesting and selects the matching Android package, not the first client", () => {
    expect(selectFirebaseAndroidClient(firebase, appId)).toEqual({ projectId: "test-project", packageName: appId, appId: "test-app" });
  });
  test("rejects a file belonging to another Android package", () => {
    expect(() => selectFirebaseAndroidClient(firebase, "com.missing.app")).toThrow();
  });
  test("writes the GitHub secret as a real build input and validates the expected Firebase project", () => {
    const dir = mkdtempSync(join(tmpdir(), "karti-firebase-test-"));
    const path = join(dir, "firebase/google-services.json");
    try {
      provisionFirebaseConfig(path, appId, { GOOGLE_SERVICES_JSON: JSON.stringify(firebase), FIREBASE_PROJECT_ID: "test-project" });
      expect(JSON.parse(readFileSync(path, "utf8"))).toEqual(firebase);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
  test("a mismatched Firebase project cannot overwrite the build input", () => {
    const dir = mkdtempSync(join(tmpdir(), "karti-firebase-test-"));
    const path = join(dir, "google-services.json");
    try {
      expect(() => provisionFirebaseConfig(path, appId, { GOOGLE_SERVICES_JSON: JSON.stringify(firebase), FIREBASE_PROJECT_ID: "wrong-project" })).toThrow();
      expect(existsSync(path)).toBe(false);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
  test("a GitHub Firebase input cannot replace the approved Android app with a different Firebase project", () => {
    const dir = mkdtempSync(join(tmpdir(), "karti-firebase-test-"));
    const path = join(dir, "google-services.json");
    try {
      writeFileSync(path, JSON.stringify(firebase));
      const wrong = { ...firebase, project_info: { project_id: "different-project" } };
      expect(() => provisionFirebaseConfig(path, appId, { GOOGLE_SERVICES_JSON: JSON.stringify(wrong) })).toThrow();
      expect(JSON.parse(readFileSync(path, "utf8")).project_info.project_id).toBe("test-project");
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
  test("missing Firebase config blocks preparation rather than silently disabling push", () => {
    expect(() => provisionFirebaseConfig(join(tmpdir(), "karti-not-present/google-services.json"), appId, {})).toThrow();
  });
  test("App Links use the same configured HTTPS origin as the Android application", () => {
    expect(resolveAndroidAppUrl("https://example.org/auth", "https://fallback.org")).toBe("https://example.org");
    expect(() => resolveAndroidAppUrl("http://localhost:8080", "https://fallback.org")).toThrow();
  });
  test("preserves native signing and version configuration when no new version is requested", () => {
    const source = 'versionCode 2\nversionName "1.0.1"\nsigningConfig signingConfigs.release';
    expect(updateAndroidVersion(source)).toBe(source);
  });
  test("an explicit update version must increase while preserving the signing configuration", () => {
    const source = 'versionCode 2\nversionName "1.0.1"\nsigningConfig signingConfigs.release';
    const updated = updateAndroidVersion(source, "3", "1.0.2");
    expect(updated).toContain("versionCode 3");
    expect(updated).toContain('versionName "1.0.2"');
    expect(updated).toContain("signingConfig signingConfigs.release");
    expect(() => updateAndroidVersion(source, "2")).toThrow();
  });
  test("repeated Android preparation preserves native customizations and does not duplicate Gradle setup", () => {
    const root = fileURLToPath(new URL("../../", import.meta.url));
    const dir = mkdtempSync(join(tmpdir(), "karti-native-preservation-"));
    try {
      cpSync(join(root, "scripts"), join(dir, "scripts"), { recursive: true });
      for (const file of ["package.json", "capacitor.config.ts"]) cpSync(join(root, file), join(dir, file));
      mkdirSync(join(dir, "resources"));
      for (const file of ["icon.png", "splash.png", "android-offline.html"]) cpSync(join(root, "resources", file), join(dir, "resources", file));
      // Use a symlink rather than copying/installing dependencies in the fixture.
      const { symlinkSync } = require("node:fs");
      symlinkSync(join(root, "node_modules"), join(dir, "node_modules"), "junction");
      const env = {
        PATH: process.env['PATH'] ?? "",
        HOME: tmpdir(),
        GOOGLE_SERVICES_JSON: JSON.stringify(firebase),
        FIREBASE_PROJECT_ID: "test-project",
        VITE_APP_URL: "https://example.org",
      };
      const run = (extra = {}) => spawnSync("node", [join(dir, "scripts/build-android.mjs"), "--prepare-only"], { cwd: dir, env: { ...env, ...extra }, encoding: "utf8", timeout: 30000 });
      expect(run({ ANDROID_VERSION_CODE: "2" }).status).toBe(0);
      const sentinel = join(dir, "android/signing.local.properties");
      writeFileSync(sentinel, "keepExistingSigning=true");
      const gradle = join(dir, "android/build.gradle");
      const before = readFileSync(gradle, "utf8");
      expect(run().status).toBe(0);
      expect(readFileSync(sentinel, "utf8")).toBe("keepExistingSigning=true");
      expect(readFileSync(gradle, "utf8")).toBe(before);
      expect(readFileSync(join(dir, "android/app/build.gradle"), "utf8")).toContain("versionCode 2");
    } finally { rmSync(dir, { recursive: true, force: true }); }
  }, 60000);
});
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, copyFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const setup = fileURLToPath(new URL("./setup-android-firebase.mjs", import.meta.url));
const appPackage = "com.mofeed.karti";
function client(packageName, id = "1:123456:android:abcdef") {
  return { client_info: { mobilesdk_app_id: id, android_client_info: { package_name: packageName } } };
}
function fixture(t, clients, expectedProject = "") {
  const root = mkdtempSync(join(tmpdir(), "karti-firebase-test-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  function put(path, content) {
    const target = join(root, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
  }
  mkdirSync(join(root, "scripts"));
  copyFileSync(setup, join(root, "scripts/setup-android-firebase.mjs"));
  put("resources/firebase/google-services.json", JSON.stringify({
    project_info: { project_id: "fixture-project", project_number: "123456" }, client: clients,
  }));
  put("android/build.gradle", "buildscript { dependencies { classpath 'com.google.gms:google-services:4.4.2' } }");
  put("android/app/build.gradle", "android { defaultConfig { applicationId 'com.mofeed.karti' } }\ndependencies { }");
  put("android/app/src/main/AndroidManifest.xml", '<manifest><application><activity></activity></application></manifest>');
  const result = spawnSync(process.execPath, [join(root, "scripts/setup-android-firebase.mjs")], {
    encoding: "utf8", env: { ...process.env, FIREBASE_PROJECT_ID: expectedProject },
  });
  return { root, result, target: join(root, "android/app/google-services.json") };
}

test("selects the matching nested Android client, not the first client", (t) => {
  const { root, result, target } = fixture(t, [client("com.example.other"), client(appPackage)], "fixture-project");
  assert.equal(result.status, 0, result.stderr);
  assert.ok(existsSync(target));
  const manifest = readFileSync(join(root, "android/app/src/main/AndroidManifest.xml"), "utf8");
  assert.match(manifest, /POST_NOTIFICATIONS/);
  assert.match(manifest, /karti_requests/);
  const rootGradle = readFileSync(join(root, "android/build.gradle"), "utf8");
  assert.equal(rootGradle.split("com.google.gms:google-services:").length - 1, 1);
  const appGradle = readFileSync(join(root, "android/app/build.gradle"), "utf8");
  assert.ok(!appGradle.includes("com.google.firebase:firebase-messaging:"));
});
test("rejects a different package before copying the file", (t) => {
  const { result, target } = fixture(t, [client("com.example.other")]);
  assert.equal(result.status, 1);
  assert.equal(existsSync(target), false);
});
test("rejects a different expected Firebase project", (t) => {
  const { result, target } = fixture(t, [client(appPackage)], "wrong-project");
  assert.equal(result.status, 1);
  assert.equal(existsSync(target), false);
});
test("rejects a Firebase app ID with the wrong project number", (t) => {
  const { result, target } = fixture(t, [client(appPackage, "1:999999:android:abcdef")]);
  assert.equal(result.status, 1);
  assert.equal(existsSync(target), false);
});

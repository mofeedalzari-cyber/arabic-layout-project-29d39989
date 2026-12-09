import { describe, expect, test } from "bun:test";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const script = fileURLToPath(new URL("../../scripts/ensure-capacitor-contacts.mjs", import.meta.url));

describe("Android contact permissions", () => {
  test("preparation removes both contact permissions from merged manifests and preserves existing permissions", () => {
    const root = mkdtempSync(join(tmpdir(), "karti-contacts-"));
    const folder = join(root, "android/app/src/main");
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(root, "android/app/build.gradle"), 'applicationId "com.mofeed.karti"');
    const java = join(folder, "java/com/mofeed/karti");
    mkdirSync(java, { recursive: true });
    writeFileSync(join(java, "MainActivity.java"), "package com.mofeed.karti; import com.getcapacitor.BridgeActivity; public class MainActivity extends BridgeActivity {}");
    const path = join(folder, "AndroidManifest.xml");
    writeFileSync(path, '<manifest xmlns:android="http://schemas.android.com/apk/res/android"><uses-permission android:name="android.permission.INTERNET"/><uses-permission android:name="android.permission.WRITE_CONTACTS" /><application /></manifest>');
    try {
      for (let i = 0; i < 2; i++) {
        expect(spawnSync(process.execPath, [script], { cwd: root }).status).toBe(0);
      }
      const manifest = readFileSync(path, "utf8");
      expect(manifest.match(/android.permission.READ_CONTACTS/g)?.length).toBe(1);
      expect(manifest).toContain('android:name="android.permission.READ_CONTACTS" tools:node="remove"');
      expect(manifest).toContain('android:name="android.permission.WRITE_CONTACTS" tools:node="remove"');
      const plugin = readFileSync(join(java, "KartiContactPickerPlugin.java"), "utf8");
      expect(plugin).toContain("Intent.ACTION_PICK");
      expect(plugin).not.toContain("requestPermissions");
      expect(readFileSync(join(java, "MainActivity.java"), "utf8").match(/registerPlugin\(KartiContactPickerPlugin/g)?.length).toBe(1);
      expect(manifest).toContain('android:name="android.permission.INTERNET"');
    } finally { rmSync(root, { recursive: true, force: true }); }
  });

  test("invalid Android manifest blocks preparation rather than silently omitting permissions", () => {
    const root = mkdtempSync(join(tmpdir(), "karti-contacts-invalid-"));
    const folder = join(root, "android/app/src/main");
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, "AndroidManifest.xml"), "<manifest></manifest>");
    try {
      expect(spawnSync(process.execPath, [script], { cwd: root }).status).not.toBe(0);
    } finally { rmSync(root, { recursive: true, force: true }); }
  });

});
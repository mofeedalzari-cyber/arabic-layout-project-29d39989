import { describe, test } from "node:test";
import { deepEqual, equal, rejects, throws, doesNotThrow } from "node:assert/strict";
import { decryptBackupFile, encryptBackupFile, MAX_BACKUP_FILE_BYTES, validateBackupInput } from "./backup-encryption";

describe("encrypted opaque export files", () => {
  const passphrase = "test-only-strong-passphrase";
  const source = new TextEncoder().encode("isolated fixture: sales, accounts and binary export bytes\u0000");
  test("encrypted transport retains every byte and SHA-256 after decrypting", async () => {
    const packed = await encryptBackupFile(source, passphrase);
    const read = await decryptBackupFile(packed.text, passphrase);
    deepEqual(read.bytes, source);
    equal(read.sha256, packed.sha256);
    equal(read.originalSize, source.length);
    equal(packed.text.includes("isolated fixture"), false);
  });
  test("rejects an incorrect passphrase", async () => {
    const packed = await encryptBackupFile(source, passphrase);
    await rejects(decryptBackupFile(packed.text, "wrong-test-passphrase"));
  });
  test("rejects modified ciphertext", async () => {
    const packed = await encryptBackupFile(source, passphrase);
    const envelope = JSON.parse(packed.text) as { ciphertext: string };
    envelope.ciphertext = (envelope.ciphertext.startsWith("A") ? "B" : "A") + envelope.ciphertext.slice(1);
    await rejects(decryptBackupFile(JSON.stringify(envelope), passphrase));
  });
  test("authenticates the displayed packaging timestamp", async () => {
    const packed = await encryptBackupFile(source, passphrase);
    const envelope = JSON.parse(packed.text) as { packagedAt: string };
    envelope.packagedAt = "2000-01-01T00:00:00.000Z";
    await rejects(decryptBackupFile(JSON.stringify(envelope), passphrase));
  });
  test("never accepts network JSON as an encrypted full backup", async () => {
    await rejects(decryptBackupFile(JSON.stringify({ kind: "superadmin-network-backup", sales: [] }), passphrase));
  });
  test("bounds local processing and enforces a 12-character passphrase", () => {
    equal(MAX_BACKUP_FILE_BYTES, 50 * 1024 * 1024);
    throws(() => validateBackupInput(MAX_BACKUP_FILE_BYTES + 1, passphrase));
    throws(() => validateBackupInput(0, passphrase));
    throws(() => validateBackupInput(1, "12345678901"));
    doesNotThrow(() => validateBackupInput(1, "123456789012"));
  });
});
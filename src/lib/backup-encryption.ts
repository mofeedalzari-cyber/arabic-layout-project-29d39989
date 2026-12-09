export const MAX_BACKUP_FILE_BYTES = 50 * 1024 * 1024;
const ITERATIONS = 310_000;
const MAGIC = "karti-encrypted-file";
const encoder = new TextEncoder();

interface Envelope {
  format: typeof MAGIC;
  version: 1;
  packagedAt: string;
  salt: string;
  iv: string;
  ciphertext: string;
}

export interface VerifiedBackupFile {
  bytes: Uint8Array<ArrayBuffer>;
  sha256: string;
  packagedAt: string;
  originalSize: number;
}

function encode(bytes: Uint8Array): string {
  let text = "";
  for (let i = 0; i < bytes.length; i += 8192) {
    text += String.fromCharCode(...bytes.subarray(i, i + 8192));
  }
  return btoa(text);
}

function decode(text: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(text), (char) => char.charCodeAt(0));
}

export function validateBackupInput(size: number, passphrase: string): void {
  if (size < 1 || size > MAX_BACKUP_FILE_BYTES) throw new Error("اختر ملفًا غير فارغ لا يتجاوز 50 ميغابايت");
  if (passphrase.length < 12) throw new Error("كلمة التشفير يجب ألا تقل عن 12 حرفًا");
}

async function derive(passphrase: string, salt: Uint8Array<ArrayBuffer>) {
  const material = await crypto.subtle.importKey("raw", encoder.encode(passphrase), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: ITERATIONS, hash: "SHA-256" },
    material, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"],
  );
}

export async function hashBackupFile(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function associatedData(packagedAt: string): Uint8Array<ArrayBuffer> {
  return encoder.encode(`${MAGIC}:1:${packagedAt}`);
}

/** Encrypts opaque user-supplied bytes; does not claim to validate a database export. */
export async function encryptBackupFile(bytes: Uint8Array<ArrayBuffer>, passphrase: string) {
  validateBackupInput(bytes.length, passphrase);
  const packagedAt = new Date().toISOString();
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await derive(passphrase, salt);
  const sha256 = await hashBackupFile(bytes);
  const plaintext = encoder.encode(JSON.stringify({ bytes: encode(bytes), sha256, size: bytes.length }));
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: associatedData(packagedAt) }, key, plaintext,
  );
  const envelope: Envelope = { format: MAGIC, version: 1, packagedAt, salt: encode(salt), iv: encode(iv), ciphertext: encode(new Uint8Array(ciphertext)) };
  return { text: JSON.stringify(envelope), sha256, packagedAt };
}

export async function decryptBackupFile(text: string, passphrase: string): Promise<VerifiedBackupFile> {
  if (text.length > MAX_BACKUP_FILE_BYTES * 2) throw new Error("حجم الملف المشفر يتجاوز الحد المسموح");
  const parsed: unknown = JSON.parse(text);
  if (!parsed || typeof parsed !== "object") throw new Error("صيغة ملف غير مدعومة");
  const value = parsed as Record<string, unknown>;
  if (value['format'] !== MAGIC || value['version'] !== 1 ||
      typeof value['packagedAt'] !== "string" || !Number.isFinite(Date.parse(value['packagedAt'])) ||
      typeof value['salt'] !== "string" || typeof value['iv'] !== "string" || typeof value['ciphertext'] !== "string") {
    throw new Error("صيغة ملف غير مدعومة");
  }
  const salt = decode(value['salt']);
  const iv = decode(value['iv']);
  if (salt.length !== 16 || iv.length !== 12) throw new Error("بيانات التشفير غير سليمة");
  if (passphrase.length < 12) throw new Error("كلمة التشفير يجب ألا تقل عن 12 حرفًا");
  const key = await derive(passphrase, salt);
  let plaintext: ArrayBuffer;
  try {
    plaintext = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv, additionalData: associatedData(value['packagedAt']) }, key, decode(value['ciphertext']),
    );
  } catch {
    throw new Error("كلمة التشفير غير صحيحة أو الملف متضرر");
  }
  const content = JSON.parse(new TextDecoder().decode(plaintext)) as Record<string, unknown>;
  if (typeof content['bytes'] !== "string" || typeof content['sha256'] !== "string" || typeof content['size'] !== "number") throw new Error("محتوى الملف غير سليم");
  const bytes = decode(content['bytes']);
  validateBackupInput(bytes.length, passphrase);
  const sha256 = await hashBackupFile(bytes);
  if (bytes.length !== content['size'] || sha256 !== content['sha256']) throw new Error("فشل التحقق من سلامة الملف");
  return { bytes, sha256, originalSize: bytes.length, packagedAt: value['packagedAt'] };
}
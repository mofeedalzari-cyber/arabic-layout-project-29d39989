// Load the checked-in public configuration while preserving CI environment overrides.
import "dotenv/config";

// Prevent deployment of a frontend compiled without the production backend configuration.
const required = ["VITE_SUPABASE_URL", "VITE_SUPABASE_PUBLISHABLE_KEY"];
const missing = required.filter((name) => !process.env[name]?.trim());
if (missing.length) {
  console.error("Missing Cloudflare build variables: " + missing.join(", "));
  process.exit(1);
}
try {
  const url = new URL(process.env.VITE_SUPABASE_URL);
  if (url.protocol !== "https:") throw new Error();
} catch {
  console.error("VITE_SUPABASE_URL must be a valid HTTPS URL.");
  process.exit(1);
}
const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY.trim();
if (key.startsWith("sb_secret_")) {
  console.error("Use a Supabase publishable/anon key, not a secret key.");
  process.exit(1);
}
if (key.startsWith("eyJ")) {
  try {
    const claims = JSON.parse(Buffer.from(key.split(".")[1], "base64url").toString());
    if (claims.role !== "anon") throw new Error();
    const host = new URL(process.env.VITE_SUPABASE_URL).hostname;
    if (host.endsWith(".supabase.co") && claims.ref && host !== `${claims.ref}.supabase.co`) throw new Error();
  } catch {
    console.error("Supabase JWT key must have the anon role and match the configured project.");
    process.exit(1);
  }
} else if (!key.startsWith("sb_publishable_")) {
  console.error("Unrecognized Supabase publishable key format.");
  process.exit(1);
}
console.log("Cloudflare build configuration passed (values not logged).");

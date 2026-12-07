# External Cloudflare sign-in (staged repair)

Cloudflare has no exportable Lovable Cloud service role key. The existing local login remains in use if that key is present; otherwise the server calls the dedicated project Edge Function `karti-login` with the public API key and the credentials supplied for this login. No service credential is returned or committed.

**Deployment gate:** apply the included migration using a supported Lovable Cloud mechanism and deploy the Edge Function to the same existing project, then verify that the configured Lovable API origin exposes its Functions endpoint. This cannot be achieved by a GitHub commit alone. Do not merge/deploy the external frontend until the migration and endpoint are verified. Do not expose a generic privileged RPC proxy.

Acceptance tests (not yet executed): malformed request, unknown phone, incorrect password, repeated attempts/lockout including concurrent requests, anonymous direct guard calls rejected, correct credentials with wrong role rejected, successful agent/admin login with dedicated test accounts, fresh session hydration, Lovable/Cloudflare/Android login, no sensitive logging or caching. Review the existing guard's concurrency behavior before enabling production traffic. Rollback of the application is separate from database permissions; do not restore anonymous lock-reset access.

Other service-role callers in FCM, push and superadmin backup are not migrated by this login-only repair. They require dedicated authorized backend functions and independent testing. No production database rows or secrets were changed in preparing this patch.

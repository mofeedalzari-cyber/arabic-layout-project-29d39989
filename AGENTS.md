<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Network restores must verify the caller's admin role and owned network before calling any destructive RPC, so missing ownership cannot start a partial restore.
- Agents recreated during network restore bypass public signup checks only via the transaction-local `app.restore_agent` flag set inside `restore_create_agent`; signup metadata must never be trusted to skip those checks.
- Push-token persistence must check both the auth session and RPC errors; self-only FCM diagnostics use validate_only and never delete tokens or return credentials.
- Remove a device's token under its user's RLS session before local sign-out; retain tokens on generic provider payload/project errors.
- All push callers use shared delivery reporting; distinguish provider acceptance from actual device display and never repeat an already saved transaction on notification failure.
- Customer repayments use an explicit payment category and a locked, authorized RPC; legacy unclassified repayments remain included in the combined balance; classify them only when the customer has a single debt type, and show the rest as «سداد سابق» on customer cards.
- Android builds use scripts/build-android.mjs and its shared configuration helpers; preserve existing native projects and consume Firebase build inputs without logging credentials, so local and CI preparation enforce the same rules.
- Run contact permission preparation after every Capacitor sync via capacitor:sync:after and fail on invalid Android manifests, so direct Android Studio builds include the same permissions as the APK script.
- Server code must not use SUPABASE_SERVICE_ROLE_KEY: privileged steps go in SECURITY DEFINER RPCs that check auth.uid()/roles, called with the publishable key or the user session, so the app runs on Cloudflare, Render and VPS where that key is unavailable.
- Sign-in verifies password, lockout and role atomically in login_attempt; login_guard_* stay service-role only so no caller can clear a lockout.
- New Edge Functions are not created on this stack; the karti-login Edge Function from PR #2 was superseded by login_attempt.
mofeed
- App commissions were removed at the owner's request (UI and sales triggers dropped in 0016); old commission tables are kept read-only as history.
- Agent deletion uses delete_my_account; owner deletion uses authenticated password verification and explicit manual support review before ownership transfer, so no unattended destructive operation runs.
- Android contacts use a registered native ACTION_PICK plugin and remove both contact permissions from merged manifests; this limits access to the selected phone row.

- Release bundles use the shared Android builder with fail-closed certificate, manifest and ELF checks; manual CI requires a protected release environment and approved signing inputs.
- Remembered login data contains identifiers only and removes legacy credential objects before restoring safe values, so passwords never persist through this option.
- Native links accept only the active HTTPS origin and supported application paths; App Links use explicitly supplied Play app-signing certificate fingerprints, never guessed upload certificates.
- Full-backup management must gate capabilities with the authenticated superadmin role and keep native export/inventory/restore unavailable without a documented provider API; local file encryption proves byte integrity only, not database recoverability, and prevents misleading partial backups.
- Superadmin backup shortcuts use optional validated search parameters on the existing management route, so sidebar actions reopen the correct dialog without adding destructive operations or breaking existing navigation.
- Full-project deliveries flatten delivery-kit documentation and wrappers into a clean source archive, excluding secrets, obsolete data dumps and credential-seeding migrations; official exports and isolated acceptance remain separate so source delivery cannot be mistaken for a completed migration.

- [x] Separate customer added-amount repayments from sale repayments; preserve legacy entries and verify totals and actual repayment readback; temporary test entries removed.
- [ ] Make network reset financial-only with ownership checks.
- [ ] Update confirmation and verify financial reset preservation.
- [x] Audit FCM token registration and RLS; confirm existing Worker responds.
- [x] Fix token persistence and unsafe stale-token detection; six regression tests passed.
- [x] Validate FCM safely and report results without secrets (403 SENDER_ID_MISMATCH).
- [ ] Match Firebase sender to installed Android app (awaiting google-services.json and correct secure sender credential).
- [ ] Verify external Worker configuration (awaiting access to its owner's Cloudflare account; no deployment authorized).
- [ ] Confirm request/approval and closed-app delivery (awaiting matched Firebase configuration and user-selected Android device/account).
- [ ] Sweep all push callers and local/background paths; fix hidden failures and report coverage.

## APK readiness report fixes (current request only)
- [x] Fix and regression-test Firebase client selection and secure build-file provisioning.
- [x] Use the user's confirmed Android Firebase file from the attached ZIP for preparation verification, without changing the sending provider.
- [x] Synchronize npm lockfile and set Node 22 / JDK 21 / Android SDK 36 requirements.
- [x] Add an APK build command and GitHub workflow without deleting native customizations.
- [x] Verify preparation, dependency installation and Android compilation where tools allow; issue a revised readiness report (35 tests; native debug assembly and signature verified).
- [ ] Verify the production-signed installed update, live host and closed-app push (blocked on the existing signing key, deployment/GitHub access and a real Android device; outside code-only readiness verification).

## External hosting without the admin key
- [x] Sign-in (phone/username, password, account type, lockout incl. simultaneous attempts) via login_attempt; no admin key.
- [x] Notifications, stale-token cleanup and app-admin backup via authorized database functions.
- [ ] Confirm Cloudflare auto-deploy from GitHub main and re-test live sign-in (after the platform pushes this commit).
- [ ] Test network-manager and app-admin sign-in with real accounts (passwords only the owner has).

## Google Play release document (9 December 2026)
- [x] Remove remembered passwords and test legacy cleanup.
- [x] Replace Android contact permission with single-contact system picker; native device test remains blocked below.
- [x] Harden hosted WebView and native notification links/privacy.
- [x] Add fail-closed signed AAB builder, verification and manual release workflow.
- [x] Review deletion and privacy honestly without changing live records.
- [x] Audit backend access; verify public pages and preserve data (40 tests; record counts identical).
- [x] Prepare release checklist, store text and remaining owner/device requirements.
- [x] Add owner-initiated password verification and manual support request (user approved); no automatic transfer/deletion.
- [ ] Fix confirmed cross-network RPC authorization and review 19 deep-scan findings (blocked on confirmed full backup and isolated test data; no live migration permitted before backup).
- [ ] Complete account anonymization/all-session revocation and ownership transfer, test on disposable accounts only (blocked on confirmed backup, isolated accounts, successor consent and retention policy).
- [ ] Produce signed AAB and verify real merged manifest/16 KB/device/FCM (blocked on approved signing key/certificate, JDK/SDK and Android test device).
- [ ] Publish public pages/App Links and complete Play assets, review accounts, declarations and testing (blocked on approved production domain/certificate, isolated review accounts and owner Play access/approval).

## Superadmin full-backup management
- [x] Add a superadmin-only capability center with server-side role checks and honest native export/restore instructions.
- [x] Add local encrypted packaging/download and integrity verification for owner-supplied export files; never label packaging as verified database recoverability.
- [x] Test authorization policy, encryption and file verification without modifying live data (9 tests; browser crypto round trip and signed-out access verified).
- [ ] Verify the full tab and download flow under a real superadmin session (blocked: self sign-in has no matching account; no test accounts or roles created because live-data changes are prohibited).
- [ ] Connect native inventory, full export/restore, private remote retention, schedules and audit notifications (blocked: Lovable Cloud exposes these native controls only in its management UI, not an app API; no database writes authorized before verified backup).
- [ ] Test isolated Auth/database/Storage recovery and enable production restore (blocked: isolated destination, verified current backup and explicit owner approval; never run on production during development).

## External-backend migration package
- [x] Inventory application source, migrations, integrations and preliminary read-only database counts; active connection unchanged.
- [x] Build guarded Windows/Linux import and verification tools, Arabic instructions, rollback and future-backup design (21 safety tests passed; live service not connected).
- [x] Include migration tooling in the full-project source delivery instead of a separate migration ZIP; official data remains absent.
- [ ] Add the official current database/Auth export and separately supplied Storage files (blocked: owner must download and supply the official export and Storage files; no full dump through sandbox access).
- [ ] Verify imports, existing-password sign-in, isolation and financial totals on a new external project (blocked: owner-approved isolated destination and supplied complete export; no import authorized yet).

## Full-project source delivery (supersedes separate migration ZIP)
- [x] Prepare KARTI_FULL_PROJECT.zip source-only delivery with current source, dependency manifests/locks, assets, migration kit, installation/Android wrappers, and Arabic documentation; official data intentionally absent.
- [x] Inspect staged entries and exclude secrets/obsolete dumps/dependencies/build output; 48 targeted tests and shell syntax passed; archive CRC/checksums required before copying to Files.
- [ ] Include current official database/Auth export and actual Storage bytes, then validate external deployment and signed Android outputs (blocked: owner-supplied official export/Storage, isolated external target, signing inputs and native build toolchain; source-only fallback explicitly requested).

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
- [ ] Fix and regression-test Firebase client selection and secure build-file provisioning.
- [ ] Use the user's confirmed Android Firebase file from the attached ZIP for preparation verification, without changing the sending provider.
- [ ] Synchronize npm lockfile and set Node 22 / JDK 21 / Android SDK 36 requirements.
- [ ] Add an APK build command and GitHub workflow without deleting native customizations.
- [ ] Verify preparation, dependency installation and Android compilation where tools allow; issue a revised readiness report.

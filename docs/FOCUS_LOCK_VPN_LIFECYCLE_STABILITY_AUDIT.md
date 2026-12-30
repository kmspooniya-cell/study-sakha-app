# Focus Lock / VPN Lifecycle Stability Audit

## Scope

Repository audit of Focus Center, Focus Lock, the per-app VPN, native session persistence, AppState listeners, schedule alarms, and Android service recovery.

## Root causes discovered

### Repeated VPN ON/OFF

The VPN had several valid callers but no native command coordinator:

- `FocusLockScreen` synchronized VPN rules from a React effect whenever derived package lists changed.
- Explicit enable/disable and recovery actions also called the bridge.
- Normal schedule boundary handling could send service commands independently.
- Every `ACTION_START_OR_UPDATE` unconditionally closed and re-established the TUN interface.
- `syncBlockedPackages` reported `vpnRunning=true` before `VpnService.establish()` completed.
- Commands had no generation ordering, so stale stop/start requests could race with newer rules.

This produced unnecessary teardown/rebuild cycles and allowed stale lifecycle requests to affect the current state.

### Focus Center after screen lock

The native Focus Lock session is persisted in `FocusLockModule.SESSION_KEY`, and the timer session is persisted in the account-scoped AsyncStorage active-session key. The VPN service was a foreground service, but it had no persisted desired VPN configuration for service recreation and no screen-state reconciliation path. The UI/provider also relied on asynchronous restoration after activity/process recreation.

The fix keeps session ownership native and adds screen-state reconciliation without stopping or recreating the session from React navigation or component unmounts.

### Notifications despite VPN

The VPN uses `addAllowedApplication` for selected package UIDs and drains the TUN interface, so selected app traffic is routed to and dropped by the local blackhole. A WhatsApp notification alone does not prove WhatsApp traffic bypassed the VPN: previously delivered notifications and FCM delivery relayed through Google Play Services are separate from WhatsApp's own UID traffic. Google Play Services is intentionally not blocked because doing so would disrupt essential Android functionality.

## Changes made

- [FocusInternetVpnService.kt](../native/focus-lock/android/java/com/anonymous/agonpreview/vpn/FocusInternetVpnService.kt)
  - Added monotonic request IDs and stale-command rejection.
  - Made identical starts idempotent.
  - Added a protection state machine and structured lifecycle logs.
  - Added persisted desired VPN state for bounded service recreation recovery.
  - Added actual establishment timestamps and honest disconnected states.
  - Added TUN stream failure detection.
- [InternetProtectionModule.kt](../native/focus-lock/android/java/com/anonymous/agonpreview/vpn/InternetProtectionModule.kt)
  - Sends request IDs, trigger source, and active session ID.
  - No longer reports a not-yet-established service as running.
  - Exposes verified VPN/filtering status fields.
- [internetProtectionBridge.ts](../services/internetProtectionBridge.ts)
  - Carries the active Focus Session ID to native synchronization.
- [normalScheduleManager.kt](../native/focus-lock/android/java/com/anonymous/agonpreview/schedule/NormalScheduleManager.kt)
  - Uses the same request ordering and trigger metadata for boundary commands.
  - Does not issue a VPN stop when no schedule state has ever been persisted.
- [FocusLockScreenStateReceiver.kt](../native/focus-lock/android/java/com/anonymous/agonpreview/FocusLockScreenStateReceiver.kt)
  - Reconciles accessibility rules and persisted schedule-owned VPN state on screen on/off.
- [withFocusLock.js](../plugins/withFocusLock.js)
  - Copies/registers the screen-state receiver through Expo prebuild.
- [FocusLockProtectionSources.kt](../native/focus-lock/android/java/com/anonymous/agonpreview/FocusLockProtectionSources.kt)
  - Uses the generated schedule manager import correctly.
- [FocusLockModule.kt](../native/focus-lock/android/java/com/anonymous/agonpreview/FocusLockModule.kt)
  - Reports app-blocking/session integrity fields alongside the existing native status.

## Race conditions addressed

1. Same-rule VPN starts no longer tear down a healthy interface.
2. Older commands are ignored by request ID.
3. Explicit stop is idempotent.
4. Service recreation is bounded to three recovery attempts.
5. Protection state is not declared active before actual `establish()` success.
6. Screen lifecycle does not call the session stop path.

## Verification

- `git diff --check`: passed after the final test edits.
- Focused affected tests: 6 suites / 31 tests passed (`focusLockRealBlocking`, `focusLockP0Fixes`, `focusLockP1Fixes`, `focusLockNativeBridge`, `focusLockP3Hardening`, and `appManagementProfiles`) using `--forceExit`. Jest reports open handles, so forced exit was used after assertions completed.
- Full Jest, `pnpm exec jest --maxWorkers=2 --workerIdleMemoryLimit=512MB --silent --json`: completed with 114/127 suites and 693/712 tests passing; 13 suites / 19 tests failed. The result was captured in `/tmp/study-sakha-jest-final.json`. Failures were in `groupsHeaderAndSearchLayout`, `plannerSchedulingConsistency` (2), `focusExitAndGlobalLock`, `helpFeedbackSystem`, `stabilityFailureScenarios` (4), `studyPlannerHeader` (2), `groupChatFullscreenRedesign`, `unifiedStudyDataFlow` (3), `ssdsBatch3Screens`, `studySuiteTabletLayouts`, and `alarmAndSakhaProductionFixes`. `focusCompletionScreen` was a Jest worker SIGTERM, not an assertion failure. The full run preceded the updated daily-limit assertion below, so its total still counts that known stale failure.
- Isolated Focus Lock daily-limit test was updated to exercise the current preset + Save flow and unset via No Limit; its suite passes in the focused run. The Focus Lock readiness assertion was updated to account for the combined permission/uninstall readiness score (50% with all six mocked permission checks granted and zero uninstall layers; 17% with two of six checks and zero uninstall layers). This is an expectation correction, not a product-code change.
- `pnpm run lint` and direct `pnpm exec tsc --noEmit --pretty false` were both terminated with exit code 143 by the environment and produced no TypeScript diagnostics. TypeScript verification is therefore **incomplete**, not passed.
- `./gradlew :app:compileReleaseKotlin` was attempted, but Gradle stopped during project configuration because no Android SDK is configured (`ANDROID_HOME`/`ANDROID_SDK_ROOT` unset and `android/local.properties` absent). Expo resolved compile SDK 36, build tools 36.0.0, min SDK 24, target SDK 36, Kotlin 2.1.20. No Kotlin source compilation occurred. To run it on a configured machine, install Android platform 36/build-tools 36.0.0, set `ANDROID_HOME` and `ANDROID_SDK_ROOT` to the SDK directory, write `sdk.dir=<absolute Android SDK path>` to `android/local.properties`, then run `cd android && ./gradlew :app:compileReleaseKotlin`.
- `focusCompletionScreen.test.tsx` was also run by itself and the process was terminated with exit code 143. The suite was consequently not verified as passing; this appears to be an environment/process termination, not an assertion result.
- Physical device verification: not performed.

## Post-implementation verification findings

### Verified in source

- VPN command IDs are produced by one `AtomicLong`, advanced against `SystemClock.elapsedRealtimeNanos()`. The service ignores lower IDs; same-ID duplicate commands are harmless because start/stop paths are idempotent.
- Healthy starts with the same effective package set skip TUN teardown/re-establishment. Only packages successfully added with `addAllowedApplication` are reported as active.
- A stop carrying a non-current session ID is ignored. Stop uses `stopSelfResult(startId)` so an older stop does not stop a service with a newer start request.
- Desired enabled state, package set and session ID are persisted before establishment. `PROTECTED` is reached only after a non-null TUN descriptor is established. App-blocking and VPN status remain distinct.
- A tunnel-generation token prevents an old drain thread from treating a replacement tunnel as failed after a rebuild.
- Service recreation is bounded to three `START_STICKY` recovery attempts. This is not an exponential-backoff retry controller: failed in-service establishment becomes compromised and can require a later system recreation or user retry. This remains a recovery limitation.
- Native Focus Lock session JSON is synchronously persisted by `FocusLockModule`; it is not the same owner as the React Focus Center session ID passed to the VPN. Device/process recreation and exact timer continuity still need real-device verification.
- Screen-state reconciliation now uses one runtime-registered receiver owned by `FocusLockAccessibilityService`; registration is guarded and removed on unbind/destroy. SCREEN_OFF only logs, while SCREEN_ON refreshes app rules and schedule-owned VPN rules. It does not stop a session.
- The manifest declaration was removed from the Expo config plugin and local generated manifest. Android documents SCREEN_ON/OFF as runtime-registration-only broadcasts: [Intent API reference](https://developer.android.com/reference/android/content/Intent#ACTION_SCREEN_ON).
- The plugin remains the source of truth for generated Kotlin; the local generated accessibility service, receiver, VPN service and manifest were synchronized for this audit.

### Remaining implementation risks

- Recovery is bounded but not exponential-backoff based and does not independently retry three times after every in-service establishment failure; manual/system retry can be required.
- Persisted schedule JSON carries a Focus Mode boolean and package snapshot from JS. If a Focus Center session ends while JS is fully stopped, native schedule state can remain stale until a later JS sync/reconciliation. Session-completion behavior needs device validation and may need an authoritative native session reconciliation path.
- `networkFilteringReady` proves successful local TUN establishment and at least one valid selected app, not an end-to-end packet-level probe. Packet-level Wi-Fi/mobile and IPv4/IPv6 behavior cannot be certified by Jest.
- The full Jest run has unrelated remaining failures as listed above. The Focus Lock lifecycle/readiness/app-management suites were rerun and passed, but the complete suite is not green.
- Release Kotlin compilation and all screen-lock/OEM/background scenarios remain unverified on hardware.

## Remaining limitations

- A normal third-party Android app cannot prevent a user or OEM from revoking VPN authorization or force-stopping the app.
- ColorOS auto-launch, battery, and background restrictions still require user-approved device settings where applicable.
- Notification delivery through Google Play Services cannot be equated with unrestricted WhatsApp traffic, and Google Play Services is not blocked.
- Wi-Fi/mobile handoff, OEM process killing, VPN revocation, and five-minute screen-lock tests require a physical Android device.

## Final verdict

**NOT READY** — lifecycle code and the focused affected assertions are source/test verified, but the complete Jest suite has 13 failing suites (including one worker termination), TypeScript checks are terminated by the environment, Kotlin compilation is blocked by the missing SDK, recovery is bounded but not exponential-backoff based, and physical Android verification has not occurred.

# Study Sakha: Post-Update APK Startup Crash Audit

**Audit date:** 2026-12-19  
**Verdict:** The reported APK crash is **not confirmed fixed**. Available evidence does not establish its exact root cause; a real-device crash trace and Android release build were unavailable.

## 1. Root cause and evidence

No `FATAL EXCEPTION`, `AndroidRuntime`, `ReactNativeJS`, Hermes, or native crash trace was available. `adb` and an emulator are not installed, and no APK was present in the workspace. The Android Gradle build could not reach compilation because no Android SDK is configured. Therefore, attributing the reported force-close to Focus Lock, Alarm, persisted data, or another component would be speculation.

Static inspection did find an actionable startup resilience defect: after authentication, [App.tsx](../App.tsx) started notification channel setup, push-token registration, and pending native-alarm checks without consistently handling rejected promises. Group-invite writes and deletes were also fire-and-forget. A failure from these optional integrations could reach React Native's unhandled-rejection policy. This is a plausible failure path, **not evidence that it caused the reported APK crash**.

## 2. Startup pipeline reviewed

1. **Android entry:** The generated `MainActivity` registers the splash screen and delegates to React Native; `MainApplication` loads React Native through Expo and manually registers the Focus Lock and Alarm packages. The project enables Hermes and New Architecture.
2. **JS bootstrap:** [index.ts](../index.ts) registers `AppBootstrap`, awaits the Skia initializer, and catches module import/bootstrap failures. A React error boundary reports render errors.
3. **Providers:** [App.tsx](../App.tsx) mounts `GestureHandlerRootView`, `SafeAreaProvider`, `StoreProvider`, the theme providers, `FocusSessionProvider`, then navigation.
4. **Persisted state:** [store.tsx](../lib/store.tsx) uses a reducer and account-scoped `sakha-store-v1` storage. Recovery parses and normalizes persisted state; malformed state is logged and shown as a recoverable hydration error. The inspected path does not clear the stored value, and `storageReady` remains false so the persistence effect does not overwrite it.
5. **Theme and navigation:** Theme values derive from hydrated store settings. Navigation waits for auth and store hydration before showing sign-in or the dashboard.
6. **Supabase auth:** [supabase.ts](../lib/supabase.ts) configures persisted sessions. Store restoration catches session retrieval/verification failures and routes them into signed-out or transient auth state rather than throwing from render.
7. **Notifications, links, and alarms:** Navigation reads notification state, pending invite storage, and the native pending-alarm state. Rejected calls in these startup-side effects were the confirmed code risk addressed below.
8. **Focus Lock and Alarm:** [withFocusLock.js](../plugins/withFocusLock.js) and [withAlarmEngine.js](../plugins/withAlarmEngine.js) register the native packages, services, and update/boot receivers. Their update receivers rebase/reschedule saved sessions and alarms. No native startup exception was reproduced.
9. **Manifest/config:** The inspected generated manifest contains the expected app entry, custom services/receivers, and declared alarm/notification/focus permissions. This was not verified against a completed Gradle manifest merge or an installed APK.

## 3. Recent-change audit

The latest commit (`8a9d09c`, 2026-12-19) changed Focus Lock native service/module behavior and related UI/types. A recent Alarm Engine change (`a57b73a`, 2026-12-18) added ringtone handling. No crash log or runnable release build connects either change to the reported startup failure. The app ID remains `com.anonymous.agonpreview` in the inspected configuration; the actual installed APK's application ID, version code, signing certificate, and build provenance could not be checked.

## 4. Changes made

- Added logged rejection handling for notification channel setup, push-token registration, pending native-alarm reads, and native alarm listener registration in [App.tsx](../App.tsx).
- Added logged rejection handling for pending group-invite writes/deletes in [App.tsx](../App.tsx).
- Moved the notification permission request inside `registerDevicePushToken`'s existing error-to-result boundary in [notificationService.ts](../lib/notifications/notificationService.ts). A native permission API failure now returns `{ ok: false, reason }` rather than rejecting before that boundary.
- Added a regression test for permission API rejection in [notifications.test.tsx](../test/notifications.test.tsx).

These changes preserve the notification, alarm, and invite features; no stored application data is cleared or migrated by this patch. They harden known failure paths but do not establish or prove the reported crash's cause.

## 5. Verification results

| Check | Result |
|---|---|
| Android JS production bundle (`expo export --platform android`) | Passed; 4,319 modules bundled to an 11 MB Hermes bundle. This is not an APK or startup smoke test. |
| Focused persistence, notification, alarm, and Focus Lock tests | Passed: 6 suites, 17 tests in the second-stage rerun. The earlier focused run passed 6 suites, 29 tests. |
| Notification regression test | Passed, including a rejected native permission API case. |
| Expo dependency compatibility (`expo install --check`) and config resolution | Passed. Installed versions: Expo 57.0.34, React Native 0.86.3, React 19.2.3. |
| Full TypeScript check (`pnpm run lint`) | Failed with 207 diagnostics across 18 files (10 production, 197 test); this exactly matches the saved pre-change baseline (0 introduced, 0 resolved). |
| Project Expo ESLint (`pnpm exec expo lint`) | Failed with 98 errors and 7 warnings, unchanged from baseline. Errors are in `FocusSessionSetupModal.tsx`, `HomepageStudyOrbit.tsx`, and `GroupSettingsContext.tsx`; changed startup files have no errors. Targeted lint on changed files has 0 errors and 2 warnings. |
| Explicit root ESLint (`pnpm exec eslint --format json .`) | Broader than Expo's default lint scope; found 399 errors and 740 warnings across 146 files, including `.agents` assets and fixtures. No errors are in the changed startup files. |
| Full Jest suite (bounded-memory, in-band run) | Not clean: 20/106 suites failed, 86 passed; 36/564 tests failed, 528 passed, in 184 seconds. A worker received SIGTERM; Jest still emitted a complete summary. |
| Release configuration validation | Failed because `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and `EXPO_PUBLIC_API_BASE_URL` were unavailable in this environment. |
| Android Gradle release build | Blocked before Kotlin compilation, manifest merge, or R8: Gradle reports that Android SDK location is missing (`ANDROID_HOME`/`sdk.dir`). |
| Device Logcat, APK install/update, fresh-install, upgrade, dashboard, navigation, auth restore, Focus Lock/Alarm smoke tests | Not run: no `adb`, emulator, Android SDK, or APK available. |
| Expo Doctor | Not available as an installed command. |

## 6. Second-stage native and release-only review

- The generated `MainApplication` uses Expo's `ExpoReactHostFactory`, manually registers `FocusLockPackage` and `AlarmEnginePackage`, sets the React Native release level, loads React Native, and dispatches Expo application lifecycle callbacks. `MainActivity` uses the generated Expo splash-screen and React Native delegate. No unconditional startup exception was apparent in these entry points.
- The package constructors create their native modules when React Native instantiates the package list. The Focus Lock module's constructor is limited to module/preferences setup; the Alarm Engine module constructs its mission-engine wrapper, a main-thread `Handler`, and an activity listener. Neither module constructor visibly starts a sensor mission, alarm playback, or a permission flow. This is static inspection only, not a native startup test.
- Focus Lock and Alarm boot/update receivers are event-driven recovery paths, not ordinary activity-launch hooks; both include `MY_PACKAGE_REPLACED`, so they do run during an APK upgrade. Their inspected JSON parsing/recovery paths contain guards, but the receiver entry points do not catch every unexpected exception from preference or platform calls. This is an unverified update-specific risk, not evidence that either receiver caused this crash.
- Hermes and New Architecture are enabled in the generated Android Gradle configuration. Gradle configuration reported minSdk 24, compileSdk/targetSdk 36, Build Tools 36.0.0, NDK 27.1.12297006, and Kotlin 2.1.20. The Expo dependency check passes for the installed SDK/RN versions. The EAS APK profiles explicitly enable minification, resource shrinking, and bundle compression; because the build never reached Android compilation, merged manifests, Kotlin compatibility, Hermes packaging, R8 output, and release-only behavior remain unverified.
- React Native's consumer ProGuard rules retain `NativeModule` implementations, which reduces concern about R8 stripping custom modules; only a minified release build can validate the final merged rules and runtime behavior.
- `app.json` fixes the application ID but does not declare `android.versionCode`; the generated local Gradle file defaults to version code 1. EAS profiles use remote credentials, but the actual built APK's version code and signing certificate are unavailable. Verify both on the old and new APKs before an upgrade test or release.
- The generated `android/` files are not the permanent source of truth; Focus Lock registration and manifest declarations are maintained by the config plugin. No change was made to disable either native feature.

## 7. Diagnostic classification

The saved TypeScript baseline and the current `pnpm run lint` output each contain 207 diagnostics: 86 `TS2304`, 68 `TS2708`, 22 `TS2593`, 13 `TS2322`, and the remainder in seven other codes. Diagnostics are concentrated in existing test files (197) and are unchanged from baseline; none was introduced by the startup hardening.

The project-prescribed Expo lint result is likewise unchanged at 98 errors and 7 warnings. Its 98 errors are concentrated in React Hooks diagnostics (`react-hooks/refs` 81, `react-hooks/static-components` 9, plus 8 other errors) across three untouched files. The explicit `eslint .` run scans additional hidden skill assets, scripts, fixtures, and tests; its larger 399/740 count is not comparable to Expo's narrower default lint scope. The three startup files have no lint errors; two existing warnings remain in the targeted run.

The controlled full Jest command was `NODE_OPTIONS=--max-old-space-size=1536 pnpm exec jest --runInBand --logHeapUsage --workerIdleMemoryLimit=768MB`. It is not clean: failures include focus, planner, group, UI, and static assertion suites, all in untouched test files. No clean pre-change full-suite run is available to establish which failures predated this task. The six focused persistence/notification/alarm/Focus Lock suites passed (17 tests).

## 8. Device reproduction and data-preserving upgrade procedure

Use the affected device and the exact old and updated APKs. Do not clear application data or uninstall the old APK during the upgrade test.

1. Record device and APK provenance:

   ```sh
   adb devices -l
   adb shell getprop ro.build.version.release
   adb shell getprop ro.build.version.sdk
   adb shell getprop ro.product.manufacturer
   adb shell getprop ro.product.model
   sha256sum old.apk updated.apk
   apksigner verify --print-certs old.apk
   apksigner verify --print-certs updated.apk
   ```

   Confirm both APKs use the same application ID and signing certificate, and that the update has an acceptable version code.

2. Capture process-start logs in one terminal:

   ```sh
   adb logcat -c
   adb logcat -v threadtime -b all > post-update-startup.log
   ```

3. In a second terminal, launch the installed app and wait for the failure or dashboard:

   ```sh
   adb shell am force-stop com.anonymous.agonpreview
   adb shell monkey -p com.anonymous.agonpreview 1
   ```

   Stop log capture with Ctrl-C after the app closes or remains usable. Search the resulting file:

   ```sh
   grep -nE 'FATAL EXCEPTION|AndroidRuntime|ReactNativeJS|Hermes|SIGABRT|libc|com\.anonymous\.agonpreview' post-update-startup.log
   ```

4. For upgrade reproduction, install and launch the old APK, retain its app data, start Logcat capture before installing the updated APK with `adb install -r updated.apk`, then launch the app while capture continues. This also captures the `MY_PACKAGE_REPLACED` receiver. Do not use `pm clear` or uninstall on the affected device.
5. Test a fresh install separately on a disposable device or emulator. Verify dashboard, navigation, auth restoration, existing local data on upgrade, Focus Lock, and Alarm. Redact tokens and personal data before sharing logs.

## 9. Remaining evidence needed

To establish the exact production root cause and validate an upgrade-safe release, collect the affected device's Android version/manufacturer, the old and new APKs (or build IDs and hashes), install/update method, and `adb logcat` captured from process start through the force-close. Then build the release APK with the intended EAS environment and signing credentials and test it over the affected prior version without clearing app data, plus a clean install.

## 10. Release readiness

**Not release-ready based on this audit.** The reported crash remains unconfirmed; there is no device trace, no Android release build, and no upgrade or fresh-install smoke test. The focused tests and JS bundle pass, but repository-wide TypeScript, lint, and Jest checks are not clean. Do not distribute a new APK as a confirmed permanent fix until the release build and the data-preserving device procedure above pass.

## 11. Third-stage in-place-update investigation

This follow-up prioritized the confirmed `adb install -r` upgrade scenario. It did not have the old or new production APK, an Android device/emulator, `adb`, or Logcat, so it cannot identify the device's actual crash.

### Package replacement and APK compatibility

- The generated manifest and both config plugins declare package-replacement recovery for Focus Lock and Alarm. Their receivers execute from Android broadcast delivery and do not require React Native initialization.
- Static review found that the receiver entry points do not have a complete outer exception boundary around every preference/platform operation. No receiver exception or failing recovery path was reproduced, so no broad catch or speculative native change was added.
- The inspected local Expo config still resolves to `com.anonymous.agonpreview`, with `allowBackup: false` and `SYSTEM_ALERT_WINDOW` blocked. The local generated manifest is not proof of the manifest in the released APK.
- The APKs' application IDs, version codes/names, signing-certificate fingerprints, and native package contents could not be compared. The old/new APK files and device are required for that verification.
- A locally generated Focus Lock Kotlin copy differs from the config-plugin source in one allowlist validation condition; the difference affects session validation, not ordinary app startup. It does not establish which source was packaged in either APK.

### Persisted data compatibility review

- `sakha-store-v1` remains user-scoped. Existing legacy import and planner normalization/recovery paths are present; failed hydration is logged without clearing the original stored snapshot.
- Theme mode validates stored enum values. Planner persistence uses its existing versioned migration and quarantines invalid records rather than discarding valid siblings.
- Older Focus Session records without the optional `pomodoro` property remain accepted. Focus Lock snapshot parsing is guarded; Alarm snapshots tolerate invalid JSON and the newer `soundUri` field remains optional. Notification preferences normalize/default malformed values.
- Supabase session restoration handles lookup/verification failures through the existing auth recovery path.
- No confirmed required-field/type change that would invalidate prior-version persisted records was found in the reviewed recent changes. The device's actual old data and old/new APK schemas remain unavailable, so compatibility is not proven on-device.

### Additional startup failure path found and contained

The authenticated account-sync effect in [store.tsx](../lib/store.tsx) discarded `AccountSyncEngine.start()`'s promise. `start()` performs `getDeviceId()` and `readSyncQueue()` AsyncStorage operations before its internal `try` block. If either storage operation rejects, the promise could become an unhandled rejection even though account sync is optional and the rest of the app has already hydrated. This is a confirmed code-path defect, but there is no evidence that it caused the reported production crash or that the affected device experienced an AsyncStorage failure.

The provider now logs that initialization failure, reports sync as offline, and stops the failed engine. It does not clear or rewrite the user's app snapshot, and does not disable account sync in normal operation. A regression test in [store.persistence.test.tsx](../test/store.persistence.test.tsx) simulates a failed sync device-ID read and verifies that the user's stored note remains hydrated while sync reports offline.

### Current verification

| Check | Result |
|---|---|
| Focused persistence regression | Passed: `test/store.persistence.test.tsx`, 4 tests, including the new optional-sync storage-failure case. |
| TypeScript (`pnpm run lint`) | Failed with the same 207 diagnostics as the saved baseline; no diagnostic points to `lib/store.tsx` or `test/store.persistence.test.tsx`. |
| Project ESLint (`pnpm exec expo lint`) | Still fails on the previously reported repository issues. Targeted ESLint on the changed files reports existing `store.tsx` React Hooks errors and an existing test import warning; no new finding points to the added catch/test logic. |
| Expo config resolution | Passed; public config resolves with SDK 57 and package `com.anonymous.agonpreview`. |
| Complete Jest suite | Not clean and not fully completed. `pnpm run test:ci` and a monolithic capped-heap run ended in JavaScript heap OOM. A 1.5 GB, four-file-batch run completed 104 files: 85 suites passed and 19 failed (527 tests passed, 36 failed). `authValidation.test.tsx` passed separately (2 tests). `focusCompletionScreen.test.tsx` still OOMed when isolated. Thus 105 of 106 suites completed; the full suite result is incomplete. Failures are in existing suites, but no matching clean pre-change full-suite run is available to classify every failure definitively. |
| Android release build | Blocked during Gradle configuration because no Android SDK/`ANDROID_HOME` or `sdk.dir` is available. Kotlin compilation, manifest merge, Hermes/R8 packaging, and APK output were not reached. |
| ADB/device/upgrade test | Not run: `adb` and APKs are unavailable. No old-data-preserving install or startup Logcat was captured. |

### Updated conclusion

The account-sync unhandled rejection is fixed as an app-resilience issue, not established as the APK crash cause. No confirmed upgrade-schema defect or native receiver failure was found from repository evidence. The reported crash remains unconfirmed, the focused and partial suite results do not prove Android startup, and a new APK is **not safe to distribute as a verified fix** until a release build launches over the previous signed APK with existing data preserved and startup Logcat shows no fatal exception.

# Focus Lock SSDS Migration and Accessibility Reliability

## 1. Initial UI and native inventory

- `screens/FocusLockScreen.tsx` contains the Focus Lock dashboard and its Modes, App Selection, Strict Mode, Analytics, Content, and Settings screens. Before this change, the screen mixed custom layout primitives with SSDS controls and exposed permission state alongside blocking state.
- `screens/SettingsScreen.tsx` also exposes Focus Lock permission/service status.
- Native implementation is under `native/focus-lock/android/`, with service registration and Android resources supplied by `plugins/withFocusLock.js`.
- The service metadata in `native/focus-lock/android/res/xml/focus_lock_service.xml` requests window-state/windows-changed events and does not request window-content retrieval.
- The config plugin declares `.FocusLockAccessibilityService` with `BIND_ACCESSIBILITY_SERVICE`, its required intent filter, and XML metadata. Its manifest helper avoids duplicate service entries.
- `docs/STUDY_SAKHA_STABILITY_AUDIT.md`, prior Focus Lock audit reports, and the referenced screenshot were not present in the workspace.
- The worktree contained unrelated pre-existing alarm and homepage changes; they were not modified as part of this Focus Lock work.

## 2. SSDS components and theme

The Focus Lock screens now use the existing Study Sakha SSDS header, card, surface, list, text, button, icon-button, badge, switch, segmented-control, search, and text-input components. Dashboard, analytics, strict-mode, content-filter, and settings panels use SSDS cards; status and warning states use semantic badge/card variants.

Theme values continue to come from the existing StoreProvider/theme bridge. No new ThemeProvider or theme persistence was added. Existing custom accent, light, dark, and system theme behavior remains owned by the current theme implementation.

The shared SSDS `Switch`, `TextInput`, and `ScreenHeader` were adjusted narrowly for accessible labels, explicit keyboard-type support, compatible back handlers, and safe operation without a safe-area provider.

## 3. Files changed

- `screens/FocusLockScreen.tsx`
- `screens/SettingsScreen.tsx`
- `lib/focusLockNative.ts`
- `lib/focusLockHealth.ts` (new pure service-state classifier)
- `native/focus-lock/android/java/com/anonymous/agonpreview/FocusLockAccessibilityService.kt`
- `native/focus-lock/android/java/com/anonymous/agonpreview/FocusLockModule.kt`
- `study-sakha-design-system-native/src/components/forms/Switch.tsx`
- `study-sakha-design-system-native/src/components/forms/TextInput.tsx`
- `study-sakha-design-system-native/src/components/layout/ScreenHeader.tsx`
- `test/focusLockServiceHealth.test.tsx` (new)
- `test/focusLockRealBlocking.test.tsx`
- `test/ssdsInteractiveComponents.test.tsx`

The plugin declaration and accessibility XML were inspected and did not need changes.

## 4. Accessibility Service root-cause finding

**The reported repeated Android disablement is not confirmed or reproduced.** No Android device/emulator, `adb`, generated `android/` project, system log, or crash trace was available. Therefore there is no evidence that Android or an OEM actually disabled the service, nor evidence identifying a device-specific cause.

A confirmed application-side status defect was found: the native service exposed its singleton as running before its preference/cache initialization had completed, and initialization exceptions were not represented as a distinct service state. That could lead the app to report protection as operational when the service was not ready. It does not prove that this defect caused Android to switch the service off.

The Android service declaration and XML metadata appear structurally correct in the source plugin/resources. The generated manifest could not be inspected because there is no generated `android/` directory.

## 5. Evidence and diagnostics

- Native status now distinguishes Android's enabled-service permission state from the service's own lifecycle connection state.
- Lifecycle states include disconnected, initializing, connected, and initialization failed. Status is not inferred from a stored Focus Lock preference.
- Initialization failure and lifecycle transitions produce bounded Android log messages. The initialization log records the exception class rather than user content or app-usage details.
- `onInterrupt`, `onUnbind`, and `onDestroy` report lifecycle transitions; cleanup is guarded and service references are cleared when the instance disconnects.
- No device logs or crash traces were available to determine whether the user report corresponds to permission revocation, disconnection, process death, an initialization error, or OEM background policy.

## 6. Native changes implemented

- Complete preference/cache initialization before publishing the service instance as connected.
- On initialization failure, clean up a registered preference listener, clear the service instance, publish `initialization_failed`, and log a non-content diagnostic.
- Report disconnected state on unbind/destroy and remove service callbacks/executor work during destruction.
- Require the actual Accessibility permission and a connected service before enabling manual protection.
- Keep existing AccessibilityService blocking, alarms, session timing, usage tracking, SharedPreferences, and intervention UI architecture. No polling-based replacement or hidden Android API was added.

These are confirmed source-level reliability/status fixes. They are **not** a verified fix for Android disabling the service.

## 7. Permission detection and recovery UI

The service-health screen reads current native status and distinguishes:

- Permission not granted.
- Permission granted while the service is initializing.
- Permission granted and connected.
- Permission granted but disconnected.
- Initialization failed.
- Unknown/unavailable status when Android cannot be queried.

Usage Access, exact alarm, notification, DND, and battery-optimization status continue to use native checks. Recheck is explicit, and status is refreshed when the app returns to the foreground. The UI shows the last successful verification time when available and surfaces read/settings-action errors rather than treating failures as success.

Recovery actions open the appropriate Android settings. API-dependent restricted-settings guidance and manufacturer-specific background guidance are conditional; OEM advice is labeled as guidance, not a detected restriction. Android does not expose a universal API for OEM auto-start/background controls.

## 8. Functionality preservation checklist

- [x] Existing Focus Lock dashboard and sub-screen actions retained.
- [x] Blocking sources, rules, app selection, schedules, usage tracking, emergency access, and intervention behavior retained.
- [x] Existing native bridge methods, session identifiers, persistence schemas, and StoreProvider integration retained.
- [x] Enabling manual protection now requires live permission and connection state; no stored preference is treated as proof of enforcement.
- [x] No code attempts to silently grant or re-enable Accessibility permission.
- [x] No continuous status polling or replacement blocking implementation added.

## 9. Test and build results

Baseline recorded before implementation:

- Full Jest: 76 passing suites, 10 failing suites; 444 passing tests and 18 failing tests.

Latest Focus Lock/SSDS regression run after the UI changes:

- `pnpm exec jest --runInBand` over nine Focus Lock suites plus `ssdsInteractiveComponents.test.tsx`: **10 suites passed, 37 tests passed**.
- `git diff --check`: passed.
- `pnpm run build:web`: passed during implementation.

Workspace checks:

- `pnpm run lint` (TypeScript): failed on existing workspace type errors, including `DirectChatView`, `focusSession`, `ssdsThemeBridge`, `NoteEditorScreen`, `SignInScreen`, and `TestResultScreen`. No Focus Lock health classifier or screen errors were identified in that run.
- ESLint on changed files: one existing `react-hooks/set-state-in-effect` error at the Focus Lock user-hydration effect, plus unused-symbol and test-style warnings. The native Kotlin files are not covered by the repository ESLint configuration.
- Full `pnpm run test:ci` after implementation: 78 suites passed and 9 failed (450 passing tests, 15 failing tests). The nine failing suites—`focusSettingsSheet`, `focusImprovements`, `ssdsBatch3Screens`, `navigationLayoutFixes`, `helpFeedbackSystem`, `stabilityFailureScenarios`, `unifiedStudyDataFlow`, `fourFixesRegression`, and `studyPlannerFilters`—also failed at baseline. Jest remained alive after reporting due to open handles and was stopped.

## 10. Android versions and devices tested

No Android version or physical device/emulator was tested. `adb` and the generated Android project were unavailable in this environment. No claim is made that the repeated-disable scenario has been reproduced or fixed.

## 11. Platform and OEM limitations

- Ordinary applications cannot silently re-enable an Accessibility Service after the user, Android, or an OEM disables it. The recovery path must be user-authorized Android Settings.
- Battery-optimization exemptions do not guarantee Accessibility Service persistence.
- OEM background/auto-start settings vary and are not uniformly queryable. Guidance is conditional and is not presented as proof of a detected restriction.

## 12. Unverified scenarios and remaining work

The following require an Android device/emulator and logs: enable/revoke/regrant, service reconnect, process death/recreation, app background/foreground, device lock/unlock, reboot, active blocking of a selected app, and relevant OEM restrictions. Native Kotlin compilation, generated-manifest validation, crash behavior, and physical visual rendering were not verified.

The workspace did not include the requested screenshot or prior stability-audit report, so the visual migration was checked against the existing SSDS source/components rather than that reference image.

## 13. Final verdict

**NOT READY**

The SSDS migration and source-level status/lifecycle fixes are implemented and focused regression tests pass. The reported repeated Accessibility Service disablement remains unverified, and the required Android lifecycle/device matrix could not be run. Do not treat the incident as resolved until it is reproduced or ruled out with device status and system logs.

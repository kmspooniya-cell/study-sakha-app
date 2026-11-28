# Study Sakha — Complete Focus Lock Android End-to-End Audit

**Audit Date:** 2026-11-28  
**Scope:** End-to-end static source-code, native bridge, Expo config plugin, state synchronization, and execution pipeline audit of Focus Lock across React Native (`screens/FocusLockScreen.tsx`, `lib/focusLock*.ts`, `screens/SettingsScreen.tsx`, `screens/FocusCenterScreen.tsx`, `screens/DashboardScreen.tsx`, `lib/store.tsx`, `lib/focusSession.tsx`, `components/Shell.tsx`), Expo CNG (`plugins/withFocusLock.js`, `app.json`, `app.config.js`), and Android Kotlin/XML (`native/focus-lock/android/*`).  
**Verification Boundary:** Physical Android device / APK runtime, `adb logcat`, Android 13–16 Restricted Settings, OEM background-popup behavior, and Kotlin compilation are **UNVERIFIED** in this Codespace because no Android SDK (`ANDROID_HOME`), Gradle Android build, or connected Android device/`adb` is available. Existing Jest tests mock `NativeModules.StudySakhaFocusLock` and `@react-native-async-storage/async-storage` and therefore **do not** prove real Android OS enforcement.

---

## 1. Current Focus Lock Architecture & Execution Flow

### 1.1 Entry Points
A user can reach Focus Lock from four UI entry points, **only one** of which opens the authoritative Focus Lock screen (`FocusLockScreen`):
1. **Home Dashboard (`screens/DashboardScreen.tsx:478-504`):** `Focus Lock` quick-control card calls `nav.navigate('FocusLock')`.
2. **Focus Centre (`screens/FocusCenterScreen.tsx:293-294`, `components/FocusSettingsSheet.tsx:354-377`):** `Focus & Visual Settings` -> `Apps` tab -> `Blocked Apps (5)` (hardcoded `blockedAppsCount={5}`) -> `Manage` calls `navigation.navigate('FocusLock')`.
3. **Settings (`screens/SettingsScreen.tsx:2849-2856`):** `Focus Lock & App Blocking` -> `Manage Apps, Profiles & Modes in Focus Lock` calls `navigation.navigate('FocusLock')`.
4. **Deep Link (`App.tsx:130`, `FocusLockBlockingActivity.kt:344`):** `studysakha://focus/lock` (note: `FocusLockBlockingActivity.kt:344` uses `studysakha://focus-lock?emergencyPkg=...`, which does **not** match `App.tsx:130` `FocusLock: 'focus/lock'`).

> **Critical Entry-Point Finding:** On 2026-11-27 (`docs/ai-memory/DEVELOPMENT_LOG.md:173`), `FocusStatusCard` and `QuickLockPresets` (including the `START FOCUS LOCK` button and duration presets) were removed from `screens/FocusLockScreen.tsx`. As a result, `FocusLockScreen` `'home'` (`screens/FocusLockScreen.tsx:2521-2649`) has **no button to start a Focus Lock session**, and `handleStartFocus` (`:2162`) is currently reachable **only** by navigating to `Focus Lock -> Blocking Modes -> Emergency Focus (Instant 45m)` (`:2888-2891`).

### 1.2 Complete 12-Step Execution Pipeline

| Step | Action | Responsible File & Function | State / Storage | Native Component |
|---|---|---|---|---|
| **1** | **User enables Focus Lock** | `screens/FocusLockScreen.tsx`: `handleStartFocus()` (`:2162-2221`), currently triggered only from `case 'modes'` -> `emergency` (`:2888-2891`). *(Settings `Master Focus Lock` toggle at `SettingsScreen.tsx:2842-2848` is `simulated` only and does not start native blocking.)* | `sessionState`, `sessionId`, `sessionStartTime`, `totalSessionSecs`, `remainingSecs`, `sessionEndMs` ref | `FocusLockModule.startBlockingSession()` (`FocusLockModule.kt:198`) |
| **2** | **User selects applications to block** | `screens/FocusLockScreen.tsx`: `refreshNativeState()` (`:1939-1971`) populates `nativeApps`; `handleToggleApp()` (`:2326-2328`), `handleApplyProfile()` (`:2223-2243`), `handleCycleAppLimit()` (`:2270-2284`). | `selectedAppIds`, `appStrategy` (`'block' \| 'allow'`), `appLimits`, `contentRules.websiteBlocking` in `AsyncStorage` (`study-sakha-focus-lock-v2:user:<id>`) | `FocusLockModule.getInstalledApps()` (`:39-61`), `FocusLockModule.setAppUsageLimits()` (`:474-491`) |
| **3** | **Usage Access permission requested & verified** | Request: `handleGrantPermission('usage')` (`FocusLockScreen.tsx:2370-2374`) -> `focusLockNative.openUsageAccessSettings()`. Verify: `refreshNativeState()` (`:1944`) on mount and `AppState` `'active'` (`:2051-2054`). | `nativeStatus.usageAccessEnabled`, `permissionItems` (`:2428-2437`) | `FocusLockModule.openUsageAccessSettings()` (`:134`), `isUsageAccessEnabled()` (`:624-625`), `FocusLockUsageLimits.hasUsageAccess()` (`:59-68`) |
| **4** | **Accessibility & other permissions requested & verified** | Request: `handleGrantPermission('accessibility' \| 'exact_alarm' \| 'notification' \| 'battery' \| 'dnd')` (`FocusLockScreen.tsx:2363-2395`). Verify: `refreshNativeState()` -> `getBlockingStatus()`. | `nativeStatus` (`accessibilityEnabled`, `exactAlarmEnabled`, `notificationsEnabled`, `batteryOptimizationIgnored`, `dndAccessEnabled`). **Note:** `status.serviceRunning` is ignored! | `FocusLockModule.kt`: `isAccessibilityEnabled()` (`:618-622`), `FocusLockAlarm.canScheduleExactAlarms()` (`:19-21`), `areNotificationsEnabled()` (`:627-628`), `isBatteryOptimizationIgnored()` (`:630-632`), `isDndAccessGranted()` (`:634-638`) |
| **5** | **Selected package names saved** | `screens/FocusLockScreen.tsx`: `useEffect` (`:1842-1851`) persists `selectedAppIds`, `appStrategy`, `appLimits`, etc. to `AsyncStorage`; `setAppUsageLimits` (`:2056-2059`) syncs daily limits to native after `nativeLimitsHydrated`. | `AsyncStorage` (`study-sakha-focus-lock-v2:user:<id>`) + `SharedPreferences` (`study_sakha_focus_lock`) | `FocusLockUsageLimits.setAppLimits()` (`:216-223`) under `app_usage_limits` |
| **6** | **RN sends configuration to native Android bridge** | `screens/FocusLockScreen.tsx:2179-2203`: `resolveEffectiveBlockedPackages()` (`lib/focusLockP2Helpers.ts:98-119`) computes `packageIds`; calls `focusLockNative.startBlockingSession({ sessionId, userId, startedAt, endsAt, packageIds, allowedPackageIds, strategy })`. | Optimistic JS state set at `:2186-2193` before promise settles | `FocusLockModule.startBlockingSession()` (`FocusLockModule.kt:198-251`) |
| **7** | **Native Android service starts** | **Note:** `FocusLockAccessibilityService` is **not** started by `startBlockingSession`; it is bound by Android OS when the user enables Accessibility Service in System Settings (`onServiceConnected()` at `FocusLockAccessibilityService.kt:42-48`). `startBlockingSession()` writes `SESSION_KEY` to `SharedPreferences`, schedules `FocusLockAlarm`, and calls `FocusLockAccessibilityService.instance?.refreshLimitsAndRecheck()` (`:241-245`). | `SharedPreferences` (`active_session` + `FocusLockSessionTiming` monotonic metadata) | `FocusLockAccessibilityService` (`:42-48`), `FocusLockAlarm.schedule()` (`:23-54`) |
| **8** | **Foreground application detection begins** | Android OS dispatches `TYPE_WINDOW_STATE_CHANGED \| TYPE_WINDOWS_CHANGED` (`focus_lock_service.xml:2`) to `FocusLockAccessibilityService.onAccessibilityEvent()` (`:139-177`). | `currentForegroundPackage`, `currentForegroundSinceElapsed`, `currentForegroundBaseUsedMs` | `FocusLockAccessibilityService.onAccessibilityEvent()` (`:139-177`) |
| **9** | **Blocked package detection runs** | `FocusLockAccessibilityService.evaluatePackage()` (`:197-291`) calls `syncCachesFromPrefs()`, checks Emergency Pass, evaluates **Policy A** (active session `block`/`allow` + `cachedAllowedPackages`), then **Policy B** (independent `cachedLimits` vs `maxOf(queryUsedMs, currentForegroundBaseUsedMs + liveDelta)`), and schedules `limitCheckRunnable` (`1s–15s`). | `cachedSession`, `cachedPackages`, `cachedAllowedPackages`, `cachedLimits` | `FocusLockAccessibilityService.evaluatePackage()`, `FocusLockUsageLimits.queryTodayUsageMs()` (`:80-190`) |
| **10** | **Blocking activity / enforcement activates** | `FocusLockAccessibilityService.launchIntervention()` (`:293-328`) checks `BURST_DEBOUNCE_MS` (`150ms`), increments `blocked_attempts_count`, emits `onBlockedAppDetected`, and calls `startActivity(Intent(this, FocusLockBlockingActivity::class.java))`. | `blocked_attempts_date`, `blocked_attempts_count` in `SharedPreferences` | `FocusLockBlockingActivity` (`singleInstance`, `taskAffinity=""`, `excludeFromRecents="true"`) |
| **11** | **App switching, Back, and repeated launches** | `FocusLockBlockingActivity` blocks Back via `OnBackInvokedCallback` (API 33+) and `onBackPressed()` (`:37-41, 67`) by calling `render()`. `onAccessibilityEvent` resets `currentForegroundPackage = null` on `MainActivity`/`FocusLockBlockingActivity` (`:141-149`) and Home Launcher (`:153-158`), while preserving it across `com.android.systemui` (`:152-160`). | `lastBlockedPackage`, `lastBlockedElapsedMs` | `FocusLockBlockingActivity`, `FocusLockAccessibilityService` |
| **12** | **Session ends & restrictions are removed** | **Manual/JS End:** `stopBlockingSession()` (`FocusLockModule.kt:254-274`) sets `status="stopped"`, cancels `FocusLockAlarm`, restores DND, calls `refreshLimitsAndRecheck()`. **Background Expiry:** `FocusLockAlarm.Receiver` (`FocusLockAlarm.kt:121-151`) or `evaluatePackage()` (`FocusLockAccessibilityService.kt:206-215`) calls `recordPendingCompletion()`, removes `SESSION_KEY`, emits `onSessionExpired`. JS consumes via `peekPendingCompletions()` / `acknowledgePendingCompletions()` (`FocusLockScreen.tsx:2020-2037`). | `pending_completions` in `SharedPreferences`, `studyLog` + `focusHistory` in `StoreProvider` & `AsyncStorage` | `FocusLockAlarm.Receiver`, `FocusLockSessionTiming`, `FocusLockModule` |

---

## 2. File-by-File Implementation Map

| File | Role in Focus Lock | Key Symbols |
|---|---|---|
| [screens/FocusLockScreen.tsx](file:///workspaces/study-sakha-app/screens/FocusLockScreen.tsx) | Main Focus Lock UI (3,974 lines): Home, Active Session, Modes, Apps, Strict, Analytics, Content, Settings sub-views; AsyncStorage hydration/persistence; native bridge sync. | `FocusLockScreen`, `handleStartFocus`, `refreshNativeState`, `completeSession`, `AppSelectionList`, `EmergencyAccessModal` |
| [lib/focusLockNative.ts](file:///workspaces/study-sakha-app/lib/focusLockNative.ts) | Typed JS wrapper around `NativeModules.StudySakhaFocusLock` and `NativeEventEmitter` (`Platform.OS === 'android'`). | `focusLockNative`, `focusLockEvents`, `subscribeFocusLockEvent` |
| [lib/focusLockUsageLimits.ts](file:///workspaces/study-sakha-app/lib/focusLockUsageLimits.ts) | Daily limit presets, local midnight suspension expiry math, limit-exceeded helpers. | `APP_DAILY_LIMIT_PRESETS_MINS`, `isAppLimitExceeded`, `computeSuspensionExpiryMs` |
| [lib/focusLockDuration.ts](file:///workspaces/study-sakha-app/lib/focusLockDuration.ts) | Session window calculators (`mins`, `untilTime`, `eod`). | `computeDurationSession`, `computeUntilTimeSession`, `computeEndOfDaySession` |
| [lib/focusLockP2Helpers.ts](file:///workspaces/study-sakha-app/lib/focusLockP2Helpers.ts) | Predefined profile templates, `resolveEffectiveBlockedPackages()`, Study Planner schedule label. | `buildPredefinedProfiles`, `resolveEffectiveBlockedPackages`, `getNextFocusScheduleLabel` |
| [lib/focusLockPin.ts](file:///workspaces/study-sakha-app/lib/focusLockPin.ts) | User-scoped 4-digit Exit PIN storage (`expo-secure-store` on native, `AsyncStorage` on web). | `loadExitPin`, `saveExitPin`, `verifyExitPin`, `clearExitPin` |
| [lib/focusLockSnapshot.ts](file:///workspaces/study-sakha-app/lib/focusLockSnapshot.ts) | Read-only AsyncStorage snapshot reader (`study-sakha-focus-lock-v2:user:<id>`) used by `SettingsScreen`. | `FOCUS_LOCK_STORAGE_KEY`, `readFocusLockSnapshot` |
| [plugins/withFocusLock.js](file:///workspaces/study-sakha-app/plugins/withFocusLock.js) | Expo CNG config plugin: copies 8 Kotlin files + `focus_lock_service.xml`, registers `FocusLockPackage()`, injects manifest permissions, `<queries>`, service, activity, and receivers. | `withFocusLock`, `withFocusLockSources`, `withFocusLockRegistration` |
| [native/focus-lock/android/.../FocusLockModule.kt](file:///workspaces/study-sakha-app/native/focus-lock/android/java/com/anonymous/agonpreview/FocusLockModule.kt) | React Native native module (`StudySakhaFocusLock`): app discovery, usage stats, permissions, session lifecycle, limits, suspensions, emergency access, DND. | `FocusLockModule` |
| [native/focus-lock/android/.../FocusLockAccessibilityService.kt](file:///workspaces/study-sakha-app/native/focus-lock/android/java/com/anonymous/agonpreview/FocusLockAccessibilityService.kt) | OS `AccessibilityService`: monitors foreground window events, enforces Policy A (session) & Policy B (daily limits), launches `FocusLockBlockingActivity`. | `FocusLockAccessibilityService`, `onAccessibilityEvent`, `evaluatePackage`, `launchIntervention` |
| [native/focus-lock/android/.../FocusLockBlockingActivity.kt](file:///workspaces/study-sakha-app/native/focus-lock/android/java/com/anonymous/agonpreview/FocusLockBlockingActivity.kt) | Native blocking overlay activity (`singleInstance`, `taskAffinity=""`): displays app icon/usage/timer, blocks Back, offers Close/Return/Emergency/Suspend. | `FocusLockBlockingActivity`, `isAccessCurrentlyAuthorized`, `render` |
| [native/focus-lock/android/.../FocusLockUsageLimits.kt](file:///workspaces/study-sakha-app/native/focus-lock/android/java/com/anonymous/agonpreview/FocusLockUsageLimits.kt) | `UsageStatsManager.queryEvents` daily usage engine, limits, suspensions, strict policy, and 5m Emergency Pass state. | `FocusLockUsageLimits`, `queryTodayUsageMs`, `grantEmergencyPass` |
| [native/focus-lock/android/.../FocusLockSessionTiming.kt](file:///workspaces/study-sakha-app/native/focus-lock/android/java/com/anonymous/agonpreview/FocusLockSessionTiming.kt) | Monotonic `elapsedRealtime()` + `BOOT_COUNT` timing, reboot/clock-change rebasing, `pending_completions` queue. | `FocusLockSessionTiming` |
| [native/focus-lock/android/.../FocusLockAlarm.kt](file:///workspaces/study-sakha-app/native/focus-lock/android/java/com/anonymous/agonpreview/FocusLockAlarm.kt) | `AlarmManager` scheduler (`requestCode=91` session expiry, `92` emergency expiry) and `BroadcastReceiver`. | `FocusLockAlarm`, `FocusLockAlarm.Receiver` |
| [native/focus-lock/android/.../FocusLockBootReceiver.kt](file:///workspaces/study-sakha-app/native/focus-lock/android/java/com/anonymous/agonpreview/FocusLockBootReceiver.kt) | Handles `BOOT_COMPLETED`, `MY_PACKAGE_REPLACED`, `TIME_SET`, `TIMEZONE_CHANGED` to rebase active/paused sessions & emergency passes. | `FocusLockBootReceiver` |
| [native/focus-lock/android/.../FocusLockPackage.kt](file:///workspaces/study-sakha-app/native/focus-lock/android/java/com/anonymous/agonpreview/FocusLockPackage.kt) | ReactPackage registering `FocusLockModule`. | `FocusLockPackage` |
| [native/focus-lock/android/res/xml/focus_lock_service.xml](file:///workspaces/study-sakha-app/native/focus-lock/android/res/xml/focus_lock_service.xml) | AccessibilityService metadata (`typeWindowStateChanged\|typeWindowsChanged`, `canRetrieveWindowContent="false"`). | `accessibility-service` |
| [screens/SettingsScreen.tsx](file:///workspaces/study-sakha-app/screens/SettingsScreen.tsx) | Displays read-only native status & simulated `masterEnabled` / `blockDuringFocus` toggles (`:799-830, 2823-2865, 3534-3535`). | `SettingsScreen` |
| [screens/FocusCenterScreen.tsx](file:///workspaces/study-sakha-app/screens/FocusCenterScreen.tsx) | Hardcodes `blockedAppsCount={5}` and navigates to `FocusLock` (`:293-294`); never triggers Focus Lock. | `FocusCenterScreen` |
| [screens/DashboardScreen.tsx](file:///workspaces/study-sakha-app/screens/DashboardScreen.tsx) | Action-only `Focus Lock` quick-control card (`:478-504`). | `DashboardScreen` |
| [App.tsx](file:///workspaces/study-sakha-app/App.tsx) & [lib/navigation.ts](file:///workspaces/study-sakha-app/lib/navigation.ts) | Registers `FocusLock` route (`focus/lock`). | `AuthenticatedStackNavigator` |

---

## 3. Actual Android Enforcement Mechanism Audit

- **Native Service Startup & Lifecycle:** `FocusLockAccessibilityService` is bound by Android OS when enabled in Accessibility Settings (`BIND_ACCESSIBILITY_SERVICE`). `onServiceConnected()` sets `instance = this`, registers `OnSharedPreferenceChangeListener`, and calls `syncCachesFromPrefs()`. **Gap:** It does not call `startForeground()`, and if Android kills the app/service process, `instance` becomes `null` (`serviceRunning = false`) while `Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES` still reports `true`.
- **AccessibilityService Configuration (`focus_lock_service.xml`):** Listens to `typeWindowStateChanged|typeWindowsChanged` with `notificationTimeout="100"` and `canRetrieveWindowContent="false"`. On Android 11–15, `TYPE_WINDOWS_CHANGED` frequently arrives with `event.packageName == null` or from non-focused windows (PiP, split-screen, overlays), and `TYPE_WINDOW_STATE_CHANGED` is the reliable foreground signal.
- **UsageStatsManager & Main-Thread Blocking (`FocusLockUsageLimits.kt:80-190`, `FocusLockAccessibilityService.kt:166, 253`):** `queryTodayUsageMs()` calls `UsageStatsManager.queryEvents(midnightMs, nowMs)` and iterates all events from midnight. On every app switch (`packageChanged == true`), `onAccessibilityEvent()` calls `getPackageUsedMsToday(..., forceRefresh = true)` at `:166` **and again** inside `evaluatePackage()` at `:253` — parsing the entire day's `UsageEvents` **twice synchronously on the AccessibilityService main thread**.
- **Package Visibility (`plugins/withFocusLock.js:103-117`):** Uses `<queries>` with `ACTION_MAIN` + `CATEGORY_LAUNCHER` instead of `QUERY_ALL_PACKAGES`. This discovers launchable user apps on Android 11+, though non-launcher packages cannot be queried.
- **Package-Name Consistency:** On Android, `FocusLockScreen` uses `app.packageId` as both `id` and `pkg`. In `FocusLockModule.kt:205-210`, packages are validated against `[A-Za-z0-9_]+(\.[A-Za-z0-9_]+)+` and filtered against `isCriticalPackageStatic()` (SystemUI, Settings, Phone, Dialer, AOSP/Pixel launchers).
- **Native Bridge Communication:** `FocusLockModule` communicates via `Promise` methods and `DeviceEventManagerModule.RCTDeviceEventEmitter`. `emit()` checks `reactContext.hasActiveReactInstance()` and silently drops events if JS is not running (mitigated for session expiry by `pending_completions`, **not** mitigated for `onBlockedAppDetected` or `onEmergencyAccessExpired`).
- **Background Execution & OEM Restrictions (Android 10–16):**
  - **Sideloaded APK "Restricted Settings" (Android 13–16):** APKs installed outside Google Play (EAS `preview` / `arm64-apk` / `production-apk`) have Accessibility Service **blocked by default** by Android 13+ Restricted Settings until the user manually enables **App Info -> 3-dot menu -> Allow restricted settings**. No UI guidance or detection exists for this.
  - **OEM Background Pop-up Blocking (MIUI/HyperOS, ColorOS, FuntouchOS, RealmeUI):** Calling `startActivity()` from a background `AccessibilityService` is silently dropped by OEM AppOps unless the user grants *"Display pop-up windows while running in the background"*. `runCatching { startActivity(intent) }.onSuccess { ... }` logs `SUCCESS` even when the OS silently suppresses the activity!
- **Service Restart / Reboot / Process Death:**
  - Process death while AccessibilityService stays alive: `SharedPreferences("study_sakha_focus_lock")` retains `active_session`, `app_usage_limits`, `app_reminder_suspensions`, and `emergency_access_state`.
  - Reboot / Package Replace / Clock Change: `FocusLockBootReceiver` handles `BOOT_COMPLETED`, `MY_PACKAGE_REPLACED`, `TIME_SET`, `TIMEZONE_CHANGED` and rebases `endsElapsedMs` / `endsAt` via `FocusLockSessionTiming`.
  - Force Stop: Android OS kills `AccessibilityService`, receivers, and alarms until the user re-opens the app.
- **Blocking Activity Lifecycle & Back Handling:** `FocusLockBlockingActivity` uses `launchMode="singleInstance"`, `taskAffinity=""`, `excludeFromRecents="true"`, `OnBackInvokedCallback` (API 33+), and `onBackPressed()` override.

---

## 4. Permissions Required & Verification Status

| Permission | Android Declaration | Native Check (`FocusLockModule.kt`) | Request Flow | Verification / Runtime Reality |
|---|---|---|---|---|
| **Accessibility Service** (`BIND_ACCESSIBILITY_SERVICE`) | `plugins/withFocusLock.js:121-125` + `focus_lock_service.xml` | `isAccessibilityEnabled()` (`Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES`) + `serviceRunning` (`instance != null`) | `openAccessibilitySettings()` (`ACTION_ACCESSIBILITY_SETTINGS`) | **Partial / Misleading:** `FocusLockScreen` checks `accessibilityEnabled` but **ignores `serviceRunning`**. On Android 13–16 sideloaded APKs, Restricted Settings blocks enabling it without manual App Info override. **Physical device: UNVERIFIED.** |
| **Usage Access** (`PACKAGE_USAGE_STATS`) | `plugins/withFocusLock.js:90-92` | `isUsageAccessEnabled()` (`AppOpsManager.OPSTR_GET_USAGE_STATS`) & `FocusLockUsageLimits.hasUsageAccess()` | `openUsageAccessSettings()` (`ACTION_USAGE_ACCESS_SETTINGS`) | **Implemented**, **UNVERIFIED** on device. |
| **Exact Alarm** (`SCHEDULE_EXACT_ALARM`) | `plugins/withFocusLock.js:96-98` | `FocusLockAlarm.canScheduleExactAlarms()` | `openExactAlarmSettings()` (`ACTION_REQUEST_SCHEDULE_EXACT_ALARM`, API 31+) | **Implemented** with `setAndAllowWhileIdle` fallback. Denied by default on Android 13+/14+ unless user grants it; inexact fallback delays expiry in Doze. **UNVERIFIED** on device. |
| **Notifications** (`POST_NOTIFICATIONS`) | `app.json:23` | `areNotificationsEnabled()` (`NotificationManager.areNotificationsEnabled()`) | `openNotificationSettings()` | **Implemented**, **UNVERIFIED** on device. |
| **Battery Optimization** | System setting (no `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` manifest permission) | `isBatteryOptimizationIgnored()` (`PowerManager.isIgnoringBatteryOptimizations`) | `openBatteryOptimizationSettings()` (`ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS`) | **Implemented** (opens general list, not app-specific dialog). **UNVERIFIED** on device. |
| **Do Not Disturb Access** (`ACCESS_NOTIFICATION_POLICY`) | `plugins/withFocusLock.js:99-101` | `isDndAccessGranted()` (`NotificationManager.isNotificationPolicyAccessGranted`) | `openDndSettings()` (`ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS`) | **Implemented**, **UNVERIFIED** on device. |
| **OEM Background Pop-up** *(MIUI/ColorOS/FuntouchOS)* | None (OEM-specific) | **None** | **None** | **Missing:** Silent `startActivity()` drops cannot be detected or guided. |

---

## 5. Confirmed Root Causes of Mobile Failures

1. **[P0] No User-Accessible Entry Point to Start a Focus Lock Session (`screens/FocusLockScreen.tsx:2521-2649, 2888-2891`):**
   Following the 2026-11-27 removal of `FocusStatusCard` and `QuickLockPresets` (`START FOCUS LOCK`), `FocusLockScreen` `'home'` has **zero** session start controls, duration pickers, or active-session banner. `handleStartFocus()` is only called in `case 'modes'` when tapping `Emergency Focus` (`:2890`). All other modes (`Quick Lock`, `Strict Lock`, `Allowlist Mode`, `Pomodoro Blocking`, `Deep Focus`, `Scheduled Blocking`) only update `selectedModeId` and show a toast without starting native blocking.
2. **[P0] `FocusLockScreen` Ignores `status.serviceRunning` (`screens/FocusLockScreen.tsx:1671-1678, 1983-1990`):**
   `FocusLockModule.getBlockingStatus()` returns `serviceRunning: FocusLockAccessibilityService.instance != null`, but `FocusLockScreen` drops this field. If Android OS kills or unbinds the AccessibilityService (or it is in a malfunctioning state), `Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES` still returns `true`, so the app reports Accessibility as `Granted` and `startBlockingSession()` succeeds while **zero foreground monitoring is running**.
3. **[P0] Stale `sessionState` in `AsyncStorage` Never Reset When Native Session Is Absent (`screens/FocusLockScreen.tsx:1831, 1992-2043`):**
   `FocusLockStorage` hydrates `sessionState` (e.g., `'active_focus'` / `'active_strict'`) from `AsyncStorage`. In `refreshNativeState()`, if `status.activeSession` is `null` and `pending` completions are empty, `sessionState` is **never** reset to `'ready'`. The UI can show an active state while native enforcement is inactive.
4. **[P0] Android 13–16 Sideloaded APK "Restricted Settings" Blocks AccessibilityService:**
   Preview/sideloaded APKs (not installed from Google Play) cannot enable `FocusLockAccessibilityService` in Android Settings without first allowing Restricted Settings in App Info. Users tapping `Open Permission Settings` hit an OS block with no guidance.
5. **[P0] OEM Background Activity Launch Restrictions Silently Drop `FocusLockBlockingActivity` (`FocusLockAccessibilityService.kt:320-327`):**
   On Xiaomi (MIUI/HyperOS), Oppo (ColorOS), Vivo (FuntouchOS), and Realme devices, `startActivity()` from an `AccessibilityService` is silently blocked unless *"Display pop-up windows while running in the background"* is granted. `runCatching { startActivity(intent) }.onSuccess` logs success even when nothing renders.
6. **[P1] Disconnected `SettingsScreen` & `FocusCenterScreen` Controls (`screens/SettingsScreen.tsx:810, 2842-2865`, `screens/FocusCenterScreen.tsx:293`):**
   - `SettingsScreen:810` sets `masterEnabled = Boolean(status?.serviceRunning || ...)` — so whenever `AccessibilityService` is bound by Android OS, Settings displays **"Armed"** even when no Focus Lock session or usage limit is active.
   - `SettingsScreen` `Master Focus Lock` (`simulated`) and `Block During Focus Sessions` (`focuslock.blockDuringFocus`) are completely disconnected from `FocusLockScreen`, `FocusCenterScreen`, and `FocusLockModule`.
   - `FocusCenterScreen` hardcodes `blockedAppsCount={5}` and never starts Focus Lock when a Focus Timer begins.
7. **[P1] Synchronous Double `UsageEvents` Scan on AccessibilityService Main Thread (`FocusLockAccessibilityService.kt:166, 176, 253`):**
   Every foreground app switch calls `FocusLockUsageLimits.getPackageUsedMsToday(..., forceRefresh = true)` twice back-to-back on the main thread, scanning all `UsageEvents` since local midnight twice per switch.
8. **[P1] Broken Deep Link URI Mismatch (`FocusLockBlockingActivity.kt:344` vs `App.tsx:130`):**
   `FocusLockBlockingActivity` launches `studysakha://focus-lock?emergencyPkg=...` when PIN is required, whereas `App.tsx:130` maps `FocusLock: 'focus/lock'` (slash, not hyphen) and `FocusLockScreen` does not read `emergencyPkg` route params.
9. **[P2] Optimistic `handleStartFocus` State Transition Before Native Promise Settles (`screens/FocusLockScreen.tsx:2186-2219`):**
   `handleStartFocus` sets `sessionState`, `screen = 'active_session'`, and shows `"Focus Lock engaged"` toast synchronously before `startBlockingSession()` resolves.
10. **[P2] `refreshNativeState` Wipes `selectedAppIds` If `getInstalledApps()` Returns Empty (`screens/FocusLockScreen.tsx:1982`):**
    `setSelectedAppIds((current) => current.filter((id) => discoveredApps.some((app) => app.id === id)))` clears all selected apps if `discoveredApps` is empty on an OEM visibility failure.

---

## 6. Potential Bugs & Unverified Assumptions

- **Unverified on Physical Android Hardware (Android 10–16):**
  - Whether `FocusLockAccessibilityService` stays bound across Recents swipe-away on MIUI/HyperOS, ColorOS, OneUI, and stock Android.
  - Whether `FocusLockBlockingActivity` (`singleInstance`, `taskAffinity=""`) reliably overlays Chrome, YouTube, Instagram, and handles Split Screen / Picture-in-Picture (PiP).
  - Whether `FocusLockAlarm` (`ELAPSED_REALTIME_WAKEUP`) fires on time in Doze mode when `SCHEDULE_EXACT_ALARM` is denied on Android 13+/14+.
  - Whether `FocusLockBootReceiver` (`BOOT_COMPLETED`, `TIME_SET`, `TIMEZONE_CHANGED`) executes and rebases sessions/emergency passes properly.
- **Potential Bug — Multi-Account Native State Leakage:** `SharedPreferences("study_sakha_focus_lock")` is global per device, not scoped by `userId` (`app_usage_limits`, `app_reminder_suspensions`, `emergency_access_state`). Switching accounts on the same device shares native limits and emergency counts.
- **Potential Bug — `TYPE_WINDOWS_CHANGED` Noise (`focus_lock_service.xml:2`):** Non-focused window events (toasts, overlays, PiP) can trigger `currentForegroundPackage` updates if `event.packageName` is non-null and not in `isSystemOrIgnoredPackage()`.
- **Existing Test Suite Reality:** Focus Lock Jest suites (`test/focusLockRealBlocking.test.tsx`, `focusLockP0Fixes`, `focusLockP1Fixes`, `focusLockP2Fixes`, `focusLockP3Hardening`, `focusLockCleanup`) run with mocked `focusLockNative` and `AsyncStorage`; they verify JS state transitions and Kotlin string patterns, **not** compiled Kotlin or Android OS behavior.

---

## 7. Web vs Android Behavior Comparison

| Feature | Web Preview | Android APK |
|---|---|---|
| **Enable / disable Focus Lock** | JS-only UI state (`sessionState` + `setInterval` countdown); only reachable via `Blocking Modes -> Emergency Focus` (no start button on Home). | Calls `StudySakhaFocusLock.startBlockingSession` / `stopBlockingSession`; also only reachable via `Blocking Modes -> Emergency Focus` (plus independent daily usage limits). |
| **Select blocked apps** | `AppDiscoveryService.getInstalledApps()` returns `[]`; App Selection list is empty. | `FocusLockModule.getInstalledApps()` queries `ACTION_MAIN` + `CATEGORY_LAUNCHER` via `<queries>` and displays real installed apps. |
| **Permission detection** | `focusLockNative` is `undefined`; all 6 permission cards stay `Needs Attention` (`0%` readiness). | Queries `Settings.Secure`, `AppOpsManager`, `AlarmManager`, `NotificationManager`, `PowerManager`; **ignores `serviceRunning`** (`instance != null`) and lacks Restricted Settings / OEM popup checks. |
| **Foreground app monitoring** | **Not possible** (browser sandbox). | `FocusLockAccessibilityService` receives `TYPE_WINDOW_STATE_CHANGED \| TYPE_WINDOWS_CHANGED` when bound by OS; **unverified on device**. |
| **Actual app blocking** | **None** (UI simulation only). | `FocusLockBlockingActivity` (`singleInstance`, `taskAffinity=""`) launched on Policy A (session) or Policy B (daily limit); **subject to Android 13–16 Restricted Settings & OEM popup blocks**. |
| **Background enforcement** | **None** (stops when tab closes/sleeps). | Continues in `FocusLockAccessibilityService` + `FocusLockAlarm` + `FocusLockBootReceiver` if OS keeps service bound; **unverified on device**. |
| **Session persistence** | `AsyncStorage` (`localStorage` on web) under `study-sakha-focus-lock-v2:user:<id>`. | `AsyncStorage` (JS) + `SharedPreferences("study_sakha_focus_lock")` (native) + `SecureStore` (Exit PIN); **stale `sessionState` in `AsyncStorage` is not cleared when native session is null**. |
| **Stop / unlock behavior** | JS timer/state reset + `EmergencyAccessModal` UI only. | `stopBlockingSession()` / `grantEmergencyPass()` (5m pass + `AlarmManager` expiry) + `OnBackInvokedCallback` / `onBackPressed()` override in `FocusLockBlockingActivity`. |

---

## 8. Severity Classification (P0–P3)

- **P0 (Critical — Blocking & Entry-Point Failures):**
  1. Missing session start controls (`START FOCUS LOCK` / duration picker) on `FocusLockScreen` `'home'`; only `Emergency Focus` mode calls `handleStartFocus()`.
  2. `FocusLockScreen` ignores `status.serviceRunning` (`FocusLockAccessibilityService.instance != null`), showing Accessibility as `Granted` when the native service is dead/unbound.
  3. Stale `sessionState` from `AsyncStorage` is never reset to `'ready'` when native `status.activeSession` is `null` and `pendingCompletions` is empty.
  4. Android 13–16 sideloaded APK Restricted Settings blocks AccessibilityService without user guidance.
  5. OEM background-popup restrictions (MIUI/HyperOS, ColorOS, FuntouchOS) silently drop `FocusLockBlockingActivity` launches.
- **P1 (High — Reliability, Integration & Performance):**
  6. `SettingsScreen` shows `"Armed"` whenever `AccessibilityService` is bound (even with no active session), `Master Focus Lock` is simulated, and `blockDuringFocus` is disconnected from `FocusCenterScreen`.
  7. Double synchronous `UsageStatsManager.queryEvents()` scan on the `AccessibilityService` main thread on every app switch.
  8. Deep link mismatch (`studysakha://focus-lock` vs `focus/lock`) from `FocusLockBlockingActivity` Emergency PIN flow.
- **P2 (Medium — State Races & Edge Cases):**
  9. Optimistic `handleStartFocus()` UI transition before `startBlockingSession()` resolves.
  10. `refreshNativeState()` wipes `selectedAppIds` if `getInstalledApps()` returns an empty array.
  11. `SettingsScreen` / `FocusCenterScreen` hardcoded `blockedAppsCount={5}`.
  12. `FocusLockUsageLimits` `SharedPreferences` not scoped by `userId` across account switches.
- **P3 (Low — Cleanup & Telemetry):**
  13. Stale `"Demo dataset"` / `"AppDiscoveryService mock data"` copy in `FocusLockScreen.tsx:2908, 2988`.
  14. `FocusLockModule.getUsageStats()` hardcodes `launches: 0` (`:88`).
  15. Unused `showStateLab` modal dead code in `FocusLockScreen.tsx:1651, 3494`.

---

## 9. Recommended Fixes in Implementation Order

1. **Restore Session Start & Active Session UX in `FocusLockScreen.tsx` (P0):**
   - Add a compact, SSDS-aligned **Start Focus Lock** control (duration selector + mode/strictness summary + `Start Focus Lock` CTA, plus active-session status banner when running) to `case 'home'` so users can actually start `Quick Lock`, `Strict Lock`, `Allowlist`, `Pomodoro`, and `Deep Focus` sessions.
   - Make `handleStartFocus` `async` and transition to `active_session` only after `startBlockingSession()` resolves.
2. **Fix Native Service & State Synchronization (P0):**
   - Track `serviceRunning` in `nativeStatus` (`FocusLockScreen.tsx`) and surface an explicit `"Service Inactive — Re-enable Accessibility"` warning when `accessibilityEnabled && !serviceRunning`.
   - Reset `sessionState` to `'ready'` (and clear `sessionId`/`sessionEndMs`) in `refreshNativeState()` whenever `status.activeSession == null` and `pending.length == 0`.
   - Guard `setSelectedAppIds` filtering so an empty `discoveredApps` list does not wipe saved selections.
3. **Add Android 13–16 Restricted Settings & OEM Background-Popup Guidance (P0):**
   - In `FocusLockScreen` `'settings'` / permission flow, add explicit guidance for Android 13+ sideloaded APKs (*App Info -> 3-dot menu -> Allow restricted settings*) and OEM background pop-up permissions (MIUI/ColorOS/FuntouchOS).
4. **Eliminate Main-Thread Double `queryEvents()` Scan (P1):**
   - In `FocusLockAccessibilityService.onAccessibilityEvent()`, avoid calling `getPackageUsedMsToday(..., forceRefresh = true)` twice back-to-back on `packageChanged`; reuse the result or pass `forceRefresh = false` inside `evaluatePackage()` when `packageChanged` just populated the 1000ms cache.
5. **Fix Deep Link & Disconnected Settings/FocusCenter Wiring (P1–P2):**
   - Align `FocusLockBlockingActivity.kt:344` URI to `studysakha://focus/lock?emergencyPkg=...`.
   - Fix `SettingsScreen.tsx:810` `masterEnabled` so it reflects an actual active session (`Boolean(status?.activeSession)`), not `status?.serviceRunning`.
   - Connect `FocusCenterScreen` `blockedAppsCount` to `readFocusLockSnapshot` and optionally wire `blockDuringFocus` if desired.

---

## 10. Android Physical-Device Test Plan

All items below are **`NOT TESTED`** (no Android SDK / `adb` / device in Codespace) and must be executed on an EAS `arm64-apk` or `preview` build installed on a physical Android 13–16 device:

1. **Sideloaded APK Permission Flow (Android 13–16):** Install APK -> verify Restricted Settings prompt -> allow in App Info -> enable `Study Sakha` Accessibility Service -> verify `accessibilityEnabled === true` AND `serviceRunning === true` in `getBlockingStatus()`.
2. **Focus Session Blocking (Blocklist & Allowlist):** Start a 5-minute session -> open a blocked app (e.g. Instagram/Chrome) -> verify `FocusLockBlockingActivity` appears immediately (`adb logcat -v time StudySakhaFocusLock:V *:S`).
3. **Daily Usage Limit Enforcement:** Set Chrome limit to `5m` -> use Chrome continuously for 5 minutes without switching apps -> verify `FocusLockBlockingActivity` triggers automatically via `limitCheckRunnable`.
4. **App Switching, Back, Recents & Rapid Relaunch:** From `FocusLockBlockingActivity`, press Back / Home / Recents -> tap blocked app rapidly -> verify intervention re-appears without bypass.
5. **OEM Background Pop-up & Process Death:** Swipe Study Sakha from Recents -> open blocked app -> verify blocking continues (or document OEM popup setting requirement on MIUI/ColorOS/OneUI).
6. **Emergency Access 5-Minute Lifecycle & Expiry:** Grant 5-min Emergency Pass -> use app -> wait 5 minutes (and test with Exit PIN deep link) -> verify blocking restores on `FOCUS_LOCK_EMERGENCY_EXPIRED`.
7. **Reboot, Clock-Change & Doze Expiry:** Reboot mid-session -> verify `FocusLockBootReceiver` rebases session; advance system clock -> verify session does not unlock early; let session expire while app is closed -> reopen app and verify `pending_completions` credits `focusHistory` and `studyLog`.

## 11. Implementation Follow-up (2026-11-28)

The findings above describe the pre-fix audit state. Host-side changes and unresolved
items are recorded in [FOCUS_LOCK_ANDROID_IMPLEMENTATION_REPORT.md](./FOCUS_LOCK_ANDROID_IMPLEMENTATION_REPORT.md).
The following Android/OEM checklist supersedes the older seven-item list above; every
item remains **NOT VERIFIED** on a physical device or emulator in this environment.

1. **Android 13 Restricted Settings:** Sideload, follow App Info guidance, enable Accessibility, return to the app, and verify permission and connected-service states independently.
2. **Android 14 Restricted Settings:** Repeat the sideloaded-app flow and confirm OEM Settings labels and return-state refresh.
3. **Android 15 Restricted Settings:** Repeat the flow and confirm no app-side bypass is assumed.
4. **Android 16 Restricted Settings:** Repeat the flow and record platform/OEM variation.
5. **Usage Access:** Grant and revoke Usage Access during setup and during an active session; verify current status and safe enforcement behavior.
6. **Battery/background policy:** Exercise battery optimization, background launch, and Doze settings; confirm instructions are actionable and no retry loop occurs.
7. **Notifications:** Grant/revoke notification permission and verify session/recovery notifications remain truthful.
8. **OEM restrictions:** Test MIUI/HyperOS, ColorOS, FuntouchOS, and any available One UI device; record whether background activity is suppressed and follow the displayed OEM guidance.
9. **Session lifecycle:** Start, stop, pause/resume where supported, rapidly tap Start, and verify stable IDs, idempotency, and no duplicate completion.
10. **Block/allow policy:** Open selected and non-selected packages, test allowlist/blocklist modes, multiple packages, critical/system packages, and malformed/null package data.
11. **Usage limits and rapid switching:** Verify continuous foreground usage limits, quick app switching, cached usage refresh, and no main-thread stalls or stale allow decisions.
12. **Blocking screen acknowledgement:** Confirm success only after window focus; force activity-launch failure and duplicate launch attempts; verify bounded retry and safe fallback.
13. **Process death/app restart:** Kill the app and service, relaunch, and verify native-authoritative session reconciliation and stale AsyncStorage cleanup.
14. **Reboot/time changes:** Reboot during an active or scheduled session, test clock changes and Doze expiry, and confirm correct alarm recovery and completion credit.
15. **Foreground/background transitions:** Move between the blocked app, Home, Recents, and Study Sakha; confirm monitoring reconnects without bypass or duplicate overlays.
16. **Network loss/recovery:** Toggle connectivity during an active session and confirm local native enforcement/recovery does not depend on network availability.
17. **Logout/account switching:** Switch accounts on one device; verify app selections, usage limits, schedules, sessions, and PIN state do not cross accounts. Include migration from existing unscoped preferences.
18. **Emergency/PIN recovery:** Test Emergency Focus, emergency-pass expiry, correct/incorrect PIN, recovery navigation, and restoration of blocking.

## 12. Host Verification Boundary

- Automated host coverage: **VERIFIED** for the focused suites listed in the implementation report.
- Expo public configuration: **VERIFIED**.
- Android CNG prebuild: **VERIFIED** in an isolated copy; every Focus Lock Kotlin/XML template matches that generated output. The ignored workspace `android/` directory was not overwritten because it contains pre-existing output that differs from the templates.
- Kotlin/release compilation, signed APK, GitHub Actions artifact, emulator, and physical-device behavior: **NOT VERIFIED**.
- Native account-scoped SharedPreferences migration: **NOT IMPLEMENTED**; see the report for the preservation/data-loss constraint.

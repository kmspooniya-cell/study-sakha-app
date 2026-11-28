# Architectural Decisions — Study Sakha

## DEC-019 — 2026-11-28 — Canonical Study Friends for Groups and Wake Accountability
- `public.study_friendships` is the sole active friend relationship for Friends, Groups, and Alarm accountability. The forward-only `202611280005_unify_friendships_and_wake_accountability.sql` migrates existing Alarm relationships and archives `alarm_friendships`; Alarm compatibility RPCs delegate to Study Friends RPCs.
- Keep wake targets in a separate user-owned table with explicit opt-in sharing, timezone metadata, and accepted-friend-only reads. The legacy `06:00` default is ambiguous, so retain it privately without presenting it as an explicitly saved target. Never share alarm schedules, labels, or private wake status.
- Keep the existing `Groups` route, StoreProvider, Supabase RLS/Realtime, and group chat architecture authoritative. Groups must not turn membership into friendship or introduce another relationship provider.

## DEC-018 — 2026-11-28 — Authoritative Blue–Teal–Amber Brand Palette (`#2B4C7E` / `#2E6F6B` / `#B87314`)
- `study-sakha-design-system-native/src/theme/tokens/colors.ts` (`classic` / `BASE_LIGHT_COLORS` / `BASE_DARK_COLORS`) is the single source of truth for the default Study Sakha brand palette (`#2B4C7E` light primary, `#6B9CE8` dark primary, `#2E6F6B` / `#4FB0A8` secondary, `#B87314` / `#E09F3E` accent, `#F7F8FA` / `#0D1117` background, `#FFFFFF` / `#161C26` surface, `#111827` / `#F1F5F9` textPrimary, `#E2E7EF` / `#263040` border).
- Legacy `lib/theme.tsx`, `lib/ssdsThemeBridge.tsx`, `screens/DashboardScreen.tsx`, `screens/SettingsScreen.tsx`, and `components/Charts.tsx` align to these tokens while preserving `info` (`#1F639B` / `#5AA4E8`) independently of accent overrides and preserving user-selected `accentColor` and `customAccentHex`.

## DEC-017 — 2026-11-27 — Unified Notification Centre with additive Supabase tables & preserved Alarm Engine
- Extend the existing `StoreProvider` (`lib/store.tsx`) and `lib/notifications/` with a centralized `NotificationRegistry`, `NotificationRouter`, `NotificationPreferences`, and `NotificationSync` offline queue rather than introducing a separate state library or Expo Router.
- Add `public.notifications`, `public.notification_preferences`, and `public.push_tokens` in `202611270002_notification_centre_backend.sql` with strict `auth.uid()` RLS, keeping `public.announcements` (with additive columns) and leaving `public.alarm_notifications` and `study-sakha-alarm-engine` untouched.
- Separate push delivery preferences (including Quiet Hours across midnight) from in-app inbox visibility so suppressing push alerts never deletes or hides inbox history.

## DEC-016 — 2026-11-27 — Groups main is joined-only; discovery is separate

The Groups landing surface displays only active memberships and only the minimum identity data needed for scanning: avatar, name, and member count. Discovery/search stays on a dedicated internal Explore surface backed by the existing Supabase discovery query, preventing recommended or unjoined groups from mixing with the user's main list.

## DEC-015 — 2026-11-27 — Group navigation stays in one scrollable strip

Keep every implemented Group Details section in the same horizontal tab strip. Narrow screens scroll horizontally rather than collapsing navigation into a secondary menu, preserving direct discoverability and touch access for all sections.

## DEC-014 — 2026-11-27 — Group chat state is server-idempotent and Focus Centre-authoritative

Keep group chat history in Supabase `study_group_messages` and reconcile all sources by the server message id. Initial fetches merge with realtime and send responses instead of replacing the channel array, preventing stale query responses from clearing recent messages or creating duplicates.

Keep Group Hall presence/membership separate from personal studying activity. `useOptionalFocusSession()` is the only source used to derive the current user's studying state; Hall entry/exit and group membership changes must not start, pause, or end a Focus Centre session.

## DEC-012 — 2026-11-27

Keep the supplied alarm module isolated behind a thin host screen adapter. It owns alarm CRUD/history/theme persistence under `@study_sakha_alarm_module_v1`, while the adapter bridges only navigation and the existing app-level light/dark setting. This avoids duplicate providers and prevents overwriting `sakha-store-v1` or planner storage.

Constraints: preserve existing Home, planner, focus, header, and bottom navigation UI; register one `Alarm` route; retain only the four requested alarm themes.

## DEC-011 — 2026-11-26

Treat Expo Go Android as a local-notification fallback runtime: do not invoke Android channel management or attach a channel ID when `Constants.executionEnvironment` is `StoreClient`. Retain channel setup for standalone/development builds where the native provider exists, and retain local scheduling in Expo Go without claiming remote push support.

## DEC-008 — 2026-11-25

Reconcile Supabase history only after catalog verification, then deploy forward-only migrations. This preserved existing data and avoided re-executing non-idempotent history or using --include-all blindly. Later defects receive new forward-only migrations.

Last verified: 2026-11-25

| ID | Decision | Rationale | Constraints |
|---|---|---|---|
| **DEC-001** | Use React Navigation (Root Stack -> Authenticated Native Stack) without a left Drawer | `AuthenticatedStackNavigator` mounts directly on `Dashboard` (`App.tsx`, `lib/navigation.ts`); header overflow actions (`How to use the app`, `Settings`, `Help`, `Share with friends`) live in `AppHeader` (`components/Shell.tsx`). | Keep all route names and params typed in `lib/navigation.ts` and preserve `Profile`, `Settings`, `AppGuide`, and `LibraryDownloads` routes. |
| **DEC-002** | Keep `StoreProvider` (`useReducer`) + user-scoped `AsyncStorage` as primary local state | Synchronous deterministic reducer with immediate offline availability and strict per-user key isolation (`sakha-store-v1:user:<id>`). | Do not persist transient UI flags, secrets, or native handles. |
| **DEC-003** | Cloud Account Sync via single versioned JSON document (`account_sync_documents`) + optimistic-concurrency RPC | Avoids per-entity schema churn while enabling offline queue, timestamp/tombstone conflict resolution (`lib/sync/`), and Realtime acceleration. | Excludes passwords, tokens, managed content, group records, native permissions, and local file paths. |
| **DEC-004** | Keep `GEMINI_API_KEY` and Supabase service-role secrets strictly server-side (`server.js` / Vercel) | Prevents credential extraction from mobile/web client bundles. `/api/chat` authenticates callers via Supabase Bearer token and rate-limits per user. | Native builds require `EXPO_PUBLIC_API_BASE_URL` to be an absolute `https://` URL (`app.config.js`). |
| **DEC-005** | Android Focus Lock implemented via `AccessibilityService` + `SharedPreferences` + `AlarmManager` via Expo config plugin (`plugins/withFocusLock.js`) | Enforces app blocking when JS is backgrounded without requesting `SYSTEM_ALERT_WINDOW` or `QUERY_ALL_PACKAGES` (uses launcher `<queries>`). | Requires custom dev/release build (not supported in Expo Go). Do not hand-edit generated `android/` without updating `native/focus-lock/android/` and `plugins/withFocusLock.js`. |
| **DEC-006** | Disable Android backup (`allowBackup: false`) and block `SYSTEM_ALERT_WINDOW` | Reduces security/data-leakage surface for release builds (`app.json`, `app.config.js`, `scripts/validate-release-config.cjs`). | Enforced by release validation script. |
| **DEC-007** | Use `pnpm` (`12.16.1`) and `npx expo install` for dependency management | `pnpm-lock.yaml` is the workspace lockfile; `npx expo install` guarantees SDK 57 compatible package versions. | Always run `pnpm run lint` and `pnpm run test:ci` before completing tasks. |
| **DEC-009** | Render `AppBottomNav` in normal flex layout inside `Shell` (hiding when native soft keyboard is open) instead of `position: 'absolute'` | Guarantees no screen content or bottom CTAs render behind the bottom tab bar regardless of screen `scroll` mode or `insets.bottom` height, while avoiding double safe-area padding. | Screens inside `Shell` must not add `insets.bottom` or large bottom-nav clearance offsets on mobile (`FloatingFocusBar` remains positioned above the bar). |
| **DEC-010** | Synchronize native drawer navigation via `Drawer.Navigator` `screenListeners` (`transitionEnd`) instead of `InteractionManager.runAfterInteractions` | `InteractionManager` is a `setImmediate` stub in RN `0.86.3`; waiting for `transitionEnd` (`closing: true`) prevents Android native stack transitions from colliding with `Drawer.native.tsx`'s closing spring/overlay. | Clear pending targets on `transitionStart` (`!closing`) and drawer `open` state; execute immediately on Web or when drawer is already closed. |
## DEC-013 — Classify Alarm hardware behavior explicitly

The Alarm module must not claim device reliability beyond the implemented native boundary. The separate Android engine owns AlarmManager scheduling, boot/time-change recovery, notification delivery, system alarm audio, and vibration; the React Native module remains the source of truth and UI event consumer. Manual mission flows for QR/photo/shake/steps and sleep-stage behavior remain simulated/UI-only until supported by device APIs.

## DEC-014 — 2026-11-27 — Keep Sakha actions structured and allowlisted

AI navigation actions remain a server-validated data contract, not executable model output. The server strips all internal action tags from display text, validates route names and parameters against the typed navigation allowlist, returns both a backward-compatible first `action` and an `actions` array, and the client renders explicit action cards that navigate only through React Navigation.

Constraints: never execute arbitrary AI code; invalid actions degrade to normal text; authorization remains enforced by existing authenticated navigation/backend rules; model/provider selection stays internal to the chat screen.

## DEC-015 — 2026-11-27 — Preserve authenticated state across transient auth failures

Supabase session verification, profile reads, and admin-role enrichment are separated into authoritative logout events versus retryable failures. A persisted session user keeps the StoreProvider authenticated during network/profile failures; only explicit `SIGNED_OUT` or classified invalid/expired/revoked token failures clear the user. Root navigation remains gated by the single StoreProvider state.

Constraints: do not create a parallel auth provider, do not bypass RLS or Supabase verification, keep local manual logout immediate, and verify token-revocation behavior against the live Supabase project before final release sign-off.

## DEC-016 — 2026-11-28 — Validate persisted collections at StoreProvider hydration

Persisted AsyncStorage snapshots are untrusted input. The shared `hydrate` reducer normalizes explicit null/invalid collection fields to empty validated collections, while omitted fields retain current state for recovery paths. Screen-level optional chaining is not used as a substitute for state-shape validation.

## DEC-020 — 2026-11-28 — Canonical Chat Entitlement and RPC Mutations
- Use `public.profiles.plan` (`Free`, `Pro`, `Elite`) and optional `public.profiles.premium_expires_at` as the server-authoritative chat entitlement source. No second subscription table or client-only entitlement system is created.
- Group Chat and Direct Chat require a current `Pro` or `Elite` server entitlement. Free and expired users receive no RLS data access or RPC mutation.
- Direct/Group sends, edits, deletes, pin changes, and reactions use dedicated SECURITY DEFINER RPCs. Direct table mutation/reaction grants are removed.
- Relationship helpers (`is_study_friend`, `is_study_blocked`) are private and not callable by authenticated arbitrary relationship probes.

## DEC-021 — 2026-11-28 — Narrow Chat Helper Grants and Trusted Server Identity
- RLS policy-callable helper functions may grant execute to authenticated users only through caller-restricted wrappers. Private entitlement and relationship probes remain revoked from public and authenticated roles.
- Direct Chat reads require both participants to be currently entitled and to remain friends with no block relationship.
- Friend acceptance notification insertion is secondary to the friendship transition but is deduplicated through the canonical `(user_id,event_key)` notification index.
- Group message display identity and role are derived exclusively from `profiles` and active `study_group_memberships`; client sender identity fields are ignored.

## DEC-022 — 2026-11-28 — Focus Lock Enforcement State and Account Migration
- Android native active-session/service state is authoritative for enforcement; AsyncStorage is a persisted UI/recovery representation and must not independently assert that blocking is active.
- Do not expose a simulated Settings master switch when no native master-toggle operation exists. The Settings row reports status and navigates to the single authoritative Focus Lock session controls.
- Restricted Settings and OEM background-launch policies must use user guidance and verifiable lifecycle acknowledgements; do not bypass Android restrictions or claim visibility from a successful `startActivity()` call.
- Do not migrate device-global native preferences to user-scoped keys until a verified ownership/migration plan covers existing data, active sessions, AccessibilityService reads, alarms, boot recovery, and account switches. The current native-scoping gap remains a release blocker.

## DEC-024 — 2026-11-28 — Focus Lock management is session-free
- `screens/FocusLockScreen.tsx` is an enforcement configuration and health management surface only. Timer start, pause/resume, break, completion, and focus-duration credit are exclusively controlled by Focus Centre and `lib/focusSession.tsx`.
- Native blocking may be started/stopped from the unified session coordinator, but native expiry/completion events are reconciliation signals, not independent history writers.

## DEC-023 — 2026-11-28 — Focus Centre owns the session; Focus Lock owns enforcement configuration
- The persisted Focus Centre session is the sole timer, progress, planner-credit, and completion authority. Its ID is generated before an optional native start and is supplied to Android as the native blocking ID.
- Focus Lock settings may configure profiles, apps, strict policy, permissions, and enforcement health, but must not independently credit or complete a session. A native failure is surfaced and requires an explicit user choice to continue timer-only.

## DEC-025 — 2026-11-28 — Independent Focus Lock sources combine by ownership
- Manual, scheduled, usage-limit, and Focus Session protections are separate native sources. Effective protection is the union of active source policies; disabling or expiring one source must not clear another.
- Focus Session completion clears only its own source. Schedule expiry and usage-limit day rollover are evaluated independently of session state.
- Device-specific enforcement remains local and is not portable account-sync data. Native account ownership/migration is unresolved; existing device preferences must not be reset until a safe migration is established.

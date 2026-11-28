# App-Wide Theme Consistency Audit

Audit date: 2026-11-28

## Scope and Status

This checklist inventories the authenticated and unauthenticated routes registered in `App.tsx`, shared presentation surfaces, and requested runtime scenarios. The provider/token architecture and selected source offenders were inspected and corrected in this pass. The full route-by-route visual matrix is **not complete**: this environment has no running app/browser capture or Android device, so source inventory must not be represented as visual verification.

Status key: `[x]` inspected or verified in this pass; `[ ]` still requires a source walkthrough or runtime check. A code-path assertion is not a substitute for a screenshot/device check.

## Architecture and Shared Surfaces

- [x] Legacy `ThemeProvider` in `lib/theme.tsx`: resolves `light`, `dark`, and `system` using React Native `useColorScheme`; consumes Store settings.
- [x] SSDS `ThemeProvider` and `lib/ssdsThemeBridge.tsx`: controlled by the same Store settings, persistence disabled in SSDS, and color-scheme resolution follows system appearance.
- [x] Central light/dark palettes: legacy `lightPalette`/`darkPalette` align with SSDS `BASE_LIGHT_COLORS`/`BASE_DARK_COLORS` and Blue–Teal–Amber defaults.
- [x] Navigation container, stack content backgrounds, status bar, Android navigation bar: driven by the resolved app scheme; installed Expo SDK 57 types confirm the `NavigationBar` component and its `light`/`dark` contrast API.
- [x] `Popup` and `BottomSheet`: overlays, surfaces, borders, handles, and shared text/action styles use active `useTheme()` colors.
- [x] Study Floor banner, state legend, and chair card: converted fixed surface/text palettes to centralized semantic tokens; same-instance Light-to-Dark regression added.
- [x] Statistics data-loading and ErrorBoundary fallback: converted fixed light backgrounds, card, border, text, and retry action to active SSDS tokens.
- [ ] Shared `Shell`, `components/ui.tsx`, notification overlay components, form controls, dropdowns, and all other shared components: complete prop/state-by-state source and runtime review.

## Screen-by-Screen Route Checklist

For each route, complete: source walk of all branches and nested surfaces; Light screenshot; Dark screenshot; repeated theme switch while mounted; navigation away/back; modal, empty, loading, and error states where present. Current runtime status is **not device/browser verified** unless stated otherwise below.

| Route / surface | Source audit | Light | Dark | Switch/navigation |
|---|---|---|---|---|
| `SignIn`, `SignUp` | [ ] | [ ] | [ ] | [ ] |
| `DashboardRoot` / Home | [ ] | [ ] | [ ] | [ ] |
| `Library` | [ ] | [ ] | [ ] | [ ] |
| `LibraryNotes`, `NoteEditor` | [ ] | [ ] | [ ] | [ ] |
| `LibraryBooks`, `BookReader` / PDF | [ ] | [ ] | [ ] | [ ] |
| `LibraryPYQSets`, `LibraryStarred`, `LibraryDownloads` | [ ] | [ ] | [ ] | [ ] |
| `Groups` main, explore, friends, requests, direct chat | [ ] | [ ] | [ ] | [ ] |
| `Groups` details, group chat, live room / study hall | [ ] | [ ] | [ ] | [ ] |
| `More` | [ ] | [ ] | [ ] | [ ] |
| `SakhaAI` chat canvas, bubbles, suggestions, history, composer | [ ] | [ ] | [ ] | [ ] |
| `Profile` overview, statistics, account, sheets | [ ] | [ ] | [ ] | [ ] |
| `Notifications` list, filters, announcements, menus, undo | [ ] | [ ] | [ ] | [ ] |
| `NotificationSettings` | [ ] | [ ] | [ ] | [ ] |
| `Statistics` dashboard, charts, tooltips, All Scheduled Tasks | [ ] | [ ] | [ ] | [ ] |
| `TaskPerformance` | [ ] | [ ] | [ ] | [ ] |
| `StudyPlanner` calendar/list, forms, task sheets, recovery states | [ ] | [ ] | [ ] | [ ] |
| `PYQ` | [ ] | [ ] | [ ] | [ ] |
| `Tests` | [ ] | [ ] | [ ] | [ ] |
| `TestPlayer` | [ ] | [ ] | [ ] | [ ] |
| `TestResult` | [ ] | [ ] | [ ] | [ ] |
| `CurrentAffairs` | [ ] | [ ] | [ ] | [ ] |
| `Search` | [ ] | [ ] | [ ] | [ ] |
| `Settings` appearance, detail screens, pickers, dialogs | [ ] | [ ] | [ ] | [ ] |
| `AppGuide` | [ ] | [ ] | [ ] | [ ] |
| `Admin` and feedback management | [ ] | [ ] | [ ] | [ ] |
| `FocusCenter`, Focus settings, music selection | [ ] | [ ] | [ ] | [ ] |
| `FocusCompletion` | [ ] | [ ] | [ ] | [ ] |
| `FocusLock` | [ ] | [ ] | [ ] | [ ] |
| `Alarm` home, settings, themes, ringing, missions | [ ] | [ ] | [ ] | [ ] |

## Theme Mode and Platform Matrix

- [x] Code path: Light and Dark map to separate centralized palettes.
- [x] Code path: System mode resolves through `useColorScheme()` in both providers.
- [x] Code path: Store settings are the source for theme mode and survive through existing Store persistence architecture.
- [x] Component regression: Study Floor banner and chair card update immediately when the mounted provider changes Light to Dark.
- [ ] Runtime: switch Light ↔ Dark repeatedly on Dashboard, Notifications, Sakha AI, Library, and Settings while navigating.
- [ ] Runtime: System mode follows Android appearance changes while the app stays open.
- [ ] Runtime: cold restart confirms saved Light, Dark, and System preferences.
- [ ] Runtime: modal, dropdown, bottom sheet, nested navigation, keyboard, loading, empty, and error states in both modes.
- [ ] Runtime: Android status/navigation bar contrast, gesture navigation, three-button navigation, and no transition flashes.
- [ ] Runtime: Web preview screenshots and browser console.
- [ ] Build/device: Android APK build, install, and visual walkthrough.

## Findings and Remaining Review

- Root cause is not a broken central resolver: both theme providers consume the same persisted settings and resolve system mode. The visible inconsistencies come from individual UI branches retaining hand-authored surfaces/text instead of semantic tokens.
- Fixed in this pass: `components/StudyChairCard.tsx`, `components/StudyFloorGrid.tsx`, and the Statistics loading/error fallback in `screens/StatisticsScreen.tsx`.
- `screens/StudyPlannerScreen.tsx` retains historical `LIGHT_THEME`/`DARK_THEME` constants, but the rendered theme is currently built by `getPlannerTheme(tokens.colors, isDark)`; the historical objects are not selected by the screen.
- Remaining color literals must be classified per render path. Chart series, status badges, avatar colors, button foregrounds, focus artwork, and theme previews may be intentional; fixed screen/card/input surfaces and normal text are not. Do not blanket-replace semantic data colors or apply inversion/filter workarounds.
- No Android device or usable browser runtime was available in this audit session. Therefore no claim is made that every listed screen has passed visual testing or that APK/Web runtime validation is complete.

# Dark Theme Audit Checklist

## Architecture

- [x] ThemeProvider and resolved Light/Dark/System behavior inspected
- [x] Light and dark palettes inspected
- [x] Store persistence and theme setting mapping inspected
- [x] SSDS bridge synchronization inspected
- [x] NavigationContainer palette mapping inspected
- [x] Root status and navigation bar behavior inspected
- [ ] Android nav/status bar verified on a physical device
- [ ] Web theme visuals verified by Playwright screenshots

## Screens and routes

- [x] Dashboard / Home: source palette audit
- [x] Library and sub-screens: source palette audit
- [x] Groups and Study Hall: live shared-surface token tests
- [x] Direct messages and group chat: source palette audit
- [x] Sakha AI and history: source palette audit
- [x] Profile and Account: source palette audit
- [x] Statistics and Task Performance: source palette audit and fallback review
- [x] Notifications and Settings: source palette audit
- [x] Study Planner and scheduled tasks: source palette audit
- [x] Focus Centre and Settings: source palette audit
- [x] Focus Lock and native blocking surfaces: source palette audit
- [x] Alarm and Alarm Settings: source palette audit
- [x] Tests, Player, and Results: source palette audit
- [x] Notes, Books, Reader, PYQ, and Search: source palette audit
- [x] App Guide, Settings, and Admin: source palette audit
- [ ] Every route visually verified in Light/Dark/System

## Shared components

- [x] App shell and drawer surfaces
- [x] App header and overflow menu
- [x] Study Chair and Floor shared surfaces
- [x] Bottom sheets and modals
- [x] Popups and snackbars
- [x] Inputs, tabs, badges, selected states
- [x] Splash and brand intro
- [ ] Device visual regression screenshots

## Theme behavior

- [x] Light, Dark, and System resolution unit coverage
- [x] Theme bridge mapping unit coverage
- [x] Shared card live rerender coverage
- [x] Header live surface coverage
- [ ] Repeated navigation theme-switch visual test
- [ ] Persistence validated after device restart
- [ ] System appearance change validated on Android
- [ ] No white flash validated on Android and Web

## Validation

- [x] Focused theme Jest suites: 4 suites, 17 tests passed
- [x] Web export: `dist/index.html` and assets produced
- [ ] Repository lint: blocked by existing test Jest globals/type configuration
- [ ] Complete Jest: timed out at 120 seconds and not terminated cleanly
- [ ] Android APK build and physical-device validation

# Study Sakha Theme Architecture Decision

## Source of truth

- `lib/theme.tsx` owns the application Light/Dark/System resolution and semantic palette.
- `State.settings.themeMode` persists `light`, `dark`, or `system` in user-scoped storage.
- `ThemeProvider` resolves the active scheme from the Store setting and `useColorScheme()` for System mode.
- `SSDSThemeProvider` mirrors the same Store settings into the design-system provider. It must not introduce an independent theme state.
- React Navigation receives palette values for background, card, text, border, and primary colors.
- Root stack content, splash/brand intro chrome, status bar, and navigation bar consume the resolved scheme.

## Rules

- UI surfaces, text, borders, overlays, and controls use `useTheme().colors` or an SSDS token.
- Semantic status colors remain status colors in both themes.
- Avatar and brand artwork may keep fixed colors when they represent identity or imagery.
- Selected-state foreground text may use `#FFFFFF` or `colors.text` according to contrast, not as a parent surface.
- Do not add CSS filters, global inversion, or a second theme provider.
- Screen navigation must not cache a stale palette; rerender against the active provider value.

## Known fixes

- Shared Study Hall cards and floor banner use `colors.surface`, `colors.borderSubtle`, status backgrounds, and text tokens.
- Shared app-header overflow menu uses `colors.surface` and `colors.border` in both themes.
- Statistics fallback surfaces use the resolved palette in the main error branch.
- System mode follows `useColorScheme()` through `resolveThemeScheme()`.

## Verification boundary

- Automated Jest probes verify palette distinction, System resolution, bridge mapping, and live Light-to-Dark rerendering for shared components.
- Web export produced `dist/index.html` and assets in this environment.
- Physical Android device verification and Playwright visual screenshots remain required outside this container.

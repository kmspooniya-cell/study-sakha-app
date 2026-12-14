import { useCallback, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

export type WallpaperThemeId = 'white' | 'ivory' | 'frost' | 'silk' | 'mist' | 'stone';
export type WallpaperPatternId = 'doodles' | 'dots' | 'grid' | 'notebook' | 'none';

export interface ChatWallpaperSettings {
  theme: WallpaperThemeId;
  pattern: WallpaperPatternId;
  opacity: number; // 0 to 0.28 (default 0.11)
  depthEnabled: boolean; // default true
}

export const CHAT_WALLPAPER_STORAGE_KEY = '@study_sakha_chat_wallpaper_v1';
export const MAX_WALLPAPER_OPACITY = 0.28;
export const DEFAULT_WALLPAPER_OPACITY = 0.11;

export const DEFAULT_CHAT_WALLPAPER_SETTINGS: ChatWallpaperSettings = {
  theme: 'white',
  pattern: 'doodles',
  opacity: DEFAULT_WALLPAPER_OPACITY,
  depthEnabled: true,
};

export const WALLPAPER_THEME_ORDER: WallpaperThemeId[] = [
  'white',
  'ivory',
  'frost',
  'silk',
  'mist',
  'stone',
];

export const WALLPAPER_THEMES: Record<
  WallpaperThemeId,
  { label: string; light: [string, string]; dark: [string, string]; swatch: string; darkSwatch: string }
> = {
  white: {
    label: 'Pure White',
    light: ['#FFFFFF', '#FAFBFD'],
    dark: ['#0B0F17', '#0F141F'],
    swatch: '#FFFFFF',
    darkSwatch: '#0D121B',
  },
  ivory: {
    label: 'Ivory Paper',
    light: ['#FDFCF9', '#F8F6F0'],
    dark: ['#121110', '#171513'],
    swatch: '#FDFCF9',
    darkSwatch: '#151312',
  },
  frost: {
    label: 'Cool Frost',
    light: ['#FAFCFF', '#F3F6FA'],
    dark: ['#0D1117', '#0D1117'],
    swatch: '#F8FAFC',
    darkSwatch: '#0D1117',
  },
  silk: {
    label: 'Warm Silk',
    light: ['#FCFBF9', '#F4F2EE'],
    dark: ['#141312', '#141312'],
    swatch: '#FAF9F7',
    darkSwatch: '#141312',
  },
  mist: {
    label: 'Light Mist',
    light: ['#F2F4F7', '#F2F4F7'],
    dark: ['#11151E', '#11151E'],
    swatch: '#F2F4F7',
    darkSwatch: '#11151E',
  },
  stone: {
    label: 'Soft Stone',
    light: ['#F5F5F4', '#F5F5F4'],
    dark: ['#141413', '#141413'],
    swatch: '#F5F5F4',
    darkSwatch: '#141413',
  },
};

export const WALLPAPER_PATTERNS: { id: WallpaperPatternId; label: string }[] = [
  { id: 'doodles', label: 'Study Doodles' },
  { id: 'dots', label: 'Dot Matrix' },
  { id: 'grid', label: 'Swiss Grid' },
  { id: 'notebook', label: 'Notebook' },
  { id: 'none', label: 'Pure Blank' },
];

export const WALLPAPER_OPACITY_PRESETS: number[] = [0, 0.08, 0.11, 0.18, 0.25];

export function clampWallpaperOpacity(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_WALLPAPER_OPACITY;
  return Math.round(Math.min(MAX_WALLPAPER_OPACITY, Math.max(0, value)) * 100) / 100;
}

export function sanitizeChatWallpaperSettings(raw: unknown): ChatWallpaperSettings {
  if (!raw || typeof raw !== 'object') {
    return DEFAULT_CHAT_WALLPAPER_SETTINGS;
  }
  const candidate = raw as Partial<Record<keyof ChatWallpaperSettings, unknown>>;
  const theme =
    typeof candidate.theme === 'string' && candidate.theme in WALLPAPER_THEMES
      ? (candidate.theme as WallpaperThemeId)
      : DEFAULT_CHAT_WALLPAPER_SETTINGS.theme;
  const pattern =
    typeof candidate.pattern === 'string' &&
    WALLPAPER_PATTERNS.some((item) => item.id === candidate.pattern)
      ? (candidate.pattern as WallpaperPatternId)
      : DEFAULT_CHAT_WALLPAPER_SETTINGS.pattern;
  const opacity =
    typeof candidate.opacity === 'number'
      ? clampWallpaperOpacity(candidate.opacity)
      : DEFAULT_CHAT_WALLPAPER_SETTINGS.opacity;
  const depthEnabled =
    typeof candidate.depthEnabled === 'boolean'
      ? candidate.depthEnabled
      : DEFAULT_CHAT_WALLPAPER_SETTINGS.depthEnabled;

  return { theme, pattern, opacity, depthEnabled };
}

type WallpaperListener = (settings: ChatWallpaperSettings) => void;
const wallpaperListeners = new Set<WallpaperListener>();

function notifyWallpaperListeners(settings: ChatWallpaperSettings) {
  wallpaperListeners.forEach((listener) => {
    try {
      listener(settings);
    } catch {
      // Ignore listener errors so other chat views stay responsive.
    }
  });
}

export async function loadChatWallpaperSettings(): Promise<ChatWallpaperSettings> {
  try {
    const raw = await AsyncStorage.getItem(CHAT_WALLPAPER_STORAGE_KEY);
    if (!raw) return DEFAULT_CHAT_WALLPAPER_SETTINGS;
    return sanitizeChatWallpaperSettings(JSON.parse(raw) as unknown);
  } catch {
    return DEFAULT_CHAT_WALLPAPER_SETTINGS;
  }
}

export async function saveChatWallpaperSettings(settings: ChatWallpaperSettings): Promise<void> {
  const sanitized = sanitizeChatWallpaperSettings(settings);
  notifyWallpaperListeners(sanitized);
  try {
    await AsyncStorage.setItem(CHAT_WALLPAPER_STORAGE_KEY, JSON.stringify(sanitized));
  } catch {
    // Ignore storage write errors so customization stays responsive offline or in private browsing.
  }
}

export function useChatWallpaperSettings() {
  const [wallpaperSettings, setWallpaperSettings] = useState<ChatWallpaperSettings>(
    DEFAULT_CHAT_WALLPAPER_SETTINGS
  );

  useEffect(() => {
    let active = true;
    void loadChatWallpaperSettings().then((saved) => {
      if (active) setWallpaperSettings(saved);
    });
    const listener: WallpaperListener = (next) => {
      if (active) setWallpaperSettings(next);
    };
    wallpaperListeners.add(listener);
    return () => {
      active = false;
      wallpaperListeners.delete(listener);
    };
  }, []);

  const updateWallpaperSettings = useCallback((next: ChatWallpaperSettings) => {
    setWallpaperSettings(next);
    void saveChatWallpaperSettings(next);
  }, []);

  const resetWallpaperSettings = useCallback(() => {
    setWallpaperSettings(DEFAULT_CHAT_WALLPAPER_SETTINGS);
    void saveChatWallpaperSettings(DEFAULT_CHAT_WALLPAPER_SETTINGS);
  }, []);

  return {
    wallpaperSettings,
    updateWallpaperSettings,
    resetWallpaperSettings,
  };
}

import { Platform, type ViewStyle } from 'react-native';
import { useTheme } from '../../../lib/theme';
import type { BadgeTone, ThemeTokens } from './types';

export const LIGHT_THEME: ThemeTokens = {
  mode: 'light',
  primary: '#2B4C7E',
  primaryHover: '#213C66',
  primaryLight: '#EDF3FC',
  primaryInk: '#223E6B',
  primaryBorderSoft: 'rgba(43, 76, 126, 0.26)',
  primaryBorderLock: 'rgba(43, 76, 126, 0.34)',
  secondary: '#2E6F6B',
  secondaryHover: '#245A57',
  secondaryLight: '#E8F4F2',
  secondaryBorderSoft: 'rgba(46, 111, 107, 0.30)',
  accent: '#B87314',
  accentLight: '#FDF4E7',
  accentBorderSoft: 'rgba(184, 115, 20, 0.45)',
  bg: '#F5F7FA',
  surface: '#FFFFFF',
  surfaceMuted: '#F0F3F8',
  surfaceSubtle: '#F8FAFC',
  textPrimary: '#0F172A',
  textSecondary: '#475569',
  textMuted: '#64748B',
  border: '#E3E8F0',
  divider: '#EEF2F7',
  success: '#1E7E4E',
  successLight: '#EAF7F0',
  warning: '#B4690E',
  warningLight: '#FEF6E8',
  warningBorderSoft: 'rgba(180, 105, 14, 0.28)',
  danger: '#C63636',
  dangerLight: '#FDEEEE',
  dangerBorderSoft: 'rgba(198, 54, 54, 0.24)',
  purple: '#6D3CE8',
  purpleLight: '#F3EEFE',
  switchOffTrack: 'rgba(100, 116, 139, 0.28)',
  backdrop: 'rgba(15, 23, 42, 0.44)',
  shadowColor: '#0F172A',
  cardShadowOpacity: 0.04,
  elevatedShadowOpacity: 0.16,
};

export const DARK_THEME: ThemeTokens = {
  mode: 'dark',
  primary: '#4B7BC4',
  primaryHover: '#5C8AD0',
  primaryLight: '#17253B',
  primaryInk: '#A3C6F7',
  primaryBorderSoft: 'rgba(75, 123, 196, 0.32)',
  primaryBorderLock: 'rgba(75, 123, 196, 0.38)',
  secondary: '#3C948E',
  secondaryHover: '#49A6A0',
  secondaryLight: '#132A29',
  secondaryBorderSoft: 'rgba(60, 148, 142, 0.32)',
  accent: '#E29D3B',
  accentLight: '#2A2013',
  accentBorderSoft: 'rgba(226, 157, 59, 0.45)',
  bg: '#0B1018',
  surface: '#131B27',
  surfaceMuted: '#1A2434',
  surfaceSubtle: '#16202E',
  textPrimary: '#F1F5F9',
  textSecondary: '#B6C2D2',
  textMuted: '#8292A7',
  border: '#222F42',
  divider: '#1C2738',
  success: '#34B374',
  successLight: '#12291E',
  warning: '#E59B38',
  warningLight: '#2B2012',
  warningBorderSoft: 'rgba(229, 155, 56, 0.30)',
  danger: '#E65E5E',
  dangerLight: '#30191C',
  dangerBorderSoft: 'rgba(230, 94, 94, 0.28)',
  purple: '#A78BFA',
  purpleLight: '#231A3B',
  switchOffTrack: 'rgba(130, 146, 167, 0.28)',
  backdrop: 'rgba(4, 7, 12, 0.72)',
  shadowColor: '#000000',
  cardShadowOpacity: 0.32,
  elevatedShadowOpacity: 0.56,
};

export const FONT_MONO = Platform.select({
  ios: 'Menlo',
  android: 'monospace',
  default: 'monospace',
});

export function useTrustedControlTheme(): ThemeTokens {
  const { scheme } = useTheme();
  return scheme === 'dark' ? DARK_THEME : LIGHT_THEME;
}

export function getToneColors(theme: ThemeTokens, tone: BadgeTone): { bg: string; fg: string } {
  switch (tone) {
    case 'primary':
      return { bg: theme.primaryLight, fg: theme.primaryInk };
    case 'secondary':
      return { bg: theme.secondaryLight, fg: theme.secondary };
    case 'success':
      return { bg: theme.successLight, fg: theme.success };
    case 'warning':
      return { bg: theme.warningLight, fg: theme.warning };
    case 'danger':
      return { bg: theme.dangerLight, fg: theme.danger };
    case 'purple':
      return { bg: theme.purpleLight, fg: theme.purple };
    default:
      return { bg: theme.surfaceMuted, fg: theme.textSecondary };
  }
}

export function cardShadow(theme: ThemeTokens): ViewStyle {
  return {
    shadowColor: theme.shadowColor,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: theme.cardShadowOpacity,
    shadowRadius: 8,
    elevation: theme.mode === 'dark' ? 3 : 2,
  };
}

export function elevatedShadow(theme: ThemeTokens): ViewStyle {
  return {
    shadowColor: theme.shadowColor,
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: theme.elevatedShadowOpacity,
    shadowRadius: 28,
    elevation: 16,
  };
}

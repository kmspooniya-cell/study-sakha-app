import { useTheme } from '../../../lib/theme';
import { useSSDSTheme } from '../../../lib/ssds';
import { SkinId, StudiconId } from './types';

export const COLORS = {
  bg: '#F5F7FB',
  surface: '#FFFFFF',
  surfaceMuted: '#F1F5F9',
  primary: '#2563EB',
  primarySoft: '#EFF6FF',
  primaryBorder: '#BFDBFE',
  ink: '#0F172A',
  inkSecondary: '#334155',
  muted: '#64748B',
  border: '#E2E8F0',
  divider: '#F1F5F9',
  success: '#16A34A',
  successSoft: '#DCFCE7',
  warning: '#D97706',
  warningSoft: '#FEF3C7',
  danger: '#DC2626',
  dangerSoft: '#FEF2F2',
  dangerBorder: '#FECACA',
  purple: '#7C3AED',
  purpleSoft: '#F3E8FF',
  teal: '#0D9488',
  tealSoft: '#CCFBF1',
};

export const DARK_COLORS: typeof COLORS = {
  bg: '#0D1117',
  surface: '#161C26',
  surfaceMuted: '#1B222E',
  primary: '#6B9CE8',
  primarySoft: '#1B283D',
  primaryBorder: '#2C446B',
  ink: '#F1F5F9',
  inkSecondary: '#CBD5E1',
  muted: '#8592A6',
  border: '#263040',
  divider: '#1E2634',
  success: '#3FB97C',
  successSoft: '#132B20',
  warning: '#E5A13E',
  warningSoft: '#2D2212',
  danger: '#E86161',
  dangerSoft: '#2E1618',
  dangerBorder: '#5B2528',
  purple: '#9B8CFF',
  purpleSoft: '#241D44',
  teal: '#4FB0A8',
  tealSoft: '#172E2C',
};

export function useGroupColors(): typeof COLORS {
  const legacyTheme = useTheme();
  let ssds: ReturnType<typeof useSSDSTheme>['tokens']['colors'] | null = null;
  try {
    ssds = useSSDSTheme().tokens.colors;
  } catch {
    // Settings screens are also rendered in isolated tests without the SSDS provider.
  }
  if (!ssds) {
    const c = legacyTheme.colors;
    return {
      bg: c.bg,
      surface: c.surface,
      surfaceMuted: c.surfaceAlt,
      primary: c.blue,
      primarySoft: c.tint,
      primaryBorder: c.border,
      ink: c.text,
      inkSecondary: c.textMuted,
      muted: c.textFaint,
      border: c.border,
      divider: c.separator,
      success: c.green,
      successSoft: c.successBackground,
      warning: c.amber,
      warningSoft: c.warningBackground,
      danger: c.danger,
      dangerSoft: c.dangerBackground,
      dangerBorder: c.danger,
      purple: c.violet,
      purpleSoft: c.accentSoft,
      teal: c.teal,
      tealSoft: c.tealTint,
    };
  }
  return {
    bg: ssds.background,
    surface: ssds.surface,
    surfaceMuted: ssds.surfaceSecondary,
    primary: ssds.primary,
    primarySoft: ssds.primaryLight,
    primaryBorder: ssds.borderSelected,
    ink: ssds.textPrimary,
    inkSecondary: ssds.textSecondary,
    muted: ssds.textTertiary,
    border: ssds.border,
    divider: ssds.divider,
    success: ssds.success,
    successSoft: ssds.successBackground,
    warning: ssds.warning,
    warningSoft: ssds.warningBackground,
    danger: ssds.danger,
    dangerSoft: ssds.dangerBackground,
    dangerBorder: ssds.danger,
    purple: ssds.accent,
    purpleSoft: ssds.accentSoft,
    teal: ssds.secondary,
    tealSoft: ssds.secondaryLight,
  };
}

export interface SkinConfig {
  id: SkinId;
  name: string;
  bg: string;
  border: string;
  accent: string;
}

export const SKINS: SkinConfig[] = [
  { id: 'sakura', name: 'Sakura Blush', bg: '#FDF2F8', border: '#FBCFE8', accent: '#DB2777' },
  { id: 'alpine', name: 'Alpine Mist', bg: '#EFF6FF', border: '#BFDBFE', accent: '#2563EB' },
  { id: 'mint', name: 'Nordic Mint', bg: '#ECFDF5', border: '#A7F3D0', accent: '#059669' },
  { id: 'indigo', name: 'Twilight Ink', bg: '#EEF2FF', border: '#C7D2FE', accent: '#4F46E5' },
  { id: 'sand', name: 'Warm Sand', bg: '#FFFBEB', border: '#FDE68A', accent: '#D97706' },
];

export interface StudiconConfig {
  id: StudiconId;
  label: string;
  color: string;
  iconName: 'desktop-outline' | 'glasses-outline' | 'book-outline' | 'timer-outline' | 'library-outline';
}

export const STUDICONS: StudiconConfig[] = [
  { id: 'desk', label: 'Desk & Lamp', color: '#111827', iconName: 'desktop-outline' },
  { id: 'owl', label: 'Owl Scholar', color: '#111827', iconName: 'glasses-outline' },
  { id: 'reader', label: 'Focused Reader', color: '#111827', iconName: 'book-outline' },
  { id: 'timer', label: 'Timer Pro', color: '#111827', iconName: 'timer-outline' },
  { id: 'books', label: 'Night Books', color: '#111827', iconName: 'library-outline' },
];

export const EXAM_CATEGORIES = [
  'State PSC',
  'UPSC CSE',
  'SSC & Railways',
  'Banking & Insurance',
  'Teaching / B.Ed',
  'NEET / JEE',
  'University / College',
  'General Focus',
];

export const getSkinById = (id: SkinId): SkinConfig =>
  SKINS.find((s) => s.id === id) ?? SKINS[0];

export const getStudiconById = (id: StudiconId): StudiconConfig =>
  STUDICONS.find((s) => s.id === id) ?? STUDICONS[0];

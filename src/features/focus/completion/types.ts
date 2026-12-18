export type CompletionLanguage = 'hinglish' | 'english';

export type CompletionTierKey = 'tier1' | 'tier2' | 'tier3' | 'tier4';

export type TierIconName = 'flame' | 'bolt' | 'star' | 'check';

export interface TierVisualConfig {
  key: CompletionTierKey;
  min: number;
  max: number;
  icon: TierIconName;
  ringStops: [string, string, string];
  glowColor: string;
  haloColor: string;
  badgeGradient: [string, string, string];
  badgeShadow: string;
  sliderFill: string;
  pillBgLight: string;
  pillTextLight: string;
  pillBgDark: string;
  pillTextDark: string;
  barColor: string;
}

export interface TierGreetingCopy {
  title: string;
  subtitle: string;
  paceLabel: string;
}

export interface FocusCompletionParams {
  /** Completion percentage from 1 to 100 */
  initialCompletion?: number;
  /** Planned session duration in minutes (e.g. 25, 45, 60, 90) */
  plannedMinutes?: number;
  /** Exact focused duration in seconds; if omitted, derived from completion % and plannedMinutes */
  focusedSeconds?: number;
  /** Current active streak count prior to completing today's 100% goal */
  currentStreakDays?: number;
  /** 7-day history flags [Mon..Sun] for previous days */
  weeklyStreakHistory?: [boolean, boolean, boolean, boolean, boolean, boolean, boolean];
  /** Initial language mode */
  initialLanguage?: CompletionLanguage;
  /** Sync with Study Sakha ThemeProvider */
  isDark?: boolean;
  /** Enable prototype top test controls (Dark/Lang/Sound/Replay/1-100% slider) */
  showTestControls?: boolean;
}

export interface FocusCompletionScreenProps extends FocusCompletionParams {
  /** Optional React Navigation route prop */
  route?: {
    params?: FocusCompletionParams;
  };
  onStartAnotherSession?: () => void;
  onResumeSession?: (currentCompletion: number) => void;
  onMarkCompleted?: (finalFocusedSeconds: number) => void;
  onPressStatistics?: () => void;
  onPressShare?: () => void;
  onPressHome?: () => void;
  /** Optional audio hook (e.g. expo-av / expo-audio chime) */
  onPlayChime?: () => void;
}

import {
  CompletionLanguage,
  CompletionTierKey,
  TierGreetingCopy,
  TierVisualConfig,
} from './types';

export const PLANNED_MINUTE_PRESETS = [25, 45, 60, 90] as const;

export const DAY_LABELS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as const;

export const TIER_CONFIGS: Record<CompletionTierKey, TierVisualConfig> = {
  tier1: {
    key: 'tier1',
    min: 1,
    max: 25,
    icon: 'flame',
    ringStops: ['#FDBA74', '#F97316', '#EA580C'],
    glowColor: 'rgba(249, 115, 22, 0.36)',
    haloColor: 'rgba(251, 146, 60, 0.22)',
    badgeGradient: ['#FB923C', '#F97316', '#EA580C'],
    badgeShadow: '#EA580C',
    sliderFill: '#F97316',
    pillBgLight: '#FFF7ED',
    pillTextLight: '#C2410C',
    pillBgDark: 'rgba(249, 115, 22, 0.2)',
    pillTextDark: '#FDBA74',
    barColor: '#F97316',
  },
  tier2: {
    key: 'tier2',
    min: 26,
    max: 50,
    icon: 'bolt',
    ringStops: ['#7DD3FC', '#38BDF8', '#2563EB'],
    glowColor: 'rgba(37, 99, 235, 0.34)',
    haloColor: 'rgba(56, 189, 248, 0.22)',
    badgeGradient: ['#38BDF8', '#2563EB', '#1D4ED8'],
    badgeShadow: '#2563EB',
    sliderFill: '#2563EB',
    pillBgLight: '#EFF6FF',
    pillTextLight: '#1D4ED8',
    pillBgDark: 'rgba(37, 99, 235, 0.22)',
    pillTextDark: '#93C5FD',
    barColor: '#2563EB',
  },
  tier3: {
    key: 'tier3',
    min: 51,
    max: 75,
    icon: 'star',
    ringStops: ['#C4B5FD', '#A78BFA', '#7C3AED'],
    glowColor: 'rgba(124, 58, 237, 0.35)',
    haloColor: 'rgba(167, 139, 250, 0.22)',
    badgeGradient: ['#A78BFA', '#7C3AED', '#6D28D9'],
    badgeShadow: '#7C3AED',
    sliderFill: '#7C3AED',
    pillBgLight: '#F5F3FF',
    pillTextLight: '#6D28D9',
    pillBgDark: 'rgba(124, 58, 237, 0.22)',
    pillTextDark: '#DDD6FE',
    barColor: '#7C3AED',
  },
  tier4: {
    key: 'tier4',
    min: 76,
    max: 100,
    icon: 'check',
    ringStops: ['#6EE7B7', '#34D399', '#059669'],
    glowColor: 'rgba(16, 185, 129, 0.36)',
    haloColor: 'rgba(52, 211, 153, 0.20)',
    badgeGradient: ['#34D399', '#10B981', '#059669'],
    badgeShadow: '#059669',
    sliderFill: '#10B981',
    pillBgLight: '#ECFDF5',
    pillTextLight: '#047857',
    pillBgDark: 'rgba(16, 185, 129, 0.22)',
    pillTextDark: '#6EE7B7',
    barColor: '#10B981',
  },
};

export const TIER_GREETINGS: Record<
  CompletionLanguage,
  Record<CompletionTierKey, TierGreetingCopy>
> = {
  hinglish: {
    tier1: {
      title: 'Achhi Shuruaat Ki!',
      subtitle: 'Pehla kadam sabse mushkil hota hai — momentum ab ban raha hai!',
      paceLabel: 'Warming Up',
    },
    tier2: {
      title: 'Aadha Safar Tay!',
      subtitle: 'Badhiya rhythm ban gaya hai — thoda aur push aur goal aapka!',
      paceLabel: 'Building Rhythm',
    },
    tier3: {
      title: 'Shandaar Focus Raha!',
      subtitle: 'Deep consistency unlock ho gayi — peak mastery ke bilkul kareeb!',
      paceLabel: 'Steady Pace',
    },
    tier4: {
      title: 'Zabardast! 100% Focus Pura!',
      subtitle: 'Pura session bina bhatke complete kiya — aaj aapne kamaal kar diya!',
      paceLabel: 'Peak Flow',
    },
  },
  english: {
    tier1: {
      title: 'Great Start Today!',
      subtitle: 'The first step is always the hardest — your momentum is building!',
      paceLabel: 'Warming Up',
    },
    tier2: {
      title: 'Halfway Milestone!',
      subtitle: 'Strong rhythm locked in — a little more focus and the goal is yours!',
      paceLabel: 'Building Rhythm',
    },
    tier3: {
      title: 'Strong Focus Zone!',
      subtitle: 'Deep consistency unlocked — right near peak mastery!',
      paceLabel: 'Steady Pace',
    },
    tier4: {
      title: 'Outstanding! 100% Complete!',
      subtitle: 'Zero distractions across the entire session — truly remarkable work!',
      paceLabel: 'Peak Flow',
    },
  },
};

export const UI_LABELS: Record<
  CompletionLanguage,
  {
    focusedTime: string;
    streak: string;
    plusOneToday: string;
    days: string;
    startAnother: string;
    resume: string;
    markCompleted: string;
    statistics: string;
    share: string;
    home: string;
    toastMarked: string;
    toastResuming: string;
    toastStarting: string;
    toastStats: string;
    toastShare: string;
    toastHome: string;
    toastPlanUpdated: string;
  }
> = {
  hinglish: {
    focusedTime: 'FOCUSED TIME',
    streak: 'STREAK',
    plusOneToday: '+1 Today',
    days: 'Days',
    startAnother: 'Start Another Session',
    resume: 'Resume',
    markCompleted: 'Mark as Completed',
    statistics: 'Statistics',
    share: 'Share',
    home: 'Home',
    toastMarked: 'Session 100% complete mark ho gaya!',
    toastResuming: 'Focus session resume ho raha hai...',
    toastStarting: 'Naya focus session start ho raha hai...',
    toastStats: 'Statistics screen khul rahi hai...',
    toastShare: 'Share options taiyaar hain...',
    toastHome: 'Home par wapas ja rahe hain...',
    toastPlanUpdated: 'Planned duration update ho gaya',
  },
  english: {
    focusedTime: 'FOCUSED TIME',
    streak: 'STREAK',
    plusOneToday: '+1 Today',
    days: 'Days',
    startAnother: 'Start Another Session',
    resume: 'Resume',
    markCompleted: 'Mark as Completed',
    statistics: 'Statistics',
    share: 'Share',
    home: 'Home',
    toastMarked: 'Session marked as 100% completed!',
    toastResuming: 'Resuming focus session...',
    toastStarting: 'Starting another focus session...',
    toastStats: 'Opening session statistics...',
    toastShare: 'Preparing share card...',
    toastHome: 'Returning to Home...',
    toastPlanUpdated: 'Planned duration updated',
  },
};

export function clampPercentage(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.max(1, Math.min(100, Math.round(value)));
}

export function getTierForCompletion(percentage: number): TierVisualConfig {
  const pct = clampPercentage(percentage);
  if (pct <= 25) return TIER_CONFIGS.tier1;
  if (pct <= 50) return TIER_CONFIGS.tier2;
  if (pct <= 75) return TIER_CONFIGS.tier3;
  return TIER_CONFIGS.tier4;
}

export function formatFocusedDuration(totalSeconds: number): string {
  const safeSeconds = Math.max(0, Math.round(totalSeconds));
  const mins = Math.floor(safeSeconds / 60);
  const secs = safeSeconds % 60;
  if (mins === 0) return `${secs}s`;
  if (secs === 0) return `${mins} min`;
  return `${mins}m ${secs}s`;
}

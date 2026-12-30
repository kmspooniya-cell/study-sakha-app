export type AppFilterType = 'all' | 'blocked' | 'allowed' | 'limited';
export type AppManagementMode = 'normal' | 'focus';

export interface InternetProtectionState {
  enabled: boolean;
  vpnPermissionGranted: boolean;
  vpnRunning: boolean;
  vpnDisconnected: boolean;
  activeBlockedCount: number;
  vpnConnected?: boolean;
  networkFilteringReady?: boolean;
  protectionState?: string;
  lastSuccessfulVerification?: number;
  activeSessionId?: string;
}

export interface ManagedAppLike {
  packageName: string;
  appName: string;
  normalBlocked: boolean;
  focusBlocked: boolean;
  dailyLimitMinutes: number | null;
  isStudySakha?: boolean;
}

export interface AppBadgeDisplay {
  text: string;
  tone: 'green' | 'red' | 'amber' | 'blue';
  isEffectiveBlocked: boolean;
  isExcluded: boolean;
}

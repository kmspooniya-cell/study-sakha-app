import { NativeEventEmitter, NativeModules, Platform } from 'react-native';
import type { PlannerScheduleItem } from './plannerSchedule';

export type InstalledFocusApp = {
  packageId: string;
  name: string;
  iconBase64?: string;
  category?: string;
  isSystemApp?: boolean;
};

export type ReminderSuspendDuration = 'rest_of_day' | 'till_tomorrow' | '7_days';

export type FocusAppUsage = {
  packageId: string;
  dailyMins: number;
  usedMs?: number;
  limitMins?: number;
  suspendedUntilMs?: number;
  suspensionDuration?: string;
};

export type ReminderSuspensionInfo = {
  packageId: string;
  duration: ReminderSuspendDuration | string;
  createdAtMs: number;
  suspendedUntilMs: number;
};

export type EmergencyAccessPass = {
  id: string;
  packageId: string;
  appName: string;
  grantedAtMs: number;
  expiresAtMs: number;
  durationMs: number;
  source?: string;
};

export type EmergencyAccessState = {
  dateKey: string;
  usedToday: number;
  maxDailyUses: number;
  activePass?: EmergencyAccessPass | null;
  history?: EmergencyAccessPass[];
};

export type EmergencyGrantResult = {
  granted: boolean;
  reusedExisting?: boolean;
  reason?: string;
  remainingUses: number;
  activePass?: EmergencyAccessPass;
  state?: EmergencyAccessState;
};

export type NativeBlockingSession = {
  id: string;
  userId: string;
  startedAt: number;
  endsAt: number;
  packageIds: string[];
  allowedPackageIds?: string[];
  strategy?: 'block' | 'allow';
  status: 'active' | 'paused' | 'completed' | 'stopped';
  pausedRemainingMs?: number;
  pausedAt?: number;
  emergencyExit?: boolean;
};

export type ReturnButtonSettings = {
  enabled: boolean;
  side: 'left' | 'right';
  yPercent: number;
};

export type PendingFocusCompletion = {
  id: string;
  userId: string;
  startedAt: number;
  endsAt: number;
  completedAt: number;
  packageIds: string[];
  strategy?: 'block' | 'allow';
};

export type BlockingStatus = {
  available: boolean;
  accessibilityPermissionGranted?: boolean;
  accessibilityEnabled: boolean;
  accessibilityServiceState?: 'disabled' | 'initializing' | 'connected' | 'disconnected' | 'initialization_failed';
  accessibilityServiceError?: string;
  usageAccessEnabled: boolean;
  exactAlarmEnabled?: boolean;
  notificationsEnabled?: boolean;
  batteryOptimizationIgnored?: boolean;
  dndAccessEnabled?: boolean;
  androidApiLevel?: number;
  deviceManufacturer?: string;
  serviceRunning: boolean;
  activeSession: NativeBlockingSession | null;
  blockedAttemptsToday?: number;
  manualProtectionEnabled?: boolean;
  manualBlockingActive?: boolean;
  scheduledProtectionEnabled?: boolean;
  scheduledBlockingActive?: boolean;
  trustedControlLocked?: boolean;
  usageLimitBlockingActive?: boolean;
  blockingActivityLaunchFailed?: boolean;
  appBlockingActive?: boolean;
  focusSessionActive?: boolean;
  activeSessionId?: string;
  protectionIntegrity?: boolean;
};

export type FocusLockSchedule = {
  id: string;
  date: string;
  rangeFrom?: string;
  rangeUntil?: string;
  startTime: string;
  endTime: string;
  recurrence?: 'none' | 'daily' | 'weekly' | 'monthly' | 'yearly';
  repeatDays?: number[];
  repeatUntil?: string;
  strategy: 'block' | 'allow';
  packageIds: string[];
  allowedPackageIds?: string[];
};

function isValidScheduleDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const [, year, month, day] = match.map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function isValidScheduleTime(value: string): boolean {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value);
  if (!match) return false;
  const [, hour, minute] = match.map(Number);
  return hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59;
}

export function buildFocusLockSchedules(
  items: PlannerScheduleItem[],
  selectedAppIds: string[],
  strategy: 'block' | 'allow',
): FocusLockSchedule[] {
  if (selectedAppIds.length === 0) return [];
  return items.flatMap((item) => {
    const category = item.category.toLowerCase();
    const startTime = item.startTime || item.time || '';
    const endTime = item.endTime || '';
    const date = item.rangeFrom || item.date || item.fromDate || '';
    const endDate = item.rangeUntil || item.repeatUntil || '';
    if (
      (category !== 'tasks' && category !== 'classes') ||
      !isValidScheduleDate(date) ||
      !isValidScheduleTime(startTime) ||
      !isValidScheduleTime(endTime) ||
      (endDate !== '' && (!isValidScheduleDate(endDate) || endDate < date)) ||
      !['none', 'daily', 'weekly', 'monthly', 'yearly'].includes(item.recurrence ?? 'none')
    ) return [];
    return [{
      id: item.id,
      date,
      rangeFrom: item.rangeFrom,
      rangeUntil: item.rangeUntil,
      startTime,
      endTime,
      recurrence: (item.recurrence ?? 'none') as FocusLockSchedule['recurrence'],
      repeatDays: item.repeatDays,
      repeatUntil: item.repeatUntil,
      strategy,
      packageIds: strategy === 'block' ? [...selectedAppIds] : [],
      allowedPackageIds: strategy === 'allow' ? [...selectedAppIds] : undefined,
    }];
  });
}

export type FocusLockEventName =
  | 'onBlockingStarted'
  | 'onBlockingPaused'
  | 'onBlockingStopped'
  | 'onBlockedAppDetected'
  | 'onSessionExpired'
  | 'onEmergencyAccessExpired'
  | 'onPermissionChanged'
  | 'onServiceStateChanged'
  | 'onBlockingError'
  | 'onAppRedirected';

type FocusLockModule = {
  getInstalledApps(): Promise<InstalledFocusApp[]>;
  launchApp?(packageId: string): Promise<void>;
  getReturnButtonSettings?(): Promise<ReturnButtonSettings>;
  setReturnButtonSettings?(settings: ReturnButtonSettings): Promise<void>;
  getUsageStats(): Promise<FocusAppUsage[]>;
  getBlockingStatus(): Promise<BlockingStatus>;
  setActiveUser?(userId: string): Promise<void>;
  setTrustedControlState?(config: {
    userId: string;
    locked: boolean;
    controllerId?: string;
  }): Promise<void>;
  openAccessibilitySettings(): Promise<void>;
  openAppInfoSettings?(): Promise<void>;
  requestAccessibilityPermission(): Promise<void>;
  openUsageAccessSettings(): Promise<void>;
  openExactAlarmSettings?(): Promise<void>;
  openNotificationSettings?(): Promise<void>;
  openBatteryOptimizationSettings?(): Promise<void>;
  openDndSettings?(): Promise<void>;
  setDndEnabled?(enabled: boolean): Promise<boolean>;
  setRestartRecoveryEnabled?(enabled: boolean): Promise<void>;
  isAccessibilityEnabled(): Promise<boolean>;
  startBlockingSession(config: {
    sessionId: string;
    userId: string;
    startedAt: number;
    endsAt: number;
    packageIds: string[];
    allowedPackageIds?: string[];
    strategy?: 'block' | 'allow';
  }): Promise<NativeBlockingSession>;
  pauseBlockingSession?(sessionId: string): Promise<NativeBlockingSession>;
  resumeBlockingSession?(sessionId: string): Promise<NativeBlockingSession>;
  stopBlockingSession(sessionId: string, emergencyExit?: boolean): Promise<NativeBlockingSession | null>;
  getActiveSession(): Promise<NativeBlockingSession | null>;
  getRemainingTime(): Promise<number>;
  getBlockedPackages(): Promise<string[]>;
  peekPendingCompletions?(): Promise<PendingFocusCompletion[]>;
  acknowledgePendingCompletions?(sessionIds: string[]): Promise<void>;
  consumePendingCompletions?(): Promise<PendingFocusCompletion[]>;
  addBlockedPackage(packageId: string): Promise<string[]>;
  removeBlockedPackage(packageId: string): Promise<string[]>;
  setAppUsageLimits?(limits: Record<string, number>, userId: string): Promise<void>;
  getAppUsageLimits?(userId: string): Promise<Record<string, number>>;
  setManualProtection?(config: {
    userId: string;
    enabled: boolean;
    strategy: 'block' | 'allow';
    packageIds: string[];
    allowedPackageIds?: string[];
    trustedControlSync?: boolean;
  }): Promise<void>;
  setScheduledProtection?(config: {
    userId: string;
    enabled: boolean;
    schedules: FocusLockSchedule[];
    trustedControlSync?: boolean;
  }): Promise<void>;
  syncNormalSchedules?(schedulesJson: string): Promise<void>;
  suspendAppReminder?(packageId: string, duration: ReminderSuspendDuration): Promise<ReminderSuspensionInfo>;
  clearAppReminderSuspension?(packageId: string): Promise<void>;
  getReminderSuspensions?(): Promise<Record<string, ReminderSuspensionInfo>>;
  setStrictModePolicy?(policy: {
    strictLevel: number;
    pinProtection: boolean;
    hasConfiguredPin: boolean;
    limitEmergencyExits: boolean;
  }): Promise<void>;
  updateActiveSessionApps?(config: {
    strategy: 'block' | 'allow';
    packageIds: string[];
    allowedPackageIds?: string[];
  }): Promise<NativeBlockingSession>;
  requestEmergencyAccess?(packageId: string, source?: string): Promise<EmergencyGrantResult>;
  getEmergencyAccessState?(): Promise<EmergencyAccessState>;
};

const nativeModule = Platform.OS === 'android'
  ? (NativeModules.StudySakhaFocusLock as FocusLockModule | undefined)
  : undefined;

export const focusLockNative = nativeModule;
export const focusLockEvents = nativeModule && new NativeEventEmitter(NativeModules.StudySakhaFocusLock);

export function isFocusLockNativeAvailable() {
  return Boolean(nativeModule);
}

export { getAccessibilityServiceHealth } from './focusLockHealth';

export function subscribeFocusLockEvent(name: FocusLockEventName, listener: (payload: unknown) => void) {
  if (!focusLockEvents) return () => undefined;
  const subscription = focusLockEvents.addListener(name, listener);
  return () => subscription.remove();
}

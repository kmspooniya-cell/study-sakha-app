import type {
  AppBadgeDisplay,
  AppFilterType,
  AppManagementMode,
  InternetProtectionState,
  ManagedAppLike,
} from '../types/internetProtection';

export function getEffectiveInternetBlockedPackages(apps: ManagedAppLike[], focusActive: boolean): string[] {
  return apps
    .filter((app) => !app.isStudySakha)
    .filter((app) => focusActive ? app.normalBlocked || app.focusBlocked : app.normalBlocked)
    .map((app) => app.packageName);
}

export function getAppStatusBadge(app: ManagedAppLike, mode: AppManagementMode, netState: InternetProtectionState): AppBadgeDisplay {
  if (app.isStudySakha) return { text: 'Allowed • Excluded', tone: 'blue', isEffectiveBlocked: false, isExcluded: true };
  const inherited = mode === 'focus' && app.normalBlocked && !app.focusBlocked;
  const blocked = mode === 'focus' ? app.normalBlocked || app.focusBlocked : app.normalBlocked;
  if (!blocked) return { text: 'Allowed', tone: 'green', isEffectiveBlocked: false, isExcluded: false };
  const label = inherited ? 'Normal Blocked' : 'Blocked';
  if (!netState.enabled) return { text: label, tone: 'red', isEffectiveBlocked: true, isExcluded: false };
  if (!netState.vpnPermissionGranted || netState.vpnDisconnected || !netState.vpnRunning) {
    return { text: `${label} • Net Unprotected`, tone: 'amber', isEffectiveBlocked: true, isExcluded: false };
  }
  return { text: `${label} • No Net`, tone: 'red', isEffectiveBlocked: true, isExcluded: false };
}

export function filterManagedApps<T extends ManagedAppLike>(apps: T[], mode: AppManagementMode, query: string, filter: AppFilterType): T[] {
  const normalized = query.trim().toLowerCase();
  return apps.filter((app) => {
    if (normalized && !`${app.appName} ${app.packageName}`.toLowerCase().includes(normalized)) return false;
    const blocked = mode === 'focus' ? app.normalBlocked || app.focusBlocked : app.normalBlocked;
    if (filter === 'blocked') return !app.isStudySakha && blocked;
    if (filter === 'allowed') return Boolean(app.isStudySakha) || !blocked;
    if (filter === 'limited') return app.dailyLimitMinutes !== null && app.dailyLimitMinutes > 0;
    return true;
  });
}

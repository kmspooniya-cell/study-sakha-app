export type ThemeMode = 'light' | 'dark';

export type BadgeTone =
  | 'primary'
  | 'secondary'
  | 'success'
  | 'warning'
  | 'danger'
  | 'purple'
  | 'muted';

export type AuthStatus =
  | 'NOT_CONFIGURED'
  | 'REQUEST_SENT'
  | 'REQUEST_PENDING'
  | 'REQUEST_DECLINED'
  | 'ACTIVE'
  | 'CONTROLLER_OFFLINE'
  | 'SYNC_PENDING'
  | 'REVOKED'
  | 'CONTROLLER_UNAVAILABLE';

export type HubTab = 'my_controller' | 'people_i_control' | 'requests';
export type DashboardTab = 'apps' | 'schedule' | 'rules' | 'uninstall';
export type AppFilter = 'all' | 'blocked' | 'allowed';
export type ReadOnlyDetailType = 'blocked_apps' | 'schedule' | 'rules' | 'status';
export type ToastTone = 'default' | 'success' | 'warning' | 'danger' | 'primary';

export interface Student {
  id: string;
  name: string;
  shortName: string;
  initials: string;
  username: string;
  avatarBg: string;
}

export type AppCatalogStatus =
  | 'not_synced'
  | 'discovering'
  | 'synchronized'
  | 'no_apps'
  | 'permission_unavailable'
  | 'discovery_failed'
  | 'sync_pending';

export interface AppCatalogItem {
  id: string;
  packageId?: string;
  name: string;
  category: string;
  color: string;
  abbr: string;
  iconBase64?: string;
  isSystemApp?: boolean;
  blocked: boolean;
  permanentlyProtected?: boolean;
}

export interface StudentConfig {
  studentId: string;
  apps: AppCatalogItem[];
  catalogStatus?: AppCatalogStatus;
  catalogSyncedAt?: string | null;
  catalogError?: string | null;
  catalogPlatform?: string | null;
  blockingMode: string;
  focusLockEnabled: boolean;
  scheduledProtection: boolean;
  durationMinutes: number;
  startTime: string;
  endTime: string;
  repeatDays: string[];
  uninstallBlocked: boolean;
}

export interface AuthorizationRecord {
  authorization_id: string;
  student_user_id: string;
  controller_user_id: string;
  status: AuthStatus;
  requested_at: string;
  accepted_at: string | null;
  revoked_at: string | null;
  last_synced_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface RevokedInfo {
  studentName: string;
  studentUsername: string;
  revokedAt: string;
}

export interface ThemeTokens {
  mode: ThemeMode;
  primary: string;
  primaryHover: string;
  primaryLight: string;
  primaryInk: string;
  primaryBorderSoft: string;
  primaryBorderLock: string;
  secondary: string;
  secondaryHover: string;
  secondaryLight: string;
  secondaryBorderSoft: string;
  accent: string;
  accentLight: string;
  accentBorderSoft: string;
  bg: string;
  surface: string;
  surfaceMuted: string;
  surfaceSubtle: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  border: string;
  divider: string;
  success: string;
  successLight: string;
  warning: string;
  warningLight: string;
  warningBorderSoft: string;
  danger: string;
  dangerLight: string;
  dangerBorderSoft: string;
  purple: string;
  purpleLight: string;
  switchOffTrack: string;
  backdrop: string;
  shadowColor: string;
  cardShadowOpacity: number;
  elevatedShadowOpacity: number;
}

export type IconName =
  | 'sun'
  | 'moon'
  | 'arrowLeft'
  | 'arrowRight'
  | 'chevronRight'
  | 'shieldLock'
  | 'shieldCheck'
  | 'lock'
  | 'smartphone'
  | 'barChart'
  | 'globe'
  | 'cpu'
  | 'wifiOff'
  | 'refresh'
  | 'alert'
  | 'calendar'
  | 'sliders'
  | 'clock'
  | 'xCircle'
  | 'checkCircle'
  | 'search'
  | 'users'
  | 'grid'
  | 'check'
  | 'chevronDown';

export type ActiveModalState =
  | { type: 'none' }
  | { type: 'locked_explanation'; settingName: string }
  | { type: 'confirm_auth'; candidate: Student }
  | { type: 'read_only_detail'; detailType: ReadOnlyDetailType }
  | { type: 'accept_confirm'; authId: string }
  | { type: 'decline_confirm'; authId: string }
  | { type: 'revoke_confirm'; authId: string };

export interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
}

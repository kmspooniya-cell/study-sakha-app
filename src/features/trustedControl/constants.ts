import type { AppCatalogItem, AuthStatus, BadgeTone, Student, StudentConfig } from './types';

export const AUTH_STATES: Record<AuthStatus, AuthStatus> = {
  NOT_CONFIGURED: 'NOT_CONFIGURED',
  REQUEST_SENT: 'REQUEST_SENT',
  REQUEST_PENDING: 'REQUEST_PENDING',
  REQUEST_DECLINED: 'REQUEST_DECLINED',
  ACTIVE: 'ACTIVE',
  CONTROLLER_OFFLINE: 'CONTROLLER_OFFLINE',
  SYNC_PENDING: 'SYNC_PENDING',
  REVOKED: 'REVOKED',
  CONTROLLER_UNAVAILABLE: 'CONTROLLER_UNAVAILABLE',
};

export const LOCKED_STUDENT_STATES: AuthStatus[] = [
  AUTH_STATES.ACTIVE,
  AUTH_STATES.CONTROLLER_OFFLINE,
  AUTH_STATES.SYNC_PENDING,
  AUTH_STATES.CONTROLLER_UNAVAILABLE,
];

export const PENDING_REQUEST_STATES: AuthStatus[] = [
  AUTH_STATES.REQUEST_SENT,
  AUTH_STATES.REQUEST_PENDING,
];

export const STATE_META: Record<AuthStatus, { label: string; tone: BadgeTone }> = {
  NOT_CONFIGURED: { label: 'Not Configured', tone: 'muted' },
  REQUEST_SENT: { label: 'Request Sent', tone: 'warning' },
  REQUEST_PENDING: { label: 'Request Pending', tone: 'warning' },
  REQUEST_DECLINED: { label: 'Request Declined', tone: 'danger' },
  ACTIVE: { label: 'Active', tone: 'success' },
  CONTROLLER_OFFLINE: { label: 'Controller Offline', tone: 'warning' },
  SYNC_PENDING: { label: 'Sync Pending', tone: 'primary' },
  REVOKED: { label: 'Revoked', tone: 'muted' },
  CONTROLLER_UNAVAILABLE: { label: 'Account Unavailable', tone: 'danger' },
};

export const MAX_MANAGED_STUDENTS = 5;

export const DEFAULT_APPS_CATALOG: AppCatalogItem[] = [
  { id: 'com.instagram.android', name: 'Instagram', category: 'Social', color: '#C13584', abbr: 'IG', blocked: true },
  { id: 'com.google.android.youtube', name: 'YouTube', category: 'Video', color: '#D92D20', abbr: 'YT', blocked: true },
  { id: 'com.pubg.imobile', name: 'BGMI & Mobile Games', category: 'Games', color: '#B4690E', abbr: 'BG', blocked: true },
  { id: 'com.facebook.katana', name: 'Facebook', category: 'Social', color: '#1877F2', abbr: 'FB', blocked: false },
  { id: 'com.snapchat.android', name: 'Snapchat', category: 'Social', color: '#C29A00', abbr: 'SC', blocked: false },
  { id: 'com.android.chrome', name: 'Chrome Browser', category: 'Browser', color: '#2B4C7E', abbr: 'CR', blocked: false },
  { id: 'com.twitter.android', name: 'X (Twitter)', category: 'Social', color: '#1F2937', abbr: 'X', blocked: false },
  { id: 'com.netflix.mediaclient', name: 'Netflix', category: 'Entertainment', color: '#B91C1C', abbr: 'NF', blocked: false },
  { id: 'com.whatsapp', name: 'WhatsApp', category: 'Messaging', color: '#1E7E4E', abbr: 'WA', blocked: false },
  { id: 'com.spotify.music', name: 'Spotify', category: 'Music', color: '#15803D', abbr: 'SP', blocked: false },
];

export const DAYS_LIST: string[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const DURATION_OPTIONS: number[] = [60, 90, 120, 180];

export const PERMISSIONS_TRANSFERRED: string[] = [
  'Add or remove applications from your Block List',
  'Permanently protect selected applications from removal',
  'Configure Focus Lock schedules & blocking rules',
  'Exclusively hold revocation authority until returned',
];

export const PROTECTION_POLICIES: string[] = [
  'Student cannot remove blocked apps',
  'Student cannot disable Trusted Control',
  'Student cannot change protected schedules',
  'Student cannot replace the Controller',
];

export const REVOKE_CONSEQUENCES: string[] = [
  'Student regains control of the Block List',
  'Student can modify Focus Lock settings',
  'Student can manage protected applications',
  'Trusted Control authorization becomes inactive',
];

const AVATAR_COLORS = ['#2B4C7E', '#2E6F6B', '#B87314', '#5B4B8A', '#1E7E4E'];

export function computeInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'SS';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function computeShortName(name: string): string {
  const first = name.trim().split(/\s+/)[0];
  return first || 'Student';
}

export function computeAvatarBg(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  }
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

export function formatUsername(rawUsername?: string | null, fallbackName?: string): string {
  const cleaned = (rawUsername || '').trim().replace(/^@+/, '');
  if (cleaned) return `@${cleaned}`;
  const slug = (fallbackName || 'student')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 20);
  return `@${slug || 'student'}`;
}

export function toStudentProfile(input: {
  id: string;
  name?: string | null;
  username?: string | null;
}): Student {
  const displayName = (input.name || '').trim() || 'Study Sakha Student';
  return {
    id: input.id,
    name: displayName,
    shortName: computeShortName(displayName),
    initials: computeInitials(displayName),
    username: formatUsername(input.username, displayName),
    avatarBg: computeAvatarBg(input.id),
  };
}

export function isoNow(offsetMinutes = 0): string {
  return new Date(Date.now() + offsetMinutes * 60000).toISOString();
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  let hours = d.getHours();
  const minutes = String(d.getMinutes()).padStart(2, '0');
  const suffix = hours >= 12 ? 'pm' : 'am';
  hours = hours % 12 || 12;
  return `${formatDate(iso)} • ${hours}:${minutes} ${suffix}`;
}

export function formatTime12(hhmm: string | null | undefined): string {
  if (!hhmm || typeof hhmm !== 'string' || !hhmm.includes(':')) return '—';
  const parts = hhmm.split(':').map(Number);
  const rawH = parts[0];
  const rawM = parts[1];
  if (Number.isNaN(rawH) || Number.isNaN(rawM)) return hhmm;
  const suffix = rawH >= 12 ? 'PM' : 'AM';
  const h = rawH % 12 || 12;
  return `${h}:${String(rawM).padStart(2, '0')} ${suffix}`;
}

export function isValidTime24(value: string): boolean {
  if (!/^\d{2}:\d{2}$/.test(value)) return false;
  const [h, m] = value.split(':').map(Number);
  return h >= 0 && h <= 23 && m >= 0 && m <= 59;
}

export function createDefaultStudentConfig(studentId: string): StudentConfig {
  return {
    studentId,
    apps: [],
    catalogStatus: 'not_synced',
    catalogSyncedAt: null,
    catalogError: null,
    catalogPlatform: null,
    blockingMode: 'Strong Block',
    focusLockEnabled: true,
    scheduledProtection: true,
    durationMinutes: 120,
    startTime: '18:00',
    endTime: '21:00',
    repeatDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    uninstallBlocked: false,
  };
}

export interface PlannerSubject {
  id: string;
  name: string;
  color: string;
}

export interface PlannerTimeframe {
  id: string;
  name: string;
  start: string; // 24-hour "HH:MM", e.g. "06:00"
  end: string;   // 24-hour "HH:MM", e.g. "08:00"
}

export const REMINDER_OPTIONS = [
  'Not set',
  'At time of event',
  '5 minutes before',
  '10 minutes before',
  '15 minutes before',
  '30 minutes before',
  '1 hour before',
  '2 hours before',
  '1 day before',
  '2 days before',
  '7 days before',
] as const;

export type ReminderOption = (typeof REMINDER_OPTIONS)[number];

export const SUBJECT_COLORS = [
  { id: 'blue', hex: '#3B82F6' },
  { id: 'indigo', hex: '#6366F1' },
  { id: 'violet', hex: '#8B5CF6' },
  { id: 'purple', hex: '#A855F7' },
  { id: 'fuchsia', hex: '#D946EF' },
  { id: 'pink', hex: '#EC4899' },
  { id: 'rose', hex: '#F43F5E' },
  { id: 'red', hex: '#EF4444' },
  { id: 'orange', hex: '#F97316' },
  { id: 'amber', hex: '#F59E0B' },
  { id: 'yellow', hex: '#EAB308' },
  { id: 'lime', hex: '#84CC16' },
  { id: 'green', hex: '#22C55E' },
  { id: 'emerald', hex: '#10B981' },
  { id: 'teal', hex: '#14B8A6' },
  { id: 'cyan', hex: '#06B6D4' },
  { id: 'sky', hex: '#0EA5E9' },
  { id: 'slate', hex: '#475569' },
] as const;

export const DEFAULT_TIMEFRAMES: PlannerTimeframe[] = [
  { id: 'tf-1', name: 'Morning Focus', start: '06:00', end: '08:00' },
  { id: 'tf-2', name: 'Coaching Slot', start: '09:00', end: '12:00' },
  { id: 'tf-3', name: 'Afternoon Study', start: '14:30', end: '16:30' },
  { id: 'tf-4', name: 'Evening Revision', start: '18:00', end: '19:30' },
  { id: 'tf-5', name: 'Night Deep Work', start: '21:00', end: '23:00' },
];

export function isReminderOption(value: unknown): value is ReminderOption {
  return typeof value === 'string' && (REMINDER_OPTIONS as readonly string[]).includes(value);
}

export function time24ToMinutes(time24: string, fallback = 540): number {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec((time24 || '').trim());
  if (!match) return fallback;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function minutesToTime24(totalMinutes: number): string {
  const norm = ((Math.trunc(totalMinutes) % 1440) + 1440) % 1440;
  const h = Math.floor(norm / 60);
  const m = norm % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatTime12h(time24: string): string {
  if (!time24 || !time24.includes(':')) return '09:00 AM';
  const [hStr, mStr] = time24.split(':');
  let h = parseInt(hStr, 10);
  const m = parseInt(mStr, 10);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return '09:00 AM';
  const period = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')} ${period}`;
}

export function calculateTimeDuration(start24: string, end24: string) {
  const [sh, sm] = start24.split(':').map(Number);
  const [eh, em] = end24.split(':').map(Number);
  const startMins = (Number.isFinite(sh) ? sh : 0) * 60 + (Number.isFinite(sm) ? sm : 0);
  let endMins = (Number.isFinite(eh) ? eh : 0) * 60 + (Number.isFinite(em) ? em : 0);
  let isOvernight = false;

  if (endMins <= startMins) {
    endMins += 24 * 60;
    isOvernight = true;
  }

  const diff = endMins - startMins;
  const hrs = Math.floor(diff / 60);
  const mins = diff % 60;
  const label = hrs > 0 ? `${hrs}h ${String(mins).padStart(2, '0')}m` : `${mins}m`;
  return { label, isOvernight, diff };
}

export function addDaysToDate(date: Date, days: number): Date {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
  return next;
}

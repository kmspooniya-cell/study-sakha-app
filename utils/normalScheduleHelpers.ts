import type { NormalModeSchedule, NormalScheduleRuntimeStatus } from '../types/normalSchedule';

export const DAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'] as const;
const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];

export function timeToMinutes(hhmm: string): number {
  const [hours = '0', minutes = '0'] = (hhmm || '').split(':');
  return Math.max(0, Math.min(1439, (Number.parseInt(hours, 10) || 0) * 60 + (Number.parseInt(minutes, 10) || 0)));
}

export function minutesToHHMM(totalMinutes: number): string {
  const normalized = ((totalMinutes % 1440) + 1440) % 1440;
  return `${String(Math.floor(normalized / 60)).padStart(2, '0')}:${String(normalized % 60).padStart(2, '0')}`;
}

export function dateToHHMM(date: Date): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

export function hhmmToDate(hhmm: string): Date {
  const date = new Date();
  const [hours = '9', minutes = '0'] = (hhmm || '09:00').split(':');
  date.setHours(Number.parseInt(hours, 10) || 0, Number.parseInt(minutes, 10) || 0, 0, 0);
  return date;
}

export function formatTime12h(hhmm: string): string {
  const [hours = '0', minutes = '0'] = (hhmm || '').split(':');
  let hour = Number.parseInt(hours, 10) || 0;
  const minute = Number.parseInt(minutes, 10) || 0;
  const period = hour >= 12 ? 'PM' : 'AM';
  hour %= 12;
  return `${hour || 12}:${String(minute).padStart(2, '0')} ${period}`;
}

export function formatDaysSummary(days: number[]): string {
  if (!days?.length) return 'No days';
  const sorted = [...new Set(days)].sort((a, b) => a - b);
  if (sorted.length === 7) return 'Every day';
  if (sorted.join(',') === '1,2,3,4,5') return 'Mon – Fri';
  if (sorted.join(',') === '0,6') return 'Weekends';
  return sorted.map((day) => DAY_SHORT[day] ?? '').filter(Boolean).join(', ');
}

function scheduleDays(schedule: NormalModeSchedule): number[] {
  return schedule.days?.length ? schedule.days : EVERY_DAY;
}

export function isScheduleActiveAt(schedule: NormalModeSchedule, now: Date = new Date()): boolean {
  if (!schedule.enabled) return false;
  const start = timeToMinutes(schedule.startTime);
  const end = timeToMinutes(schedule.endTime);
  if (start === end) return false;
  const current = now.getHours() * 60 + now.getMinutes();
  const day = now.getDay();
  const previousDay = (day + 6) % 7;
  const days = scheduleDays(schedule);
  return start < end
    ? days.includes(day) && current >= start && current < end
    : (days.includes(day) && current >= start) || (days.includes(previousDay) && current < end);
}

export function getNextScheduleTransitionMs(schedules: NormalModeSchedule[], now: Date = new Date()): number | null {
  const enabled = schedules.filter((schedule) => schedule.enabled && timeToMinutes(schedule.startTime) !== timeToMinutes(schedule.endTime));
  if (!enabled.length) return null;
  const nowMs = now.getTime();
  let earliest: number | null = null;
  for (let offset = 0; offset <= 8; offset += 1) {
    const base = new Date(now);
    base.setHours(0, 0, 0, 0);
    base.setDate(base.getDate() + offset);
    const day = base.getDay();
    for (const schedule of enabled) {
      const days = scheduleDays(schedule);
      const start = timeToMinutes(schedule.startTime);
      const end = timeToMinutes(schedule.endTime);
      if (days.includes(day)) {
        const candidates = [base.getTime() + start * 60000, base.getTime() + (start < end ? end : 1440 + end) * 60000];
        for (const candidate of candidates) if (candidate > nowMs && (earliest === null || candidate < earliest)) earliest = candidate;
      }
      if (offset === 0 && start > end && days.includes((day + 6) % 7)) {
        const candidate = base.getTime() + end * 60000;
        if (candidate > nowMs && (earliest === null || candidate < earliest)) earliest = candidate;
      }
    }
  }
  return earliest;
}

export function evaluateNormalScheduleStatus(schedules: NormalModeSchedule[], now: Date = new Date()): NormalScheduleRuntimeStatus {
  const enabledSchedules = schedules.filter((schedule) => schedule.enabled);
  const activeSchedules = enabledSchedules.filter((schedule) => isScheduleActiveAt(schedule, now));
  return {
    hasEnabledSchedules: enabledSchedules.length > 0,
    enabledSchedules,
    activeSchedules,
    isBlockingActiveNow: enabledSchedules.length === 0 || activeSchedules.length > 0,
    nextTransitionTimestampMs: getNextScheduleTransitionMs(schedules, now),
  };
}

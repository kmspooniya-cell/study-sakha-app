import { describe, expect, it } from '@jest/globals';
import type { PlannerScheduleItem, State } from '../lib/store';
import { createDateWheelOptions, getNextRepeatOccurrence } from '../components/GeminiPlannerSchedule';
import {
  getFocusScheduleItems,
  getPlannerScheduleOccurrence,
  getPlannerScheduleOccurrences,
  getScheduleOccurrenceId,
  getSchedulePlanDurationSeconds,
  scheduleItemOccursOnDate,
} from '../lib/planner';
import { deriveStatistics } from '../lib/statistics';
import { migratePlannerScheduleItem } from '../lib/plannerSchedule';
import { mergeAccountDocuments } from '../lib/sync/syncConflictResolver';

const dailyPlan: PlannerScheduleItem = {
  id: 'plan-1',
  category: 'Tasks',
  title: 'Review Polity',
  date: '2026-11-20',
  recurrence: 'daily',
  durationMinutes: 60,
};

function makeState(overrides: Partial<State> = {}) {
  return {
    plannerTasks: [],
    plannerScheduleItems: [dailyPlan],
    plannerScheduleCompletions: {},
    plannerTaskStudySeconds: {},
    planDone: {},
    plannerDefaultOverrides: {},
    plannerDeletedDefaults: [],
    ...overrides,
  } as State;
}

describe('schedule plan occurrences', () => {
  it('keeps the Study Planner timed and all-day records visible to Focus Schedule', () => {
    const ras: PlannerScheduleItem = {
      id: 'ras', category: 'Tasks', title: 'ras', subject: 'history',
      date: '2026-12-20', startTime: '09:00', endTime: '12:00',
      durationMinutes: 180, recurrence: 'none', allDay: false,
    };
    const allDay: PlannerScheduleItem = {
      id: 'all', category: 'Tasks', title: 'all', subject: 'history',
      date: '2026-12-21', recurrence: 'none', allDay: true,
    };
    const state = makeState({ plannerScheduleItems: [ras, allDay] });

    const focusItems = getFocusScheduleItems(state);
    const occurrences = getPlannerScheduleOccurrences(
      { ...state, plannerScheduleItems: focusItems },
      '2026-12-20',
      '2026-12-21',
      '2026-12-20',
    );

    expect(focusItems.map((item) => item.id)).toEqual(['ras', 'all']);
    expect(occurrences.map(({ item, date, status, plannedSeconds }) => ({
      id: item.id, date, status, plannedSeconds,
    }))).toEqual([
      { id: 'ras', date: '2026-12-20', status: 'upcoming', plannedSeconds: 10_800 },
      { id: 'all', date: '2026-12-21', status: 'upcoming', plannedSeconds: null },
    ]);
  });

  it('defaults Repeat End to the next daily occurrence on or after today', () => {
    const next = getNextRepeatOccurrence(
      new Date(2026, 11, 14),
      'Every day',
      { every: 1, unit: 'day', weekdays: [] },
      new Date(2026, 11, 19),
    );
    const futureStartNext = getNextRepeatOccurrence(
      new Date(2026, 11, 22),
      'Every day',
      { every: 1, unit: 'day', weekdays: [] },
      new Date(2026, 11, 19),
    );

    expect(next).toEqual(new Date(2026, 11, 20));
    expect(futureStartNext).toEqual(new Date(2026, 11, 23));
  });

  it('keeps biweekly weekday defaults aligned with the Start date cadence', () => {
    const next = getNextRepeatOccurrence(
      new Date(2026, 11, 7),
      'Every 2 weeks',
      { every: 2, unit: 'week', weekdays: [1] },
      new Date(2026, 11, 20),
    );

    expect(next).toEqual(new Date(2026, 11, 21));
  });

  it('clamps a custom monthly occurrence to the target month end', () => {
    const next = getNextRepeatOccurrence(
      new Date(2026, 0, 31),
      'Custom',
      { every: 1, unit: 'month', weekdays: [] },
      new Date(2026, 1, 10),
    );

    expect(next).toEqual(new Date(2026, 1, 28));
  });

  it('generates date-wheel entries through December 31, 2035 with full date labels', () => {
    const options = createDateWheelOptions(new Date(2026, 11, 11));
    const dateKeys = new Set(options.map((option) => option.key));
    const leapDay = options.find((option) => option.key === '2028-02-29');

    expect(options[0].key).toBe('2026-10-27');
    expect(options[options.length - 1].key).toBe('2035-12-31');
    expect(dateKeys.has('2028-02-29')).toBe(true);
    expect(leapDay?.label).toMatch(/^[A-Z][a-z]{2}, Feb 29, 2028$/);
    expect(options.every((option) => /, \d{4}$/.test(option.label))).toBe(true);
  });

  it('classifies missed, upcoming and completed occurrences with capped progress and actual time', () => {
    const firstId = getScheduleOccurrenceId(dailyPlan.id, '2026-11-20');
    const completedId = getScheduleOccurrenceId(dailyPlan.id, '2026-11-21');
    const state = makeState({
      plannerTaskStudySeconds: {
        [firstId]: 15 * 60,
        [completedId]: 75 * 60,
      },
    });

    const missed = getPlannerScheduleOccurrence(state, dailyPlan, '2026-11-20', '2026-11-22');
    const completed = getPlannerScheduleOccurrence(state, dailyPlan, '2026-11-21', '2026-11-22');
    const upcoming = getPlannerScheduleOccurrence(state, dailyPlan, '2026-11-22', '2026-11-22');

    expect(missed).toMatchObject({ status: 'missed', actualSeconds: 900, plannedSeconds: 3600, progressPercent: 25 });
    expect(completed).toMatchObject({ status: 'completed', actualSeconds: 4500, plannedSeconds: 3600, progressPercent: 100 });
    expect(upcoming).toMatchObject({ status: 'upcoming', actualSeconds: 0, progressPercent: 0 });
  });

  it('keeps recurring occurrences independent and applies manual completion to one date only', () => {
    const completedId = getScheduleOccurrenceId(dailyPlan.id, '2026-11-21');
    const state = makeState({
      plannerScheduleCompletions: { [completedId]: '2026-11-21' },
    });

    const occurrences = getPlannerScheduleOccurrences(state, '2026-11-20', '2026-11-22', '2026-11-22');

    expect(occurrences.map(({ date, status, actualSeconds }) => ({ date, status, actualSeconds }))).toEqual([
      { date: '2026-11-20', status: 'missed', actualSeconds: 0 },
      { date: '2026-11-21', status: 'completed', actualSeconds: 0 },
      { date: '2026-11-22', status: 'upcoming', actualSeconds: 0 },
    ]);
  });

  it('supports biweekly recurrence and repeat end dates', () => {
    const item: PlannerScheduleItem = {
      id: 'biweekly',
      category: 'Classes',
      title: 'Physics',
      date: '2026-01-05',
      recurrence: 'biweekly',
      recurrenceRule: {
        frequency: 'biweekly', interval: 2, weekdays: [1], endType: 'date', endDate: '2026-02-16',
      },
    };

    expect(scheduleItemOccursOnDate(item, '2026-01-05')).toBe(true);
    expect(scheduleItemOccursOnDate(item, '2026-01-12')).toBe(false);
    expect(scheduleItemOccursOnDate(item, '2026-01-19')).toBe(true);
    expect(scheduleItemOccursOnDate(item, '2026-02-23')).toBe(false);
  });

  it('supports custom day, week and month recurrence', () => {
    const customDay: PlannerScheduleItem = {
      id: 'custom-day', category: 'Tasks', title: 'Daily 3', date: '2026-01-31', recurrence: 'custom',
      recurrenceRule: { frequency: 'custom', interval: 3, weekdays: [], customUnit: 'day', endType: 'never' },
    };
    expect(scheduleItemOccursOnDate(customDay, '2026-02-03')).toBe(true);
    expect(scheduleItemOccursOnDate(customDay, '2026-02-04')).toBe(false);

    const monthEnd: PlannerScheduleItem = {
      id: 'month-end', category: 'Tasks', title: 'Month end', date: '2024-01-31', recurrence: 'custom',
      recurrenceRule: { frequency: 'custom', interval: 1, weekdays: [], customUnit: 'month', endType: 'never' },
    };
    expect(scheduleItemOccursOnDate(monthEnd, '2024-02-29')).toBe(true);
    expect(scheduleItemOccursOnDate(monthEnd, '2024-03-31')).toBe(true);
  });

  it('supports monthly weekday patterns and custom years', () => {
    const weekday: PlannerScheduleItem = {
      id: 'weekday', category: 'Classes', title: 'First Monday', date: '2026-01-05', recurrence: 'monthly',
      recurrenceRule: {
        frequency: 'monthly', interval: 1, weekdays: [], monthlyPattern: 'weekday', monthlyOrdinal: 1,
        monthlyWeekday: 1, endType: 'never',
      },
    };
    expect(scheduleItemOccursOnDate(weekday, '2026-02-02')).toBe(true);
    expect(scheduleItemOccursOnDate(weekday, '2026-02-09')).toBe(false);

    const leapYear: PlannerScheduleItem = {
      id: 'leap', category: 'Tasks', title: 'Leap', date: '2024-02-29', recurrence: 'custom',
      recurrenceRule: { frequency: 'custom', interval: 1, weekdays: [], customUnit: 'year', endType: 'never' },
    };
    expect(scheduleItemOccursOnDate(leapYear, '2028-02-29')).toBe(true);
  });

  it('derives planned duration from startTime/endTime window even if legacy durationMinutes is stale', () => {
    const legacyMismatch: PlannerScheduleItem = {
      id: 'window-300',
      category: 'Tasks',
      title: 'Morning Revision',
      date: '2026-12-28',
      startTime: '07:00',
      endTime: '12:00',
      durationMinutes: 60,
      allDay: false,
    };
    expect(getSchedulePlanDurationSeconds(legacyMismatch)).toBe(300 * 60);

    const state = makeState({
      plannerScheduleItems: [legacyMismatch],
      focusHistory: [
        {
          id: 'sess-1',
          sessionId: 'sess-1',
          taskId: 'window-300',
          scheduleId: 'window-300',
          scheduleOccurrenceId: 'window-300::2026-12-28',
          date: '2026-12-28',
          completedAt: '2026-12-28T09:00:00.000Z',
          focusedSeconds: 90 * 60,
          actualSeconds: 90 * 60,
          status: 'saved_early',
          sessionType: 'study',
        },
      ],
    });
    const occ = getPlannerScheduleOccurrence(state, legacyMismatch, '2026-12-28', '2026-12-28');
    expect(occ.plannedSeconds).toBe(18000);
    expect(occ.actualSeconds).toBe(5400);
    expect(occ.progressPercent).toBe(30);

    const allDayItem: PlannerScheduleItem = { ...legacyMismatch, id: 'all-day-1', allDay: true };
    expect(getSchedulePlanDurationSeconds(allDayItem)).toBeNull();
  });

  it('does not duplicate scheduled planner task focus sessions as historical rows in statistics', () => {
    const task: PlannerScheduleItem = {
      id: 'plan-stats-1',
      category: 'Tasks',
      title: 'Polity Notes',
      subject: 'Polity',
      date: '2026-12-28',
      startTime: '07:00',
      endTime: '12:00',
      durationMinutes: 300,
    };
    const sessions = [
      {
        id: 'focus-1',
        sessionId: 'focus-1',
        taskId: 'plan-stats-1',
        scheduleId: 'plan-stats-1',
        scheduleOccurrenceId: 'plan-stats-1::2026-12-28',
        subject: 'Polity',
        topic: 'Polity Notes',
        date: '2026-12-28',
        completedAt: '2026-12-28T10:00:00.000Z',
        focusedSeconds: 3600,
        actualSeconds: 3600,
        status: 'saved_early',
        sessionType: 'study',
      },
    ];
    const state = makeState({
      plannerScheduleItems: [task],
      plannerTasks: [],
      focusHistory: sessions as State['focusHistory'],
    });
    const stats = deriveStatistics(state, sessions, {
      startDate: '2026-12-28',
      endDate: '2026-12-28',
    });
    expect(stats.tasks).toHaveLength(1);
    expect(stats.tasks[0]).toMatchObject({
      taskId: 'plan-stats-1::2026-12-28',
      plannedMinutes: 300,
      actualMinutes: 60,
      historical: false,
    });
  });

  it('merges planner schedule edits by updatedAt and keeps max study seconds during account sync', () => {
    const merged = mergeAccountDocuments(
      {
        schemaVersion: 1,
        updatedAt: '2026-12-28T10:00:00.000Z',
        deviceId: 'device-1',
        tombstones: {},
        plannerScheduleItems: [
          {
            id: 'sync-1',
            category: 'Tasks',
            title: 'Updated Locally',
            date: '2026-12-28',
            startTime: '07:00',
            endTime: '12:00',
            durationMinutes: 300,
            updatedAt: '2026-12-28T10:00:00.000Z',
          },
        ],
        plannerTaskStudySeconds: { 'sync-1::2026-12-28': 1800 },
      },
      {
        schemaVersion: 1,
        updatedAt: '2026-12-28T09:00:00.000Z',
        deviceId: 'device-2',
        tombstones: {},
        plannerScheduleItems: [
          {
            id: 'sync-1',
            category: 'Tasks',
            title: 'Older Remote',
            date: '2026-12-28',
            startTime: '09:00',
            endTime: '10:00',
            durationMinutes: 60,
            updatedAt: '2026-12-28T09:00:00.000Z',
          },
        ],
        plannerTaskStudySeconds: { 'sync-1::2026-12-28': 3600 },
      },
    );
    expect((merged.plannerScheduleItems as PlannerScheduleItem[])[0].title).toBe('Updated Locally');
    expect((merged.plannerTaskStudySeconds as Record<string, number>)['sync-1::2026-12-28']).toBe(3600);
  });

  it('repairs 1740-minute (29h) rollover corruption for 7:00 AM - 12:00 PM on 2026-12-28 while preserving valid durations', () => {
    const corrupted = migratePlannerScheduleItem({
      id: 'corrupted-1740',
      category: 'Tasks',
      title: 'Morning Study',
      date: '2026-12-28',
      endDate: '2026-12-29',
      startTime: '07:00',
      endTime: '12:00',
      durationMinutes: 1740,
      duration: 1740,
      durationLabel: '1740 min',
      allDay: false,
    });

    expect(corrupted).not.toBeNull();
    expect(corrupted?.endDate).toBeUndefined();
    expect(corrupted?.durationMinutes).toBe(300);
    expect(corrupted?.duration).toBe(300);
    expect(corrupted?.durationLabel).toBe('300 min');

    // Even before migration, getSchedulePlanDurationSeconds guards against the 24h rollover artifact
    const unmigrated: PlannerScheduleItem = {
      id: 'raw-1740',
      category: 'Tasks',
      title: 'Morning Study',
      date: '2026-12-28',
      endDate: '2026-12-29',
      startTime: '07:00',
      endTime: '12:00',
      durationMinutes: 1740,
      allDay: false,
    };
    expect(getSchedulePlanDurationSeconds(unmigrated)).toBe(300 * 60);

    // Repeating task with erroneous endDate from rangeUntil is also repaired
    const corruptedRepeating = migratePlannerScheduleItem({
      id: 'corrupted-rep',
      category: 'Tasks',
      title: 'Daily Morning',
      date: '2026-12-28',
      endDate: '2026-12-29',
      startTime: '07:00',
      endTime: '12:00',
      durationMinutes: 1740,
      recurrence: 'daily',
    });
    expect(corruptedRepeating?.endDate).toBeUndefined();
    expect(corruptedRepeating?.durationMinutes).toBe(300);

    // Legitimate overnight session (10:00 PM - 2:00 AM) is preserved
    const overnight = migratePlannerScheduleItem({
      id: 'legit-overnight',
      category: 'Tasks',
      title: 'Night Revision',
      date: '2026-12-28',
      endDate: '2026-12-29',
      startTime: '22:00',
      endTime: '02:00',
      durationMinutes: 240,
    });
    expect(overnight?.endDate).toBe('2026-12-29');
    expect(overnight?.durationMinutes).toBe(240);
    expect(getSchedulePlanDurationSeconds(overnight!)).toBe(240 * 60);

    // Independently configured durationMinutes is preserved by migration
    const independent = migratePlannerScheduleItem({
      id: 'independent-180',
      category: 'Tasks',
      title: 'Focused Block',
      date: '2026-12-28',
      startTime: '07:00',
      endTime: '12:00',
      durationMinutes: 180,
    });
    expect(independent?.durationMinutes).toBe(180);

    // Progress calculation for 1 hour focused out of 5 hours (300 min) planned = 20%, not 3%
    const state = makeState({
      plannerScheduleItems: [corrupted!],
      focusHistory: [
        {
          id: 'sess-1h',
          sessionId: 'sess-1h',
          taskId: 'corrupted-1740',
          scheduleId: 'corrupted-1740',
          scheduleOccurrenceId: 'corrupted-1740::2026-12-28',
          date: '2026-12-28',
          completedAt: '2026-12-28T08:00:00.000Z',
          focusedSeconds: 3600,
          actualSeconds: 3600,
          status: 'saved_early',
          sessionType: 'study',
        },
      ],
    });
    const occ = getPlannerScheduleOccurrence(state, corrupted!, '2026-12-28', '2026-12-28');
    expect(occ.plannedSeconds).toBe(18000);
    expect(occ.actualSeconds).toBe(3600);
    expect(occ.progressPercent).toBe(20);

    const stats = deriveStatistics(state, state.focusHistory as any, {
      startDate: '2026-12-28',
      endDate: '2026-12-28',
    });
    expect(stats.plannedVsActual.plannedMinutes).toBe(300);
    expect(stats.tasks[0]).toMatchObject({
      plannedMinutes: 300,
      actualMinutes: 60,
    });
  });
});

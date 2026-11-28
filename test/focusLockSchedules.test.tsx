import { describe, expect, it } from '@jest/globals';
import { buildFocusLockSchedules } from '../lib/focusLockNative';
import type { PlannerScheduleItem } from '../lib/plannerSchedule';

describe('Focus Lock Planner schedules', () => {
  it('maps valid timed Tasks and Classes but excludes other categories and invalid time/date values', () => {
    const items: PlannerScheduleItem[] = [
      {
        id: 'planner-task',
        category: 'Tasks',
        title: 'Revision',
        date: '2026-11-27',
        startTime: '09:30',
        endTime: '10:15',
        recurrence: 'weekly',
        repeatDays: [5],
      },
      {
        id: 'planner-class',
        category: 'Classes',
        title: 'Lecture',
        date: '2026-11-28',
        time: '11:00',
        endTime: '12:00',
      },
      {
        id: 'exam',
        category: 'Exams',
        title: 'Mock test',
        date: '2026-11-27',
        startTime: '09:30',
        endTime: '10:15',
      },
      {
        id: 'invalid-task',
        category: 'Tasks',
        title: 'Invalid time',
        date: '2026-11-27',
        startTime: '29:30',
        endTime: '10:15',
      },
      {
        id: 'invalid-date',
        category: 'Tasks',
        title: 'Invalid date',
        date: '2026-02-31',
        startTime: '09:30',
        endTime: '10:15',
      },
    ];

    expect(buildFocusLockSchedules(items, ['com.instagram.android'], 'block')).toMatchObject([
      {
        id: 'planner-task',
        date: '2026-11-27',
        startTime: '09:30',
        endTime: '10:15',
        recurrence: 'weekly',
        repeatDays: [5],
        packageIds: ['com.instagram.android'],
      },
      {
        id: 'planner-class',
        date: '2026-11-28',
        startTime: '11:00',
        endTime: '12:00',
        recurrence: 'none',
        packageIds: ['com.instagram.android'],
      },
    ]);
  });
});

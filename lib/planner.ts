import { TODAY_PLAN } from './data';
import type { PlannerScheduleItem, PlannerTask, State } from './store';

export type PlannerTaskView = {
  id: string;
  label: string;
  category: string;
  minutes: number;
  taskType: PlannerTask['taskType'];
  priority: PlannerTask['priority'];
  completed: boolean;
  completedOn: string | null;
  targetDate: string;
  actualStudySeconds: number;
  isDefault: boolean;
  kind: string;
  refId: string;
};

/**
 * Returns the persisted planner records that can be attached to a focus
 * session. Calendar entries are canonical; legacy/daily planner tasks fill
 * the gap for records that have not been migrated to calendar entries.
 */
export function getFocusScheduleItems(state: State): PlannerScheduleItem[] {
  const scheduleItems = Array.isArray(state.plannerScheduleItems)
    ? state.plannerScheduleItems
    : [];
  const scheduleIds = new Set(scheduleItems.map((item) => item.id));
  const plannerTasks = Array.isArray(state.plannerTasks) ? state.plannerTasks : [];
  const legacyItems = plannerTasks
    .filter((task) => !scheduleIds.has(task.id) && Boolean(task.targetDate))
    .map<PlannerScheduleItem>((task) => ({
      id: task.id,
      category: 'Tasks',
      title: task.label,
      subject: task.category,
      taskType: task.taskType,
      date: task.targetDate,
      durationMinutes: task.minutes,
      completed: task.completed && task.completedOn === task.targetDate,
    }));

  return [...scheduleItems, ...legacyItems];
}

export type PlannerTaskEdit = Pick<
  PlannerTask,
  'label' | 'minutes' | 'category' | 'taskType' | 'priority' | 'targetDate' | 'scope' | 'periodKey'
>;

export type SchedulePlanStatus = 'completed' | 'missed' | 'upcoming';

export type PlannerScheduleOccurrence = {
  id: string;
  item: State['plannerScheduleItems'][number];
  date: string;
  status: SchedulePlanStatus;
  plannedSeconds: number | null;
  actualSeconds: number;
  progressPercent: number;
};

export function getScheduleOccurrenceId(scheduleId: string, date: string) {
  return `${scheduleId}::${date}`;
}

export function getSchedulePlanDurationSeconds(
  item: State['plannerScheduleItems'][number],
): number | null {
  if (item.allDay === true || item.category === 'Vacations') return null;

  const numericDuration = item.durationMinutes ??
    (typeof item.duration === 'number' ? item.duration : null);
  if (typeof numericDuration === 'number' && Number.isFinite(numericDuration) && numericDuration <= 0) {
    return 0;
  }

  const start = item.startTime || item.time;
  if (start && item.endTime) {
    const startMinutes = timeToMinutes(start);
    const endMinutes = timeToMinutes(item.endTime);
    if (startMinutes !== null && endMinutes !== null) {
      let durationMinutes = (endMinutes - startMinutes + 1440) % 1440;
      const startDateStr = item.date || item.fromDate;
      const endDateStr = item.endDate;
      if (
        startDateStr &&
        endDateStr &&
        endDateStr > startDateStr &&
        (!item.recurrence || item.recurrence === 'none')
      ) {
        const startUtc = Date.parse(`${startDateStr}T00:00:00Z`);
        const endUtc = Date.parse(`${endDateStr}T00:00:00Z`);
        if (Number.isFinite(startUtc) && Number.isFinite(endUtc) && endUtc > startUtc) {
          const dayDiff = Math.round((endUtc - startUtc) / 86400000);
          const span = dayDiff * 1440 + (endMinutes - startMinutes);
          const isCorruptedRollover =
            startMinutes < endMinutes &&
            (numericDuration === span || (dayDiff === 1 && numericDuration === null));
          if (span > 0 && !isCorruptedRollover) durationMinutes = span;
        }
      }
      if (durationMinutes > 0) return durationMinutes * 60;
    }
  }

  if (typeof numericDuration === 'number' && Number.isFinite(numericDuration)) {
    return Math.round(numericDuration * 60);
  }

  const durationLabel = item.durationLabel;
  const labeledDuration = durationLabel?.match(/(\d+(?:\.\d+)?)\s*(hours?|hrs?|minutes?|mins?)/i);
  if (labeledDuration) {
    const amount = Number(labeledDuration[1]);
    if (amount <= 0) return 0;
    return Math.round(amount * (/^h/i.test(labeledDuration[2]) ? 3600 : 60));
  }

  return null;
}

export function isEligibleTaskFocusSession(
  record: State['focusHistory'][number] | null | undefined,
): boolean {
  if (!record || typeof record !== 'object') return false;
  if (record.status === 'interrupted' || record.status === 'abandoned') return false;
  if (record.status !== 'completed' && record.status !== 'saved_early') return false;
  if (
    record.sessionType === 'meditation' ||
    record.sessionType === 'break' ||
    record.sessionType === 'ambient'
  ) {
    return false;
  }
  const seconds = record.focusedSeconds ?? record.actualSeconds ?? (
    typeof record.minutes === 'number' ? Math.round(record.minutes * 60) : 0
  );
  return Number.isFinite(seconds) && seconds > 0;
}

function getRecordFocusedSeconds(record: State['focusHistory'][number]): number {
  const raw = record.focusedSeconds ?? record.actualSeconds ?? (
    typeof record.minutes === 'number' ? Math.round(record.minutes * 60) : 0
  );
  return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 0;
}

export function getScheduleOccurrenceFocusedSeconds(
  state: State,
  item: State['plannerScheduleItems'][number],
  date: string,
): number {
  const occurrenceId = getScheduleOccurrenceId(item.id, date);
  const isRecurring = Boolean(item.recurrence && item.recurrence !== 'none');
  const history = Array.isArray(state.focusHistory) ? state.focusHistory : [];

  const seenSessionIds = new Set<string>();
  let historyTotal = 0;
  let hasMatchingHistory = false;

  for (const record of history) {
    if (!isEligibleTaskFocusSession(record)) continue;
    const dedupeKey = record.sessionId || record.id;
    if (!dedupeKey || seenSessionIds.has(dedupeKey)) continue;

    const matchesOccurrence = record.scheduleOccurrenceId === occurrenceId ||
      record.taskId === occurrenceId;
    const matchesTask = record.scheduleId === item.id || record.taskId === item.id;

    let matches = false;
    if (matchesOccurrence) {
      matches = true;
    } else if (matchesTask && !record.scheduleOccurrenceId) {
      if (!isRecurring) {
        matches = true;
      } else {
        const recordDate = record.date ?? (record.completedAt ? record.completedAt.slice(0, 10) : undefined);
        matches = recordDate === date;
      }
    }

    if (!matches) continue;
    seenSessionIds.add(dedupeKey);
    hasMatchingHistory = true;
    historyTotal += getRecordFocusedSeconds(record);
  }

  if (hasMatchingHistory) {
    return historyTotal;
  }

  const storedMap = state.plannerTaskStudySeconds ?? {};
  return storedMap[occurrenceId] ?? (!isRecurring ? storedMap[item.id] ?? 0 : 0);
}

function timeToMinutes(value: string) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

export function scheduleItemOccursOnDate(
  item: State['plannerScheduleItems'][number],
  date: string,
) {
  const start = item.date || item.fromDate || '';
  if (!start || date < start) return false;

  if (item.category === 'Vacations' && (!item.recurrence || item.recurrence === 'none')) {
    const end = item.endDate || item.untilDate || item.rangeUntil || start;
    return date <= end;
  }

  if (!item.recurrence || item.recurrence === 'none') {
    if (item.dateRangeMode === 'manual' && item.rangeFrom && item.rangeUntil) {
      return date >= item.rangeFrom && date <= item.rangeUntil;
    }
    return date === start;
  }

  const rule = item.recurrenceRule;
  const end = rule?.endType === 'date'
    ? rule.endDate
    : item.repeatUntil || (item.dateRangeMode === 'manual' ? item.rangeUntil : '') || '';
  if (end && date > end) return false;

  const startDate = new Date(`${start}T00:00:00Z`);
  const targetDate = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(targetDate.getTime())) return false;

  if (rule) {
    const interval = rule.interval;
    const elapsedDays = Math.round((targetDate.getTime() - startDate.getTime()) / 86400000);

    if (rule.frequency === 'daily') {
      return elapsedDays % interval === 0;
    }
    if (rule.frequency === 'weekly' || rule.frequency === 'biweekly') {
      const weekInterval = rule.frequency === 'biweekly' ? Math.max(2, interval) : interval;
      const weekDiff = Math.floor(elapsedDays / 7);
      const weekdays = rule.weekdays.length ? rule.weekdays : [startDate.getUTCDay()];
      return weekDiff % weekInterval === 0 && weekdays.includes(targetDate.getUTCDay());
    }
    if (rule.frequency === 'monthly') {
      const monthDiff = (targetDate.getUTCFullYear() - startDate.getUTCFullYear()) * 12
        + targetDate.getUTCMonth() - startDate.getUTCMonth();
      if (monthDiff < 0 || monthDiff % interval !== 0) return false;
      if (rule.monthlyPattern === 'weekday') {
        const weekday = rule.monthlyWeekday ?? startDate.getUTCDay();
        const ordinal = rule.monthlyOrdinal ?? 1;
        let matchDay = 1;
        let count = 0;
        const monthLength = new Date(Date.UTC(targetDate.getUTCFullYear(), targetDate.getUTCMonth() + 1, 0)).getUTCDate();
        for (let day = 1; day <= monthLength; day++) {
          const candidate = new Date(Date.UTC(targetDate.getUTCFullYear(), targetDate.getUTCMonth(), day));
          if (candidate.getUTCDay() === weekday && ++count === ordinal) {
            matchDay = day;
            break;
          }
        }
        return targetDate.getUTCDate() === matchDay;
      }
      const lastDay = new Date(Date.UTC(targetDate.getUTCFullYear(), targetDate.getUTCMonth() + 1, 0)).getUTCDate();
      return targetDate.getUTCDate() === Math.min(startDate.getUTCDate(), lastDay);
    }
    if (rule.frequency === 'yearly') {
      const yearDiff = targetDate.getUTCFullYear() - startDate.getUTCFullYear();
      if (yearDiff < 0 || yearDiff % interval !== 0) return false;
      const lastDay = new Date(Date.UTC(targetDate.getUTCFullYear(), startDate.getUTCMonth() + 1, 0)).getUTCDate();
      return targetDate.getUTCMonth() === startDate.getUTCMonth()
        && targetDate.getUTCDate() === Math.min(startDate.getUTCDate(), lastDay);
    }
    if (rule.frequency === 'custom') {
      if (rule.customUnit === 'day') return elapsedDays % interval === 0;
      if (rule.customUnit === 'week') {
        const weekDiff = Math.floor(elapsedDays / 7);
        const weekdays = rule.weekdays.length ? rule.weekdays : [startDate.getUTCDay()];
        return weekDiff % interval === 0 && weekdays.includes(targetDate.getUTCDay());
      }
      if (rule.customUnit === 'month') {
        const monthDiff = (targetDate.getUTCFullYear() - startDate.getUTCFullYear()) * 12
          + targetDate.getUTCMonth() - startDate.getUTCMonth();
        if (monthDiff < 0 || monthDiff % interval !== 0) return false;
        const lastDay = new Date(Date.UTC(targetDate.getUTCFullYear(), targetDate.getUTCMonth() + 1, 0)).getUTCDate();
        return targetDate.getUTCDate() === Math.min(startDate.getUTCDate(), lastDay);
      }
      if (rule.customUnit === 'year') {
        const yearDiff = targetDate.getUTCFullYear() - startDate.getUTCFullYear();
        if (yearDiff < 0 || yearDiff % interval !== 0) return false;
        const lastDay = new Date(Date.UTC(targetDate.getUTCFullYear(), startDate.getUTCMonth() + 1, 0)).getUTCDate();
        return targetDate.getUTCMonth() === startDate.getUTCMonth()
          && targetDate.getUTCDate() === Math.min(startDate.getUTCDate(), lastDay);
      }
    }
  }

  if (item.recurrence === 'daily') return true;
  if (item.recurrence === 'weekly' || item.recurrence === 'biweekly') {
    const elapsedDays = Math.round((targetDate.getTime() - startDate.getTime()) / 86400000);
    const weekDiff = Math.floor(elapsedDays / 7);
    const weekInterval = item.recurrence === 'biweekly' ? 2 : 1;
    const days = item.repeatDays?.length ? item.repeatDays : [startDate.getUTCDay()];
    return weekDiff % weekInterval === 0 && days.includes(targetDate.getUTCDay());
  }
  if (item.recurrence === 'monthly') {
    const monthDiff = (targetDate.getUTCFullYear() - startDate.getUTCFullYear()) * 12
      + targetDate.getUTCMonth() - startDate.getUTCMonth();
    if (monthDiff < 0) return false;
    const lastDay = new Date(Date.UTC(targetDate.getUTCFullYear(), targetDate.getUTCMonth() + 1, 0)).getUTCDate();
    return targetDate.getUTCDate() === Math.min(startDate.getUTCDate(), lastDay);
  }
  if (item.recurrence === 'yearly') {
    const lastDay = new Date(Date.UTC(targetDate.getUTCFullYear(), startDate.getUTCMonth() + 1, 0)).getUTCDate();
    return targetDate.getUTCMonth() === startDate.getUTCMonth()
      && targetDate.getUTCDate() === Math.min(startDate.getUTCDate(), lastDay);
  }
  return false;
}

export function getPlannerScheduleOccurrence(
  state: State,
  item: State['plannerScheduleItems'][number],
  date: string,
  today: string,
): PlannerScheduleOccurrence {
  const id = getScheduleOccurrenceId(item.id, date);
  const actualSeconds = getScheduleOccurrenceFocusedSeconds(state, item, date);
  const plannedSeconds = getSchedulePlanDurationSeconds(item);
  const progressPercent = plannedSeconds && plannedSeconds > 0
    ? Math.min(100, Math.round((actualSeconds / plannedSeconds) * 100))
    : 0;
  const completed = Boolean(state.plannerScheduleCompletions?.[id]) ||
    (item.completed === true && (!item.recurrence || item.recurrence === 'none')) ||
    (plannedSeconds !== null && plannedSeconds > 0 && actualSeconds >= plannedSeconds);

  return {
    id,
    item,
    date,
    status: completed ? 'completed' : date < today ? 'missed' : 'upcoming',
    plannedSeconds,
    actualSeconds,
    progressPercent,
  };
}

export function getPlannerScheduleOccurrences(
  state: State,
  startDate: string,
  endDate: string,
  today: string,
): PlannerScheduleOccurrence[] {
  const start = new Date(`${startDate}T00:00:00`);
  const end = new Date(`${endDate}T00:00:00`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end) return [];

  const occurrences: PlannerScheduleOccurrence[] = [];
  for (const date = new Date(start); date <= end; date.setDate(date.getDate() + 1)) {
    const dateKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    state.plannerScheduleItems.forEach((item) => {
      if (scheduleItemOccursOnDate(item, dateKey)) {
        occurrences.push(getPlannerScheduleOccurrence(state, item, dateKey, today));
      }
    });
  }
  return occurrences;
}

/**
 * Applies an edit to an existing custom planner task without changing its ID
 * or any supporting data stored outside the task record, such as accumulated
 * focus seconds.
 */
export function updatePlannerTask(task: PlannerTask, edit: Partial<PlannerTaskEdit>): PlannerTask {
  const nextTargetDate = edit.targetDate ?? task.targetDate;
  const nextScope = edit.scope ?? task.scope;
  const sameDate = nextTargetDate === task.targetDate;
  const nextPeriodKey = edit.periodKey ?? (
    nextScope === 'daily' ? nextTargetDate : task.periodKey
  );

  return {
    ...task,
    ...edit,
    targetDate: nextTargetDate,
    scope: nextScope,
    periodKey: nextPeriodKey,
    completed: sameDate ? task.completedOn === nextTargetDate : false,
    completedOn: sameDate ? task.completedOn : null,
  };
}

function defaultCategory(kind: string) {
  if (kind === 'pyq') return 'Polity';
  if (kind === 'ca') return 'Current Affairs';
  if (kind === 'test') return 'Mock Test';
  return 'Polity';
}

function defaultTaskType(kind: string): PlannerTask['taskType'] {
  if (kind === 'pyq') return 'PYQ';
  if (kind === 'ca') return 'Current Affairs';
  if (kind === 'test') return 'Test';
  return 'Revision';
}

/**
 * Returns the visible daily planner tasks for a date.
 *
 * Built-in task IDs and custom task IDs are preserved. Built-in overrides,
 * deleted defaults, completion state, and accumulated focus time are resolved
 * from the existing store fields without mutating them.
 */
export function getPlannerTasksForDate(state: State, date: string): PlannerTaskView[] {
  const completedDefaults = new Set(state.planDone[date] ?? []);

  const defaults: PlannerTaskView[] = TODAY_PLAN
    .filter((task) => task.id !== 'tp4')
    .filter((task) => !state.plannerDeletedDefaults.includes(task.id))
    .map((task) => {
      const override = state.plannerDefaultOverrides[task.id];
      const completed = completedDefaults.has(task.id);
      return {
        id: task.id,
        label: override?.label ?? task.label,
        category: override?.category ?? defaultCategory(task.kind),
        minutes: override?.minutes ?? task.minutes,
        taskType: override?.taskType ?? defaultTaskType(task.kind),
        priority: override?.priority ?? 'Medium',
        completed,
        completedOn: completed ? date : null,
        targetDate: date,
        actualStudySeconds: state.plannerTaskStudySeconds[task.id] ?? 0,
        isDefault: true,
        kind: task.kind,
        refId: task.refId,
      };
    });

  const customTasks: PlannerTaskView[] = state.plannerTasks
    .filter((task) => task.scope === 'daily' && task.targetDate === date)
    .map((task) => ({
      id: task.id,
      label: task.label,
      category: task.category,
      minutes: task.minutes,
      taskType: task.taskType,
      priority: task.priority,
      completed: task.completedOn === date,
      completedOn: task.completedOn,
      targetDate: task.targetDate,
      actualStudySeconds: state.plannerTaskStudySeconds[task.id] ?? 0,
      isDefault: false,
      kind: 'custom',
      refId: task.id,
    }));

  return [...defaults, ...customTasks];
}

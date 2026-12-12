import type { AppNavigation } from '../navigation';
import { deriveStatistics, normalizeStatisticsDateRange } from '../statistics';
import type { PlannerPriority, PlannerTask, PlannerTaskType, State } from '../store';

export type SakhaActionCall = { name: string; args: Record<string, unknown> };
export type SakhaActionResult = {
  status: 'success' | 'failure' | 'confirmation_required';
  action: string;
  message: string;
  data?: unknown;
  confirmation?: { title: string; detail: string };
};

const taskTypes = new Set<PlannerTaskType>(['Study', 'Revision', 'PYQ', 'Test', 'Current Affairs']);
const priorities = new Set<PlannerPriority>(['High', 'Medium', 'Low']);
const datePattern = /^\d{4}-\d{2}-\d{2}$/;

function stringArg(args: Record<string, unknown>, key: string, required = true) {
  const value = args[key];
  if (!required && value === undefined) return '';
  if (typeof value !== 'string' || (required && !value.trim())) throw new Error(`Missing valid ${key}.`);
  return value.trim();
}

function dateArg(args: Record<string, unknown>, key = 'targetDate') {
  const value = stringArg(args, key);
  if (!datePattern.test(value) || Number.isNaN(new Date(`${value}T00:00:00`).getTime())) throw new Error(`Invalid ${key}.`);
  return value;
}

function taskFromArgs(args: Record<string, unknown>, existing?: PlannerTask): PlannerTask {
  const label = stringArg(args, 'label');
  const targetDate = dateArg(args);
  const minutes = Number(args.minutes ?? existing?.minutes ?? 30);
  if (!Number.isFinite(minutes) || minutes < 1 || minutes > 1440) throw new Error('Minutes must be between 1 and 1440.');
  const taskType = (args.taskType ?? existing?.taskType ?? 'Study') as PlannerTaskType;
  const priority = (args.priority ?? existing?.priority ?? 'Medium') as PlannerPriority;
  if (!taskTypes.has(taskType) || !priorities.has(priority)) throw new Error('Invalid task type or priority.');
  return {
    id: existing?.id ?? `ai-task-${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`,
    label,
    minutes: Math.round(minutes),
    category: stringArg(args, 'category', false) || existing?.category || 'General Study',
    completed: existing?.completed ?? false,
    completedOn: existing?.completedOn ?? null,
    targetDate,
    taskType,
    priority,
    scope: existing?.scope ?? 'daily',
    periodKey: targetDate,
  };
}

export function executeSakhaAction(
  call: SakhaActionCall,
  state: State,
  dispatch: (action: any) => void,
  navigation: AppNavigation,
): SakhaActionResult {
  try {
    const args = call.args ?? {};
    switch (call.name) {
      case 'getPlannerTasks': {
        const date = args.date ? dateArg(args, 'date') : new Date().toISOString().slice(0, 10);
        const data = state.plannerTasks.filter((task) => task.targetDate === date);
        return { status: 'success', action: call.name, message: `${data.length} planner task(s) found for ${date}.`, data };
      }
      case 'createPlannerTask': {
        const task = taskFromArgs(args);
        const duplicate = state.plannerTasks.find((item) => item.targetDate === task.targetDate && item.label.toLowerCase() === task.label.toLowerCase());
        if (duplicate) return { status: 'success', action: call.name, message: `That task already exists for ${task.targetDate}.`, data: duplicate };
        dispatch({ type: 'savePlannerTasks', tasks: [task, ...state.plannerTasks] });
        return { status: 'success', action: call.name, message: `Created “${task.label}” for ${task.targetDate}.`, data: task };
      }
      case 'updatePlannerTask': {
        const id = stringArg(args, 'taskId');
        const existing = state.plannerTasks.find((task) => task.id === id);
        if (!existing) throw new Error('Planner task not found.');
        const next = taskFromArgs({ ...args, label: args.label ?? existing.label, targetDate: args.targetDate ?? existing.targetDate }, existing);
        dispatch({ type: 'savePlannerTasks', tasks: state.plannerTasks.map((task) => task.id === id ? next : task) });
        return { status: 'success', action: call.name, message: `Updated “${next.label}”.`, data: next };
      }
      case 'completeTask':
      case 'markTaskComplete':
      case 'markTaskPending': {
        const id = stringArg(args, 'taskId');
        const existing = state.plannerTasks.find((task) => task.id === id);
        if (!existing) throw new Error('Planner task not found.');
        const completed = call.name !== 'markTaskPending';
        const date = completed ? (existing.targetDate) : null;
        const next = { ...existing, completed, completedOn: date };
        dispatch({ type: 'savePlannerTasks', tasks: state.plannerTasks.map((task) => task.id === id ? next : task) });
        return { status: 'success', action: call.name, message: `${completed ? 'Completed' : 'Reopened'} “${existing.label}”.`, data: next };
      }
      case 'deletePlannerTask': {
        const id = stringArg(args, 'taskId');
        const existing = state.plannerTasks.find((task) => task.id === id);
        if (!existing) throw new Error('Planner task not found.');
        if (args._confirmed === true) {
          dispatch({ type: 'savePlannerTasks', tasks: state.plannerTasks.filter((task) => task.id !== id) });
          return { status: 'success', action: call.name, message: `Deleted “${existing.label}”.`, data: { taskId: id } };
        }
        return { status: 'confirmation_required', action: call.name, message: `Ready to delete “${existing.label}”.`, data: { taskId: id }, confirmation: { title: 'Delete planner task?', detail: `This will remove “${existing.label}”.` } };
      }
      case 'getDailyProgress':
      case 'getWeeklyProgress':
      case 'getPerformanceSummary': {
        const today = new Date();
        const end = today.toISOString().slice(0, 10);
        const startDate = new Date(today);
        startDate.setDate(today.getDate() - (call.name === 'getDailyProgress' ? 0 : 6));
        const start = startDate.toISOString().slice(0, 10);
        const data = deriveStatistics(state, state.focusHistory, normalizeStatisticsDateRange({ startDate: start, endDate: end }));
        return { status: 'success', action: call.name, message: `Loaded study progress from ${start} to ${end}.`, data };
      }
      case 'getFocusStatistics': {
        const data = deriveStatistics(state, state.focusHistory, normalizeStatisticsDateRange({ startDate: new Date(Date.now() - 6 * 86400000).toISOString().slice(0, 10), endDate: new Date().toISOString().slice(0, 10) })).focus;
        return { status: 'success', action: call.name, message: 'Loaded focus statistics.', data };
      }
      case 'openStudyPlanner': navigation.navigate('StudyPlanner'); return { status: 'success', action: call.name, message: 'Opened Study Planner.' };
      case 'openStatistics': navigation.navigate('Statistics'); return { status: 'success', action: call.name, message: 'Opened Statistics.' };
      case 'openFocusCentre': navigation.navigate('FocusCenter'); return { status: 'success', action: call.name, message: 'Opened Focus Centre.' };
      case 'openLibrary': navigation.navigate('Library'); return { status: 'success', action: call.name, message: 'Opened Library.' };
      case 'openTests': navigation.navigate('Tests'); return { status: 'success', action: call.name, message: 'Opened Tests.' };
      case 'openJournal': navigation.navigate('StudyJournal'); return { status: 'success', action: call.name, message: 'Opened Study Journal.' };
      default: throw new Error(`Sakha cannot execute “${call.name}” in this app version.`);
    }
  } catch (error) {
    return { status: 'failure', action: call.name, message: error instanceof Error ? error.message : 'Action failed.' };
  }
}

export const SAKHA_ACTION_DECLARATIONS = [
  { name: 'getPlannerTasks', description: 'Read planner tasks for a date.', parameters: { type: 'OBJECT', properties: { date: { type: 'STRING' } } } },
  { name: 'createPlannerTask', description: 'Create one ordinary planner task. Use YYYY-MM-DD dates.', parameters: { type: 'OBJECT', required: ['label', 'targetDate'], properties: { label: { type: 'STRING' }, targetDate: { type: 'STRING' }, minutes: { type: 'NUMBER' }, category: { type: 'STRING' }, taskType: { type: 'STRING', enum: [...taskTypes] }, priority: { type: 'STRING', enum: [...priorities] } } } },
  { name: 'updatePlannerTask', description: 'Update an existing planner task by ID.', parameters: { type: 'OBJECT', required: ['taskId'], properties: { taskId: { type: 'STRING' }, label: { type: 'STRING' }, targetDate: { type: 'STRING' }, minutes: { type: 'NUMBER' }, category: { type: 'STRING' }, priority: { type: 'STRING', enum: [...priorities] } } } },
  { name: 'completeTask', description: 'Mark an existing planner task complete by ID.', parameters: { type: 'OBJECT', required: ['taskId'], properties: { taskId: { type: 'STRING' } } } },
  { name: 'markTaskPending', description: 'Reopen an existing planner task by ID.', parameters: { type: 'OBJECT', required: ['taskId'], properties: { taskId: { type: 'STRING' } } } },
  { name: 'deletePlannerTask', description: 'Delete an existing planner task by ID; the app will require confirmation.', parameters: { type: 'OBJECT', required: ['taskId'], properties: { taskId: { type: 'STRING' } } } },
  ...['getDailyProgress', 'getWeeklyProgress', 'getPerformanceSummary', 'getFocusStatistics', 'openStudyPlanner', 'openStatistics', 'openFocusCentre', 'openLibrary', 'openTests', 'openJournal'].map((name) => ({ name, description: `Use the real app to ${name}.`, parameters: { type: 'OBJECT', properties: {} } })),
];

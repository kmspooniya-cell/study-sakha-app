import { describe, expect, it, jest } from '@jest/globals';
import { executeSakhaAction } from '../lib/ai/actionRegistry';
import type { State } from '../lib/store';

const state = {
  plannerTasks: [],
  focusHistory: [],
} as unknown as State;

describe('Sakha action registry', () => {
  it('creates a real planner task and prevents the same task on retry', () => {
    const dispatch = jest.fn();
    const first = executeSakhaAction({ name: 'createPlannerTask', args: { label: 'Revise Polity', targetDate: '2026-12-13', minutes: 45 } }, state, dispatch, {} as never);
    expect(first.status).toBe('success');
    expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ type: 'savePlannerTasks' }));

    const duplicateState = { ...state, plannerTasks: [(dispatch.mock.calls[0][0] as { tasks: State['plannerTasks'] }).tasks[0]] } as unknown as State;
    const duplicate = executeSakhaAction({ name: 'createPlannerTask', args: { label: 'revise polity', targetDate: '2026-12-13' } }, duplicateState, jest.fn(), {} as never);
    expect(duplicate.status).toBe('success');
    expect(duplicate.message).toMatch(/already exists/i);
  });

  it('requires confirmation before deleting a task', () => {
    const task = { id: 't1', label: 'Delete me', targetDate: '2026-12-13' };
    const result = executeSakhaAction({ name: 'deletePlannerTask', args: { taskId: 't1' } }, { ...state, plannerTasks: [task] } as unknown as State, jest.fn(), {} as never);
    expect(result.status).toBe('confirmation_required');
  });

  it('rejects invalid task parameters', () => {
    const result = executeSakhaAction({ name: 'createPlannerTask', args: { label: '', targetDate: 'tomorrow' } }, state, jest.fn(), {} as never);
    expect(result.status).toBe('failure');
  });
});

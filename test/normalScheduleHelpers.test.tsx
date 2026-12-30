import { evaluateNormalScheduleStatus, isScheduleActiveAt } from '../utils/normalScheduleHelpers';
import type { NormalModeSchedule } from '../types/normalSchedule';

const overnight: NormalModeSchedule = { id: 'night', label: 'Night', startTime: '22:00', endTime: '06:00', days: [1], enabled: true };

describe('normal schedule helpers', () => {
  it('supports overnight windows across the following day', () => {
    expect(isScheduleActiveAt(overnight, new Date(2026, 5, 1, 23, 0))).toBe(true);
    expect(isScheduleActiveAt(overnight, new Date(2026, 5, 2, 5, 59))).toBe(true);
    expect(isScheduleActiveAt(overnight, new Date(2026, 5, 2, 6, 0))).toBe(false);
  });

  it('keeps manual blocking active when no schedules are enabled', () => {
    expect(evaluateNormalScheduleStatus([], new Date()).isBlockingActiveNow).toBe(true);
  });
});

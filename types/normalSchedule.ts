export interface NormalModeSchedule {
  id: string;
  label: string;
  startTime: string;
  endTime: string;
  days: number[];
  enabled: boolean;
}

export interface NormalScheduleRuntimeStatus {
  hasEnabledSchedules: boolean;
  enabledSchedules: NormalModeSchedule[];
  activeSchedules: NormalModeSchedule[];
  isBlockingActiveNow: boolean;
  nextTransitionTimestampMs: number | null;
}

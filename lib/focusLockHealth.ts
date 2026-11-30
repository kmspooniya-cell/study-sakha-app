import type { BlockingStatus } from './focusLockNative';

export type AccessibilityServiceHealth =
  | 'unknown'
  | 'disabled'
  | 'initializing'
  | 'connected'
  | 'disconnected'
  | 'initialization_failed';

export function getAccessibilityServiceHealth(
  status: BlockingStatus | null | undefined,
): AccessibilityServiceHealth {
  if (!status || status.available === false) return 'unknown';
  if (!status.accessibilityEnabled) return 'disabled';
  if (status.accessibilityServiceState) return status.accessibilityServiceState;
  return status.serviceRunning ? 'connected' : 'disconnected';
}

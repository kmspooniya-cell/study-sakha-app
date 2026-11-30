import { describe, expect, it } from '@jest/globals';
import type { BlockingStatus } from '../lib/focusLockNative';
import { getAccessibilityServiceHealth } from '../lib/focusLockHealth';

function status(overrides: Partial<BlockingStatus> = {}): BlockingStatus {
  return {
    available: true,
    accessibilityEnabled: true,
    usageAccessEnabled: false,
    serviceRunning: false,
    activeSession: null,
    ...overrides,
  };
}

describe('Focus Lock Accessibility service health', () => {
  it('distinguishes Android permission revocation from a disconnected service', () => {
    expect(getAccessibilityServiceHealth(null)).toBe('unknown');
    expect(getAccessibilityServiceHealth(status({ accessibilityEnabled: false }))).toBe('disabled');
    expect(getAccessibilityServiceHealth(status({
      accessibilityEnabled: false,
      serviceRunning: true,
    }))).toBe('disabled');
    expect(getAccessibilityServiceHealth(status())).toBe('disconnected');
  });

  it('uses the native lifecycle state when service initialization is not complete', () => {
    expect(getAccessibilityServiceHealth(status({
      accessibilityServiceState: 'initializing',
    }))).toBe('initializing');
    expect(getAccessibilityServiceHealth(status({
      accessibilityServiceState: 'initialization_failed',
    }))).toBe('initialization_failed');
  });

  it('preserves connected detection for native modules without lifecycle details', () => {
    expect(getAccessibilityServiceHealth(status({ serviceRunning: true }))).toBe('connected');
    expect(getAccessibilityServiceHealth(status({ available: false }))).toBe('unknown');
  });
});

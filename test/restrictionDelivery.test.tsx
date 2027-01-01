import { describe, expect, it } from '@jest/globals';
import {
  parseRestrictionDeliveryUrl,
  RestrictionDeliveryTracker,
} from '../lib/restrictionDelivery';
import {
  clearRecentFocusDiagnostics,
  getRecentFocusDiagnostics,
  logFocusDiagnostic,
} from '../lib/focusDiagnostics';

describe('combined native redirect and deep-link restriction delivery', () => {
  it('accepts native first and deduplicates a matching deep link', () => {
    const tracker = new RestrictionDeliveryTracker();
    const native = {
      attemptId: 'redirect-com.example.app-123',
      blockedPackageId: 'com.example.app',
      blockedAppName: 'Example',
    };
    const deepLink = parseRestrictionDeliveryUrl(
      'studysakha://focus/lock?showRestriction=true&attemptId=redirect-com.example.app-123&blockedPackageId=com.example.app&blockedAppName=Example',
    );

    expect(tracker.accept(native)).toBe(true);
    expect(tracker.accept(deepLink)).toBe(false);
  });

  it('accepts deep link first and deduplicates the matching native event', () => {
    const tracker = new RestrictionDeliveryTracker();
    const deepLink = parseRestrictionDeliveryUrl(
      'studysakha://focus/lock?showRestriction=true&attemptId=redirect-com.example.app-456&blockedPackageId=com.example.app&blockedAppName=Example',
    );
    const native = {
      attemptId: 'redirect-com.example.app-456',
      blockedPackageId: 'com.example.app',
      blockedAppName: 'Example',
    };

    expect(tracker.accept(deepLink)).toBe(true);
    expect(tracker.accept(native)).toBe(false);
  });

  it('deduplicates repeated delivery of the same attempt', () => {
    const tracker = new RestrictionDeliveryTracker();
    const attempt = {
      attemptId: 'redirect-com.example.app-789',
      blockedPackageId: 'com.example.app',
      blockedAppName: 'Example',
    };

    expect(tracker.accept(attempt)).toBe(true);
    expect(tracker.accept(attempt)).toBe(false);
    expect(tracker.accept(attempt)).toBe(false);
  });

  it('allows a later legitimate attempt even for the same blocked app', () => {
    const tracker = new RestrictionDeliveryTracker();

    expect(tracker.accept({
      attemptId: 'redirect-com.example.app-100',
      blockedPackageId: 'com.example.app',
      blockedAppName: 'Example',
    })).toBe(true);
    expect(tracker.accept({
      attemptId: 'redirect-com.example.app-100',
      blockedPackageId: 'com.example.app',
      blockedAppName: 'Example',
    })).toBe(false);
    expect(tracker.accept({
      attemptId: 'redirect-com.example.app-101',
      blockedPackageId: 'com.example.app',
      blockedAppName: 'Example',
    })).toBe(true);
  });

  it('uses package fallback for payloads without an attempt id', () => {
    const tracker = new RestrictionDeliveryTracker();
    const payload = { blockedPackageId: 'com.example.app', blockedAppName: 'Example' };

    expect(tracker.accept(payload)).toBe(true);
    expect(tracker.accept(payload)).toBe(false);
  });

  it('captures the original error and stack with preceding diagnostics', () => {
    clearRecentFocusDiagnostics();
    logFocusDiagnostic('native.app_redirected', { attemptId: 'redirect-com.example.app-900' });
    logFocusDiagnostic('deep_link.received', { attemptId: 'redirect-com.example.app-900' });

    const error = new Error('Maximum update depth exceeded');
    const componentStack = '\n    in FocusLockScreen\n    in AppErrorBoundary';
    logFocusDiagnostic('react.error_boundary.capture', {
      error,
      message: error.message,
      stack: error.stack ?? null,
      componentStack,
      precedingEvents: getRecentFocusDiagnostics(),
    });

    const recent = getRecentFocusDiagnostics();
    expect(recent.length).toBe(3);
    expect(recent[0].event).toBe('native.app_redirected');
    expect(recent[1].event).toBe('deep_link.received');
    expect(recent[2].details.error).toBe(error);
    expect(recent[2].details.message).toBe('Maximum update depth exceeded');
    expect(recent[2].details.stack).toBe(error.stack);
    expect(recent[2].details.componentStack).toBe(componentStack);
  });
});

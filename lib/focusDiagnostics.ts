let sequence = 0;
const recentEvents: Array<{ sequence: number; timestamp: string; event: string; details: Record<string, unknown> }> = [];
const MAX_RECENT_EVENTS = 50;

/** Development-only lifecycle tracing that does not touch React state. */
export function logFocusDiagnostic(event: string, details: Record<string, unknown> = {}): number | null {
  sequence += 1;
  const entry = {
    sequence,
    timestamp: new Date().toISOString(),
    event,
    details,
  };
  recentEvents.push(entry);
  if (recentEvents.length > MAX_RECENT_EVENTS) recentEvents.shift();
  if (!__DEV__ || process.env.NODE_ENV === 'test') return sequence;
  console.info('[FocusDiagnostic]', {
    sequence: entry.sequence,
    timestamp: entry.timestamp,
    event: entry.event,
    ...details,
  });
  return sequence;
}

export function getRecentFocusDiagnostics(): ReadonlyArray<{
  sequence: number;
  timestamp: string;
  event: string;
  details: Record<string, unknown>;
}> {
  return recentEvents.map((entry) => ({
    sequence: entry.sequence,
    timestamp: entry.timestamp,
    event: entry.event,
    details: entry.details,
  }));
}

export function clearRecentFocusDiagnostics(): void {
  recentEvents.length = 0;
}

export function sanitizeFocusDiagnosticUrl(url: string): string {
  return url.replace(/([?&](?:access_token|refresh_token|token|inviteToken|code|state)=)[^&#]*/gi, '$1[redacted]');
}

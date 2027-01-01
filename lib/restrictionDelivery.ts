export type RestrictionDeliveryInput = {
  attemptId?: string | null;
  blockedPackageId?: string | null;
  blockedAppName?: string | null;
};

export class RestrictionDeliveryTracker {
  private readonly deliveredKeys = new Set<string>();

  getKey(input: RestrictionDeliveryInput): string {
    if (input.attemptId) return `attempt:${input.attemptId}`;
    if (input.blockedPackageId) return `package:${input.blockedPackageId}`;
    if (input.blockedAppName) return `app:${input.blockedAppName}`;
    return 'restriction:unknown';
  }

  accept(input: RestrictionDeliveryInput): boolean {
    const key = this.getKey(input);
    if (this.deliveredKeys.has(key)) return false;
    this.deliveredKeys.add(key);
    return true;
  }

  has(input: RestrictionDeliveryInput): boolean {
    return this.deliveredKeys.has(this.getKey(input));
  }

  clear(): void {
    this.deliveredKeys.clear();
  }
}

export const restrictionDeliveryTracker = new RestrictionDeliveryTracker();

export function parseRestrictionDeliveryUrl(urlOrPath: string): RestrictionDeliveryInput {
  const queryStart = urlOrPath.indexOf('?');
  if (queryStart < 0) return {};
  const params = new Map<string, string>();
  for (const part of urlOrPath.slice(queryStart + 1).split('&')) {
    const separator = part.indexOf('=');
    if (separator < 0) continue;
    const key = decodeURIComponent(part.slice(0, separator).replace(/\+/g, ' '));
    const value = decodeURIComponent(part.slice(separator + 1).replace(/\+/g, ' '));
    params.set(key, value);
  }
  return {
    attemptId: params.get('attemptId') ?? undefined,
    blockedPackageId: params.get('blockedPackageId') ?? undefined,
    blockedAppName: params.get('blockedAppName') ?? undefined,
  };
}

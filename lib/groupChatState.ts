import type { ChatMessageItem } from '../components/groups/types';

export interface GroupChatScopedState {
  userId: string | null;
  messagesByBucket: Record<string, ChatMessageItem[]>;
  loadedByBucket: Record<string, boolean>;
  loadingByBucket: Record<string, boolean>;
  loadingOlderByBucket: Record<string, boolean>;
  sendingByBucket: Record<string, boolean>;
  errorByBucket: Record<string, string | null>;
  hasMoreByBucket: Record<string, boolean>;
  unreadByBucket: Record<string, number>;
  firstUnreadIdByBucket: Record<string, string | null>;
  loadedOlderByBucket: Record<string, boolean>;
}

export const EMPTY_CHAT_MESSAGES: ChatMessageItem[] = [];

export function getGroupChatBucketKey(groupId: string, channelId: string): string {
  const normalizedGroupId = groupId.trim();
  const normalizedChannelId = channelId.trim();
  if (!normalizedGroupId || !normalizedChannelId) return '';
  return `${encodeURIComponent(normalizedGroupId)}:${encodeURIComponent(normalizedChannelId)}`;
}

export function createEmptyGroupChatState(userId: string | null): GroupChatScopedState {
  return {
    userId,
    messagesByBucket: {},
    loadedByBucket: {},
    loadingByBucket: {},
    loadingOlderByBucket: {},
    sendingByBucket: {},
    errorByBucket: {},
    hasMoreByBucket: {},
    unreadByBucket: {},
    firstUnreadIdByBucket: {},
    loadedOlderByBucket: {},
  };
}

export function ensureUserScopedChatState(
  state: GroupChatScopedState,
  userId: string | null,
): GroupChatScopedState {
  if (state.userId === userId) return state;
  return createEmptyGroupChatState(userId);
}

export function mergeGroupMessages(
  current: ChatMessageItem[],
  incoming: ChatMessageItem[],
): ChatMessageItem[] {
  const byId = new Map<string, ChatMessageItem>();
  for (const message of current) {
    byId.set(message.id, message);
  }
  for (const message of incoming) {
    byId.set(message.id, message);
  }
  return [...byId.values()].sort((a, b) => {
    const aTime = a.createdAt ? Date.parse(a.createdAt) : Number.MAX_SAFE_INTEGER;
    const bTime = b.createdAt ? Date.parse(b.createdAt) : Number.MAX_SAFE_INTEGER;
    const safeATime = Number.isNaN(aTime) ? Number.MAX_SAFE_INTEGER : aTime;
    const safeBTime = Number.isNaN(bTime) ? Number.MAX_SAFE_INTEGER : bTime;
    return safeATime - safeBTime;
  });
}

/**
 * Reconciles the latest server page for a single (groupId, channelId) bucket.
 * Never pulls in messages from other buckets, clears stale server messages
 * inside the fetched window (for example, deleted messages or empty groups),
 * and preserves in-flight optimistic messages, older paginated history, and
 * realtime messages newer than the fetched snapshot.
 */
export function reconcileFetchedGroupMessages(
  existing: ChatMessageItem[],
  fetched: ChatMessageItem[],
  hasLoadedOlder: boolean,
): ChatMessageItem[] {
  const sortedFetched = mergeGroupMessages([], fetched);
  if (sortedFetched.length === 0) {
    const localPending = existing.filter(
      (message) => message.status === 'sending' || message.status === 'failed',
    );
    return localPending;
  }

  const firstCreatedAt = sortedFetched[0]?.createdAt;
  const lastCreatedAt = sortedFetched[sortedFetched.length - 1]?.createdAt;
  const oldestFetchedMs = firstCreatedAt
    ? Date.parse(firstCreatedAt)
    : Number.NEGATIVE_INFINITY;
  const newestFetchedMs = lastCreatedAt
    ? Date.parse(lastCreatedAt)
    : Number.POSITIVE_INFINITY;

  const preservedLocal = existing.filter((message) => {
    if (message.status === 'sending' || message.status === 'failed') {
      return true;
    }
    if (!message.createdAt) return false;
    const createdMs = Date.parse(message.createdAt);
    if (Number.isNaN(createdMs)) return false;
    if (hasLoadedOlder && Number.isFinite(oldestFetchedMs) && createdMs < oldestFetchedMs) {
      return true;
    }
    if (Number.isFinite(newestFetchedMs) && createdMs > newestFetchedMs) {
      return true;
    }
    return false;
  });

  return mergeGroupMessages(preservedLocal, sortedFetched);
}

export function clearBucketsForGroup(
  state: GroupChatScopedState,
  groupId: string,
): GroupChatScopedState {
  const normalizedGroupId = groupId.trim();
  if (!normalizedGroupId) return state;
  const prefix = `${encodeURIComponent(normalizedGroupId)}:`;
  const omitPrefix = <T>(record: Record<string, T>): Record<string, T> => {
    const next: Record<string, T> = {};
    for (const [key, value] of Object.entries(record)) {
      if (!key.startsWith(prefix)) {
        next[key] = value;
      }
    }
    return next;
  };
  return {
    ...state,
    messagesByBucket: omitPrefix(state.messagesByBucket),
    loadedByBucket: omitPrefix(state.loadedByBucket),
    loadingByBucket: omitPrefix(state.loadingByBucket),
    loadingOlderByBucket: omitPrefix(state.loadingOlderByBucket),
    sendingByBucket: omitPrefix(state.sendingByBucket),
    errorByBucket: omitPrefix(state.errorByBucket),
    hasMoreByBucket: omitPrefix(state.hasMoreByBucket),
    unreadByBucket: omitPrefix(state.unreadByBucket),
    firstUnreadIdByBucket: omitPrefix(state.firstUnreadIdByBucket),
    loadedOlderByBucket: omitPrefix(state.loadedOlderByBucket),
  };
}

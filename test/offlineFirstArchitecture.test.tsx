import { beforeEach, describe, expect, it, jest } from '@jest/globals';

const mockAsyncStorage = new Map<string, string>();
const mockSecureStore = new Map<string, string>();

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (key: string) => mockAsyncStorage.get(key) ?? null),
  setItem: jest.fn(async (key: string, value: string) => {
    mockAsyncStorage.set(key, value);
  }),
  removeItem: jest.fn(async (key: string) => {
    mockAsyncStorage.delete(key);
  }),
  getAllKeys: jest.fn(async () => [...mockAsyncStorage.keys()]),
}));

jest.mock('expo-secure-store', () => ({
  AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 1,
  getItemAsync: jest.fn(async (key: string) => mockSecureStore.get(key) ?? null),
  setItemAsync: jest.fn(async (key: string, value: string) => {
    mockSecureStore.set(key, value);
  }),
  deleteItemAsync: jest.fn(async (key: string) => {
    mockSecureStore.delete(key);
  }),
}));

jest.mock('react-native', () => ({
  Platform: { OS: 'android' },
  AppState: { addEventListener: jest.fn(() => ({ remove: jest.fn() })) },
  Pressable: 'Pressable',
  Text: 'Text',
  View: 'View',
}));

const mockPull = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockPush = jest.fn<(...args: unknown[]) => Promise<unknown>>();

jest.mock('../lib/sync/syncRepository', () => ({
  pullAccountDocument: (...args: unknown[]) => mockPull(...args),
  pushAccountDocument: (...args: unknown[]) => mockPush(...args),
}));

jest.mock('../lib/supabase', () => ({
  STUDENT_CONTENT_BUCKET: 'Student-content',
  supabaseConfigured: true,
  supabase: {
    auth: {
      getSession: jest.fn(async () => ({ data: { session: null }, error: null })),
      onAuthStateChange: jest.fn(() => ({ data: { subscription: { unsubscribe: jest.fn() } } })),
    },
    channel: jest.fn(() => ({
      on: jest.fn().mockReturnThis(),
      subscribe: jest.fn().mockReturnThis(),
    })),
    removeChannel: jest.fn(async () => 'ok'),
  },
}));

import {
  clearPersistedUserSnapshot,
  readPersistedUserSnapshot,
  savePersistedUserSnapshot,
  secureAuthStorage,
} from '../lib/secureAuthStorage';
import { reportNetworkFailure, reportNetworkSuccess } from '../lib/connectivity';
import { AccountSyncEngine } from '../lib/sync/syncEngine';
import { readSyncQueue } from '../lib/sync/syncQueue';
import { addTombstones, mergeAccountDocuments } from '../lib/sync/syncConflictResolver';
import type { AccountSyncDocument } from '../lib/sync/syncTypes';
import { classifyAuthFailure } from '../lib/store';

function makeDoc(overrides: Partial<AccountSyncDocument> = {}): AccountSyncDocument {
  return {
    schemaVersion: 1,
    updatedAt: '2026-12-26T00:00:00.000Z',
    deviceId: 'device-1',
    tombstones: {},
    notes: [],
    plannerTasks: [],
    journalEntries: [],
    ...overrides,
  };
}

describe('Offline-First Architecture', () => {
  beforeEach(() => {
    mockAsyncStorage.clear();
    mockSecureStore.clear();
    mockPull.mockReset();
    mockPush.mockReset();
  });

  describe('Secure Session Storage', () => {
    it('stores large Supabase sessions in chunked SecureStore and never leaves plaintext in AsyncStorage', async () => {
      const largeSession = JSON.stringify({
        access_token: 'a'.repeat(2200),
        refresh_token: 'r'.repeat(400),
      });
      await secureAuthStorage.setItem('sb-test-auth-token', largeSession);

      expect(mockAsyncStorage.has('sb-test-auth-token')).toBe(false);
      expect(mockSecureStore.get('sb-test-auth-token')).toBe('__chunked__:2');

      const restored = await secureAuthStorage.getItem('sb-test-auth-token');
      expect(restored).toBe(largeSession);

      await secureAuthStorage.removeItem('sb-test-auth-token');
      expect(await secureAuthStorage.getItem('sb-test-auth-token')).toBeNull();
      expect(mockSecureStore.size).toBe(0);
    });

    it('migrates legacy AsyncStorage session keys into SecureStore and removes plain-text copy', async () => {
      mockAsyncStorage.set('sb-legacy-token', '{"access_token":"legacy"}');
      const value = await secureAuthStorage.getItem('sb-legacy-token');

      expect(value).toBe('{"access_token":"legacy"}');
      expect(mockAsyncStorage.has('sb-legacy-token')).toBe(false);
      expect(mockSecureStore.get('sb-legacy-token')).toBe('{"access_token":"legacy"}');
    });

    it('persists and clears user snapshot in SecureStore', async () => {
      await savePersistedUserSnapshot({
        id: 'user-1',
        name: 'Aarav',
        email: 'aarav@example.in',
        role: 'learner',
        exam: 'upsc',
        joined: '2026-01-01',
      });

      const restored = await readPersistedUserSnapshot();
      expect(restored?.id).toBe('user-1');
      expect(restored?.name).toBe('Aarav');

      await clearPersistedUserSnapshot();
      expect(await readPersistedUserSnapshot()).toBeNull();
    });
  });

  describe('Auth Failure Classification', () => {
    it('classifies network/fetch/retryable errors as network_unavailable, not token_refresh_failed', () => {
      expect(classifyAuthFailure({ name: 'AuthRetryableFetchError', message: 'Failed to fetch', status: 0 })).toBe('network_unavailable');
      expect(classifyAuthFailure(new Error('Network request failed'))).toBe('network_unavailable');
      expect(classifyAuthFailure({ status: 503, message: 'Service unavailable' })).toBe('network_unavailable');
    });

    it('classifies genuine invalid/revoked refresh tokens as token_refresh_failed', () => {
      expect(classifyAuthFailure({ status: 401, message: 'Invalid Refresh Token: Refresh Token Not Found' })).toBe('token_refresh_failed');
      expect(classifyAuthFailure({ code: 'refresh_token_not_found', message: 'refresh_token_not_found' })).toBe('token_refresh_failed');
    });
  });

  describe('Persistent Sync Queue & Offline Edits', () => {
    it('enqueues offline edits after an offline launch and syncs them automatically when connectivity returns', async () => {
      // Simulate offline launch: initial pull fails with network error.
      mockPull.mockRejectedValue(new Error('Network request failed'));

      const engine = new AccountSyncEngine();
      const statuses: string[] = [];
      const remoteUpdates: AccountSyncDocument[] = [];

      await engine.start(
        'user-offline-1',
        makeDoc({ notes: [{ id: 'n1', title: 'Initial', updatedAt: 100 }] }),
        (doc) => remoteUpdates.push(doc),
        (status) => statuses.push(status),
      );

      // User makes offline edits to notes, journal, and boost.
      await engine.submit(
        makeDoc({
          notes: [
            { id: 'n1', title: 'Initial', updatedAt: 100 },
            { id: 'n2', title: 'Offline Note', updatedAt: 200 },
          ],
          journalEntries: [{ id: 'j1', title: 'Offline Reflection', updatedAt: 250 }],
          boostState: { hydrationMl: 1500 },
          boostStateUpdatedAt: '2026-12-26T00:05:00.000Z',
        }),
        { moduleName: 'notes', operationType: 'UPDATE' },
      );

      const persistedQueue = await readSyncQueue('user-offline-1');
      expect(persistedQueue).toHaveLength(1);
      expect(persistedQueue[0].userId).toBe('user-offline-1');
      expect(persistedQueue[0].moduleName).toBe('notes');
      expect(persistedQueue[0].operationId).toBeTruthy();

      // Now connectivity returns!
      mockPull.mockResolvedValueOnce({
        version: 3,
        document: makeDoc({
          notes: [{ id: 'n1', title: 'Initial', updatedAt: 100 }],
        }),
        updated_at: '2026-12-26T00:01:00.000Z',
      });
      mockPush.mockResolvedValueOnce({
        accepted: true,
        row: {
          version: 4,
          document: makeDoc({
            notes: [
              { id: 'n1', title: 'Initial', updatedAt: 100 },
              { id: 'n2', title: 'Offline Note', updatedAt: 200 },
            ],
            journalEntries: [{ id: 'j1', title: 'Offline Reflection', updatedAt: 250 }],
            boostState: { hydrationMl: 1500 },
            boostStateUpdatedAt: '2026-12-26T00:05:00.000Z',
          }),
          updated_at: '2026-12-26T00:06:00.000Z',
        },
      });

      reportNetworkFailure();
      reportNetworkSuccess();
      await new Promise((resolve) => setTimeout(resolve, 25));
      await engine.flush();

      expect(mockPull).toHaveBeenCalled();
      expect(mockPush).toHaveBeenCalledTimes(1);
      expect(await readSyncQueue('user-offline-1')).toHaveLength(0);
      expect(statuses[statuses.length - 1]).toBe('synced');

      await engine.stop();
    });

    it('merges journal entries with tombstones and preserves newer boost state', () => {
      const withDeletion = addTombstones(
        makeDoc({ journalEntries: [{ id: 'j1', title: 'Old', updatedAt: 10 }] }),
        makeDoc({ journalEntries: [], updatedAt: '2026-12-26T01:00:00.000Z' }),
      );
      const merged = mergeAccountDocuments(
        {
          ...withDeletion,
          boostState: { hydrationMl: 2000 },
          boostStateUpdatedAt: '2026-12-26T01:05:00.000Z',
        },
        makeDoc({
          journalEntries: [
            { id: 'j1', title: 'Stale', updatedAt: 10 },
            { id: 'j2', title: 'Other Device', updatedAt: 20 },
          ],
          boostState: { hydrationMl: 500 },
          boostStateUpdatedAt: '2026-12-26T00:30:00.000Z',
        }),
      );

      expect(merged.journalEntries).toEqual([{ id: 'j2', title: 'Other Device', updatedAt: 20 }]);
      expect(merged.boostState).toEqual({ hydrationMl: 2000 });
    });

    it('isolates pending queues across account switches and never writes null queue keys on mid-flight stop', async () => {
      mockPull.mockRejectedValue(new Error('Network request failed'));

      const engine = new AccountSyncEngine();
      await engine.start(
        'user-A',
        makeDoc({ notes: [{ id: 'a1', title: 'User A', updatedAt: 10 }] }),
        () => {},
        () => {},
      );
      await engine.submit(
        makeDoc({ notes: [{ id: 'a1', title: 'User A Offline', updatedAt: 20 }] }),
        { moduleName: 'notes', operationType: 'UPDATE' },
      );

      // Switch to user-B while offline: user-A's queue remains untouched.
      await engine.stop();
      await engine.start(
        'user-B',
        makeDoc({ notes: [{ id: 'b1', title: 'User B', updatedAt: 15 }] }),
        () => {},
        () => {},
      );
      expect(await readSyncQueue('user-A')).toHaveLength(1);
      expect(await readSyncQueue('user-B')).toHaveLength(0);

      // Simulate user-B going online and stopping mid-flight during push.
      mockPull.mockResolvedValueOnce({
        version: 1,
        document: makeDoc({ notes: [{ id: 'b1', title: 'User B', updatedAt: 15 }] }),
        updated_at: '2026-12-26T00:00:00.000Z',
      });
      let resolvePush!: (value: unknown) => void;
      let markPushStarted!: () => void;
      const pushStarted = new Promise<void>((resolve) => {
        markPushStarted = resolve;
      });
      mockPush.mockImplementationOnce(() => {
        markPushStarted();
        return new Promise((resolve) => {
          resolvePush = resolve;
        });
      });

      await engine.submit(
        makeDoc({ notes: [{ id: 'b1', title: 'User B Updated', updatedAt: 25 }] }),
        { moduleName: 'notes', operationType: 'UPDATE' },
      );

      await pushStarted;
      const stopPromise = engine.stop();
      resolvePush({
        accepted: true,
        row: {
          version: 2,
          document: makeDoc({ notes: [{ id: 'b1', title: 'User B Updated', updatedAt: 25 }] }),
          updated_at: '2026-12-26T00:01:00.000Z',
        },
      });
      await stopPromise;
      await new Promise((resolve) => setTimeout(resolve, 15));

      expect(mockAsyncStorage.has('study-sakha-sync-queue-v1:null')).toBe(false);
      expect(await readSyncQueue('user-B')).toHaveLength(0);
      expect(await readSyncQueue('user-A')).toHaveLength(1);
    });

    it('retains failed operations with exponential backoff and never discards them', async () => {
      mockPull.mockResolvedValueOnce({
        version: 1,
        document: makeDoc(),
        updated_at: '2026-12-26T00:00:00.000Z',
      });
      mockPush.mockRejectedValueOnce(new Error('Network request failed'));

      const engine = new AccountSyncEngine();
      const statuses: string[] = [];
      await engine.start(
        'user-retry',
        makeDoc(),
        () => {},
        (s) => statuses.push(s),
      );
      await engine.submit(
        makeDoc({ notes: [{ id: 'n1', title: 'Pending', updatedAt: 100 }] }),
        { moduleName: 'notes', operationType: 'CREATE' },
      );
      await new Promise((resolve) => setTimeout(resolve, 25));

      const queue = await readSyncQueue('user-retry');
      expect(queue).toHaveLength(1);
      expect(queue[0].attempts).toBe(1);
      expect(queue[0].syncStatus).toBe('failed');
      expect(queue[0].lastError).toContain('Network request failed');
      expect(queue[0].nextAttemptAt).toBeGreaterThan(Date.now());
      expect(statuses).toContain('offline');

      await engine.stop();
    });
  });
});

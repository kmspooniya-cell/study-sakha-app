import type { RealtimeChannel } from '@supabase/supabase-js';
import { reportNetworkFailure, reportNetworkSuccess, subscribeConnectivity } from '../connectivity';
import { supabase, supabaseConfigured } from '../supabase';
import { addTombstones, mergeAccountDocuments } from './syncConflictResolver';
import { getDeviceId, readSyncQueue, writeSyncQueue } from './syncQueue';
import { pullAccountDocument, pushAccountDocument } from './syncRepository';
import type { AccountSyncDocument, StoredSyncOperation, SyncOperationType, SyncStatus } from './syncTypes';

const RETRY_BASE_MS = 1500;
const RETRY_MAX_MS = 5 * 60 * 1000;

function isNetworkLikeError(error: unknown): boolean {
  const message = (error instanceof Error ? error.message : String(error ?? '')).toLowerCase();
  return (
    message.includes('network') ||
    message.includes('fetch') ||
    message.includes('offline') ||
    message.includes('timeout') ||
    message.includes('timed out') ||
    message.includes('aborted') ||
    message.includes('failed to reach') ||
    message.includes('could not be reached')
  );
}

export class AccountSyncEngine {
  private userId: string | null = null;
  private deviceId = '';
  private version = 0;
  private queue: StoredSyncOperation[] = [];
  private channel: RealtimeChannel | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private unsubscribeConnectivity: (() => void) | null = null;
  private flushing = false;
  private stopped = true;
  private initialized = false;
  private needsInitialPull = false;
  private lastDocument: AccountSyncDocument | null = null;
  private onRemote: ((document: AccountSyncDocument) => void) | null = null;
  private onStatus: ((status: SyncStatus) => void) | null = null;

  async start(
    userId: string,
    localDocument: AccountSyncDocument,
    onRemote: (document: AccountSyncDocument) => void,
    onStatus: (status: SyncStatus) => void,
  ) {
    await this.stop();
    this.stopped = false;
    this.initialized = false;
    this.needsInitialPull = false;
    this.userId = userId;
    this.onRemote = onRemote;
    this.onStatus = onStatus;
    this.deviceId = await getDeviceId();
    this.queue = await readSyncQueue(userId);
    this.lastDocument = this.queue.length
      ? mergeAccountDocuments(
          { ...localDocument, deviceId: this.deviceId },
          this.queue[this.queue.length - 1].document,
        )
      : { ...localDocument, deviceId: this.deviceId };
    this.setStatus(this.queue.length > 0 ? 'pending' : 'syncing');

    // Allow offline edits to enqueue immediately even if the initial pull fails.
    this.initialized = true;

    let wasOnline = false;
    this.unsubscribeConnectivity = subscribeConnectivity((conn) => {
      if (this.stopped) return;
      const becameOnline = !wasOnline && conn.isOnline;
      wasOnline = conn.isOnline;
      if (becameOnline) {
        void this.flush();
      } else if (!conn.isOnline) {
        this.setStatus(this.queue.length > 0 ? 'pending' : 'offline');
      }
    });

    try {
      await this.performInitialPull(userId, localDocument);
      await this.flush();
      this.subscribe();
      this.timer = setInterval(() => { void this.flush(); }, 30_000);
      (this.timer as { unref?: () => void }).unref?.();
      if (!this.queue.length) this.setStatus('synced');
    } catch (error) {
      this.needsInitialPull = true;
      if (isNetworkLikeError(error)) reportNetworkFailure();
      console.warn('Account synchronization is temporarily unavailable:', error);
      this.timer = setInterval(() => { void this.flush(); }, 30_000);
      (this.timer as { unref?: () => void }).unref?.();
      this.scheduleRetry(RETRY_BASE_MS);
      this.setStatus(this.queue.length ? 'pending' : 'offline');
    }
  }

  private async performInitialPull(userId: string, localDocument: AccountSyncDocument) {
    const remote = await pullAccountDocument(userId);
    reportNetworkSuccess();
    this.needsInitialPull = false;
    if (remote) {
      this.version = remote.version;
      // A clean device must not overwrite the account with a freshly-created
      // local timestamp. Only merge local state when this user has durable
      // pending work from an offline session.
      const pendingLocal = this.queue.length
        ? mergeAccountDocuments(localDocument, this.queue[this.queue.length - 1].document)
        : localDocument;
      const merged = this.queue.length
        ? mergeAccountDocuments(pendingLocal, remote.document)
        : remote.document;
      this.lastDocument = merged;
      this.onRemote?.(merged);
      if (JSON.stringify(merged) !== JSON.stringify(remote.document)) {
        if (this.queue.length > 0) {
          this.queue[0] = {
            ...this.queue[0],
            document: merged,
            baseVersion: remote.version,
            nextAttemptAt: Date.now(),
          };
          await writeSyncQueue(userId, this.queue);
          this.setStatus('pending');
        } else {
          await this.enqueue(merged, remote.version, 'UPDATE', 'account_sync');
        }
      }
    } else if (!this.queue.length) {
      await this.enqueue(this.lastDocument ?? { ...localDocument, deviceId: this.deviceId }, 0, 'CREATE', 'account_sync');
    }
  }

  async stop() {
    this.stopped = true;
    this.initialized = false;
    this.needsInitialPull = false;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    this.unsubscribeConnectivity?.();
    this.unsubscribeConnectivity = null;
    if (this.channel) {
      try {
        await supabase.removeChannel(this.channel);
      } catch (error) {
        console.warn('Account sync channel cleanup failed:', error);
      }
    }
    this.channel = null;
    this.userId = null;
    this.onRemote = null;
    this.onStatus = null;
    this.queue = [];
    this.version = 0;
    this.lastDocument = null;
  }

  async submit(
    document: AccountSyncDocument,
    meta?: { moduleName?: string; recordId?: string; operationType?: SyncOperationType },
  ) {
    if (this.stopped || !this.userId || !this.initialized) return;
    const updatedAt = new Date().toISOString();
    const nextDocument: AccountSyncDocument = { ...document, deviceId: this.deviceId, updatedAt };
    const comparable = (value: AccountSyncDocument) =>
      JSON.stringify({ ...value, updatedAt: '', deviceId: '', tombstones: {}, fieldUpdatedAt: undefined });
    if (this.lastDocument && comparable(this.lastDocument) === comparable(nextDocument)) return;
    const fieldUpdatedAt = { ...(this.lastDocument?.fieldUpdatedAt ?? {}), ...(nextDocument.fieldUpdatedAt ?? {}) };
    if (this.lastDocument?.settings && nextDocument.settings && typeof this.lastDocument.settings === 'object' && typeof nextDocument.settings === 'object') {
      const before = this.lastDocument.settings as Record<string, unknown>;
      const after = nextDocument.settings as Record<string, unknown>;
      for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
        if (JSON.stringify(before[key]) !== JSON.stringify(after[key])) fieldUpdatedAt[`settings.${key}`] = updatedAt;
      }
    }
    const withTombstones = addTombstones(this.lastDocument, { ...nextDocument, fieldUpdatedAt });
    this.lastDocument = withTombstones;
    await this.enqueue(
      withTombstones,
      this.version,
      meta?.operationType ?? 'UPDATE',
      meta?.moduleName ?? 'account_sync',
      meta?.recordId,
    );
    void this.flush();
  }

  private async enqueue(
    document: AccountSyncDocument,
    baseVersion: number,
    operationType: SyncOperationType = 'UPDATE',
    moduleName = 'account_sync',
    recordId = 'account-document',
  ) {
    if (!this.userId) return;
    const nowIso = new Date().toISOString();
    const operationId = `${this.deviceId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const operation: StoredSyncOperation = {
      id: operationId,
      operationId,
      userId: this.userId,
      recordId,
      moduleName,
      operationType,
      updatedAt: document.updatedAt || nowIso,
      syncStatus: 'pending',
      lastError: null,
      document,
      baseVersion,
      createdAt: nowIso,
      attempts: 0,
      nextAttemptAt: Date.now(),
    };
    // A full snapshot is used, so only the newest operation is needed. The
    // previous operation remains represented by its local document.
    this.queue = [...this.queue.filter((item) => item.userId !== this.userId), operation];
    await writeSyncQueue(this.userId, this.queue);
    this.setStatus('pending');
  }

  private scheduleRetry(delayMs: number) {
    if (this.stopped) return;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      void this.flush();
    }, Math.max(250, delayMs));
    (this.retryTimer as { unref?: () => void }).unref?.();
  }

  private subscribe() {
    if (!this.userId || !supabaseConfigured || typeof supabase.channel !== 'function' || this.channel) return;
    this.channel = supabase
      .channel(`account-sync:${this.userId}`)
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'account_sync_documents', filter: `user_id=eq.${this.userId}`,
      }, (payload) => {
        const next = payload.new as { version?: unknown; document?: unknown; updated_at?: unknown };
        if (typeof next.version !== 'number' || !next.document || typeof next.document !== 'object') return;
        if (next.version <= this.version) return;
        this.version = next.version;
        const merged = mergeAccountDocuments(this.lastDocument ?? next.document as AccountSyncDocument, next.document as AccountSyncDocument);
        this.lastDocument = merged;
        this.onRemote?.(merged);
        void this.flush();
      })
      .subscribe();
  }

  async flush() {
    const activeUserId = this.userId;
    if (this.flushing || this.stopped || !activeUserId || !supabaseConfigured) return;
    this.flushing = true;
    try {
      if (this.needsInitialPull && this.lastDocument) {
        try {
          await this.performInitialPull(activeUserId, this.lastDocument);
          if (this.stopped || this.userId !== activeUserId) return;
          this.subscribe();
        } catch (error) {
          if (this.stopped || this.userId !== activeUserId) return;
          if (isNetworkLikeError(error)) reportNetworkFailure();
          this.scheduleRetry(RETRY_BASE_MS);
          this.setStatus(this.queue.length > 0 ? 'pending' : 'offline');
          return;
        }
      }

      while (!this.stopped && this.userId === activeUserId && this.queue.length) {
        const operation = this.queue[0];
        if (operation.userId !== activeUserId) {
          this.queue.shift();
          await writeSyncQueue(activeUserId, this.queue);
          continue;
        }
        if (operation.nextAttemptAt > Date.now()) {
          this.scheduleRetry(operation.nextAttemptAt - Date.now());
          break;
        }
        this.setStatus('syncing');
        try {
          const result = await pushAccountDocument(operation.document, operation.baseVersion, this.deviceId);
          reportNetworkSuccess();
          if (this.stopped || this.userId !== activeUserId) {
            // Engine stopped mid-flight (e.g. logout/account switch).
            // If accepted by server, still remove the accepted op from activeUserId's queue.
            if (result.accepted) {
              const stored = await readSyncQueue(activeUserId);
              await writeSyncQueue(activeUserId, stored.filter((item) => item.id !== operation.id));
            }
            return;
          }
          if (result.accepted) {
            this.version = result.row.version;
            this.lastDocument = result.row.document;
            this.queue.shift();
            await writeSyncQueue(activeUserId, this.queue);
            continue;
          }
          this.version = result.row.version;
          const merged = mergeAccountDocuments(operation.document, result.row.document);
          this.lastDocument = merged;
          this.onRemote?.(merged);
          this.queue[0] = {
            ...operation,
            document: merged,
            baseVersion: result.row.version,
            attempts: operation.attempts + 1,
            syncStatus: 'pending',
            nextAttemptAt: Date.now(),
          };
          await writeSyncQueue(activeUserId, this.queue);
        } catch (error) {
          const networkError = isNetworkLikeError(error);
          if (networkError) reportNetworkFailure();
          if (this.stopped || this.userId !== activeUserId) return;
          const attempts = operation.attempts + 1;
          const delay = Math.min(RETRY_MAX_MS, RETRY_BASE_MS * (2 ** Math.min(attempts, 8)));
          const message = error instanceof Error ? error.message : String(error ?? 'Sync failed');
          this.queue[0] = {
            ...operation,
            attempts,
            syncStatus: 'failed',
            lastError: message,
            nextAttemptAt: Date.now() + delay,
          };
          await writeSyncQueue(activeUserId, this.queue);
          this.scheduleRetry(delay);
          console.warn('Account sync upload failed; queued for retry:', error);
          this.setStatus(networkError ? 'offline' : 'error');
          break;
        }
      }
      if (this.stopped || this.userId !== activeUserId) return;
      if (this.queue.length === 0 && !this.needsInitialPull) {
        this.setStatus('synced');
      } else if (this.queue.length > 0 && this.queue[0].nextAttemptAt > Date.now()) {
        this.setStatus(this.queue[0].syncStatus === 'failed' ? 'error' : 'pending');
      }
    } finally {
      this.flushing = false;
    }
  }

  private setStatus(status: SyncStatus) {
    this.onStatus?.(status);
  }
}

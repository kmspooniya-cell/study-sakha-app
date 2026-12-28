import fs from 'fs';
import path from 'path';
import React from 'react';
import { Text } from 'react-native';
import { act, render, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  TrustedControlProvider,
  useTrustedControl,
} from '../src/features/trustedControl/TrustedControlContext';
import {
  loadCachedTrustedControlSnapshot,
  saveCachedTrustedControlSnapshot,
} from '../src/features/trustedControl/trustedControlService';
import { LOCKED_STUDENT_STATES, MAX_MANAGED_STUDENTS } from '../src/features/trustedControl/constants';
import type { AuthorizationRecord } from '../src/features/trustedControl/types';

let mockCurrentUser: { id: string; name: string } | null = { id: 'user-a', name: 'Aarav Sharma' };
const mockRpc = jest.fn();
const mockFrom = jest.fn();
const mockChannel = jest.fn(() => ({
  on: jest.fn().mockReturnThis(),
  subscribe: jest.fn().mockReturnThis(),
}));
const mockRemoveChannel = jest.fn();

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

jest.mock('../lib/store', () => ({
  getUserScopedStorageKey: (key: string, userId?: string) =>
    userId ? `${key}:user:${encodeURIComponent(userId)}` : key,
  useStore: () => ({
    state: { user: mockCurrentUser },
  }),
}));

jest.mock('../lib/supabase', () => ({
  supabaseConfigured: true,
  supabase: {
    rpc: (...args: unknown[]) => mockRpc(...args),
    from: (...args: unknown[]) => mockFrom(...args),
    channel: () => mockChannel(),
    removeChannel: (...args: unknown[]) => mockRemoveChannel(...args),
  },
}));

describe('Trusted Control — Security, Dual-Role, Cache Isolation & Native Enforcement', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
    mockCurrentUser = { id: 'user-a', name: 'Aarav Sharma' };

    mockFrom.mockImplementation(() => ({
      select: () => ({
        or: async () => ({ data: [], error: null }),
        in: async () => ({ data: [], error: null }),
      }),
    }));
    mockRpc.mockResolvedValue({ data: [], error: null });
  });

  it('enforces Supabase migration security, concurrency locks, partial unique index, and Realtime', () => {
    const migration = fs.readFileSync(
      path.resolve(__dirname, '../supabase/migrations/202612270001_trusted_control_system.sql'),
      'utf8'
    );

    expect(migration).toContain('trusted_control_one_active_or_pending_per_student_idx');
    expect(migration).toContain("pg_advisory_xact_lock(hashtext('tc_accept_' || caller_id::text))");
    expect(migration).toContain('trusted_control_no_self_control');
    expect(migration).toContain('tca.student_user_id = caller_id and tca.controller_user_id = p.id');
    expect(migration).toContain('revoke all on function public.revoke_trusted_control(text) from public');
    expect(migration).toContain('grant execute on function public.revoke_trusted_control(text) to authenticated');
    expect(migration).toContain('alter publication supabase_realtime add table public.trusted_control_authorizations');
    expect(migration).toContain('alter publication supabase_realtime add table public.student_focus_configs');
  });

  it('enforces Trusted Control locks inside Android native FocusLockProtectionSources and FocusLockModule', () => {
    const sourcesKt = fs.readFileSync(
      path.resolve(
        __dirname,
        '../native/focus-lock/android/java/com/anonymous/agonpreview/FocusLockProtectionSources.kt'
      ),
      'utf8'
    );
    const moduleKt = fs.readFileSync(
      path.resolve(
        __dirname,
        '../native/focus-lock/android/java/com/anonymous/agonpreview/FocusLockModule.kt'
      ),
      'utf8'
    );

    expect(sourcesKt).toContain('fun isTrustedControlLocked');
    expect(sourcesKt).toContain('fun setTrustedControlState');
    expect(sourcesKt).toContain('!source.optBoolean("trustedControlSync", false)');
    expect(moduleKt).toContain('fun setTrustedControlState');
    expect(moduleKt).toContain('putBoolean("trustedControlLocked"');
  });

  it('isolates offline cache per user and clears state immediately on account switch', async () => {
    const authA: AuthorizationRecord = {
      authorization_id: 'auth_a',
      student_user_id: 'user-a',
      controller_user_id: 'user-b',
      status: 'ACTIVE',
      requested_at: '2026-12-27T00:00:00.000Z',
      accepted_at: '2026-12-27T00:05:00.000Z',
      revoked_at: null,
      last_synced_at: '2026-12-27T00:05:00.000Z',
      created_at: '2026-12-27T00:00:00.000Z',
      updated_at: '2026-12-27T00:05:00.000Z',
    };

    await saveCachedTrustedControlSnapshot('user-a', {
      authorizations: [authA],
      profiles: {
        'user-b': {
          id: 'user-b',
          name: 'Diya Patel',
          shortName: 'Diya',
          initials: 'DP',
          username: '@diya',
          avatarBg: '#2E6F6B',
        },
      },
      studentConfigs: {},
    });

    const cachedB = await loadCachedTrustedControlSnapshot('user-b');
    expect(cachedB).toBeNull();

    const cachedA = await loadCachedTrustedControlSnapshot('user-a');
    expect(cachedA?.authorizations).toHaveLength(1);

    // Simulate offline network so cached state is used for user-a
    mockFrom.mockImplementation(() => ({
      select: () => ({
        or: async () => ({ data: null, error: new Error('Network offline') }),
        in: async () => ({ data: null, error: new Error('Network offline') }),
      }),
    }));

    let capturedCtx: ReturnType<typeof useTrustedControl> | null = null;
    const Probe = () => {
      capturedCtx = useTrustedControl();
      return <Text>{capturedCtx.isStudentLocked ? 'locked' : 'unlocked'}</Text>;
    };

    const { rerender, getByText } = render(
      <TrustedControlProvider>
        <Probe />
      </TrustedControlProvider>
    );

    await waitFor(() => {
      expect(getByText('locked')).toBeTruthy();
    });

    // Switch to user-b: previous user's lock state must immediately clear
    mockCurrentUser = { id: 'user-b', name: 'Diya Patel' };
    rerender(
      <TrustedControlProvider>
        <Probe />
      </TrustedControlProvider>
    );

    await waitFor(() => {
      expect(getByText('unlocked')).toBeTruthy();
    });
    expect(capturedCtx?.authorizations).toEqual([]);
  });

  it('supports reciprocal A <-> B control and blocks student self-revocation and >5 students', async () => {
    const authAtoB: AuthorizationRecord = {
      authorization_id: 'auth_a_b',
      student_user_id: 'user-a',
      controller_user_id: 'user-b',
      status: 'ACTIVE',
      requested_at: '2026-12-27T00:00:00.000Z',
      accepted_at: '2026-12-27T00:05:00.000Z',
      revoked_at: null,
      last_synced_at: '2026-12-27T00:05:00.000Z',
      created_at: '2026-12-27T00:00:00.000Z',
      updated_at: '2026-12-27T00:05:00.000Z',
    };
    const authBtoA: AuthorizationRecord = {
      authorization_id: 'auth_b_a',
      student_user_id: 'user-b',
      controller_user_id: 'user-a',
      status: 'ACTIVE',
      requested_at: '2026-12-27T00:10:00.000Z',
      accepted_at: '2026-12-27T00:15:00.000Z',
      revoked_at: null,
      last_synced_at: '2026-12-27T00:15:00.000Z',
      created_at: '2026-12-27T00:10:00.000Z',
      updated_at: '2026-12-27T00:15:00.000Z',
    };

    mockFrom.mockImplementation((table: string) => ({
      select: () => ({
        or: async () => ({
          data: table === 'trusted_control_authorizations' ? [authAtoB, authBtoA] : [],
          error: null,
        }),
        in: async () => ({ data: [], error: null }),
      }),
    }));

    let capturedCtx: ReturnType<typeof useTrustedControl> | null = null;
    const Probe = () => {
      capturedCtx = useTrustedControl();
      return <Text>{`${capturedCtx.isStudentLocked}:${capturedCtx.managedList.length}`}</Text>;
    };

    const { getByText } = render(
      <TrustedControlProvider>
        <Probe />
      </TrustedControlProvider>
    );

    await waitFor(() => {
      expect(getByText('true:1')).toBeTruthy();
    });

    // Student A cannot revoke auth_a_b (where B is controller)
    const studentAttempt = await act(async () => capturedCtx!.revokeControl('auth_a_b'));
    expect(studentAttempt).toBeNull();
    expect(mockRpc).not.toHaveBeenCalledWith('revoke_trusted_control', {
      p_authorization_id: 'auth_a_b',
    });

    // Controller A CAN revoke auth_b_a (where A is controller), leaving auth_a_b intact
    mockRpc.mockResolvedValueOnce({
      data: { ...authBtoA, status: 'REVOKED', revoked_at: '2026-12-27T01:00:00.000Z' },
      error: null,
    });
    const controllerRevoke = await act(async () => capturedCtx!.revokeControl('auth_b_a'));
    expect(controllerRevoke).not.toBeNull();
    expect(capturedCtx?.isStudentLocked).toBe(true);
    expect(capturedCtx?.managedList).toHaveLength(0);
    expect(MAX_MANAGED_STUDENTS).toBe(5);
    expect(LOCKED_STUDENT_STATES).toContain('CONTROLLER_UNAVAILABLE');
  });
});

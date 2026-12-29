import fs from 'fs';
import path from 'path';
import React from 'react';
import { Keyboard, Modal, ScrollView, StyleSheet, Text } from 'react-native';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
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
import { ConfirmAuthSheetModal } from '../src/features/trustedControl/components/Modals';
import { LIGHT_THEME } from '../src/features/trustedControl/theme';
import type { AuthorizationRecord, Student } from '../src/features/trustedControl/types';

let mockCurrentUser: { id: string; name: string } | null = { id: 'user-a', name: 'Aarav Sharma' };
const mockRpc = jest.fn();
const mockFrom = jest.fn();
const mockChannel = jest.fn(() => ({
  on: jest.fn().mockReturnThis(),
  subscribe: jest.fn().mockReturnThis(),
}));
const mockRemoveChannel = jest.fn();
const mockGetInstalledApps = jest.fn();

jest.mock('../lib/focusLockNative', () => ({
  focusLockNative: {
    getInstalledApps: (...args: unknown[]) => mockGetInstalledApps(...args),
  },
}));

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

    const capturedCtx: { current: ReturnType<typeof useTrustedControl> | null } = { current: null };
    const Probe = () => {
      capturedCtx.current = useTrustedControl();
      return <Text>{capturedCtx.current.isStudentLocked ? 'locked' : 'unlocked'}</Text>;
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
    expect(capturedCtx.current?.authorizations).toEqual([]);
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

    const capturedCtx: { current: ReturnType<typeof useTrustedControl> | null } = { current: null };
    const Probe = () => {
      capturedCtx.current = useTrustedControl();
      return <Text>{`${capturedCtx.current.isStudentLocked}:${capturedCtx.current.managedList.length}`}</Text>;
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
    const studentAttempt = await act(async () => capturedCtx.current!.revokeControl('auth_a_b'));
    expect(studentAttempt).toBeNull();
    expect(mockRpc).not.toHaveBeenCalledWith('revoke_trusted_control', {
      p_authorization_id: 'auth_a_b',
    });

    // Controller A CAN revoke auth_b_a (where A is controller), leaving auth_a_b intact
    mockRpc.mockResolvedValueOnce({
      data: { ...authBtoA, status: 'REVOKED', revoked_at: '2026-12-27T01:00:00.000Z' },
      error: null,
    });
    const controllerRevoke = await act(async () => capturedCtx.current!.revokeControl('auth_b_a'));
    expect(controllerRevoke).not.toBeNull();
    expect(capturedCtx.current?.isStudentLocked).toBe(true);
    expect(capturedCtx.current?.managedList).toHaveLength(0);
    expect(MAX_MANAGED_STUDENTS).toBe(5);
    expect(LOCKED_STUDENT_STATES).toContain('CONTROLLER_UNAVAILABLE');
  });
});

describe('ConfirmAuthSheetModal — Opening, Safe Area, Scrolling, Acknowledgement & Swipe Dismissal', () => {
  const mockStudent: Student = {
    id: 'student-1',
    name: 'Aarav Sharma',
    shortName: 'Aarav',
    username: '@aarav',
    initials: 'AS',
    avatarBg: '#2563EB',
  };
  const mockCandidate: Student = {
    id: 'ctrl-1',
    name: 'Priya Verma',
    shortName: 'Priya',
    username: '@priya',
    initials: 'PV',
    avatarBg: '#7C3AED',
  };

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('opens reliably from closed state, dismisses keyboard, and renders full header and scrollable body', () => {
    const dismissSpy = jest.spyOn(Keyboard, 'dismiss').mockImplementation(jest.fn());
    const onClose = jest.fn();
    const onSubmit = jest.fn();

    const view = render(
      <SafeAreaInsetsContext.Provider value={{ top: 48, right: 0, bottom: 24, left: 0 }}>
        <ConfirmAuthSheetModal
          visible={false}
          theme={LIGHT_THEME}
          user={mockStudent}
          candidate={null}
          onClose={onClose}
          onSubmit={onSubmit}
        />
      </SafeAreaInsetsContext.Provider>
    );

    expect(view.queryByText('Confirm Authorization')).toBeNull();

    view.rerender(
      <SafeAreaInsetsContext.Provider value={{ top: 48, right: 0, bottom: 24, left: 0 }}>
        <ConfirmAuthSheetModal
          visible
          theme={LIGHT_THEME}
          user={mockStudent}
          candidate={mockCandidate}
          onClose={onClose}
          onSubmit={onSubmit}
        />
      </SafeAreaInsetsContext.Provider>
    );

    expect(dismissSpy).toHaveBeenCalled();
    expect(view.getByText('Confirm Authorization')).toBeTruthy();
    expect(view.getByLabelText('Close')).toBeTruthy();
    expect(view.getByText('Priya Verma')).toBeTruthy();
    expect(view.getByText('Send Authorization Request')).toBeTruthy();

    const modal = view.UNSAFE_getByType(Modal);
    expect(modal.props.visible).toBe(true);
    expect(modal.props.statusBarTranslucent).toBe(true);
    expect(modal.props.animationType).toBe('none');

    const scrollView = view.UNSAFE_getByType(ScrollView);
    expect(scrollView.props.keyboardShouldPersistTaps).toBe('handled');
    expect(scrollView.props.bounces).toBe(false);
  });

  it.each([
    ['small Android phone', 320, 568, { top: 24, right: 0, bottom: 16, left: 0 }],
    ['standard Android phone', 390, 844, { top: 48, right: 0, bottom: 24, left: 0 }],
    ['large Android tablet', 1024, 768, { top: 24, right: 0, bottom: 20, left: 0 }],
  ])('keeps header below status bar and sheet within viewport on %s', (_label, width, height, insets) => {
    const rn = require('react-native');
    jest.spyOn(rn, 'useWindowDimensions').mockReturnValue({
      width,
      height,
      scale: 2,
      fontScale: 1,
    });

    const view = render(
      <SafeAreaInsetsContext.Provider value={insets}>
        <ConfirmAuthSheetModal
          visible
          theme={LIGHT_THEME}
          user={mockStudent}
          candidate={mockCandidate}
          onClose={jest.fn()}
          onSubmit={jest.fn()}
        />
      </SafeAreaInsetsContext.Provider>
    );

    const animatedViews = view.UNSAFE_getAllByType(rn.Animated.View);
    const sheetContainer = animatedViews.find((node: { props: { style?: unknown } }) => {
      const flat = StyleSheet.flatten(node.props.style) as { maxHeight?: number } | undefined;
      return flat && typeof flat.maxHeight === 'number';
    });
    expect(sheetContainer).toBeTruthy();

    const flatSheet = StyleSheet.flatten(sheetContainer!.props.style) as {
      marginTop?: number;
      maxHeight?: number;
      maxWidth?: number;
    };
    const expectedTopSafe = Math.max(insets.top + 12, 24);
    expect(flatSheet.marginTop).toBeUndefined();
    expect(flatSheet.maxHeight).toBeLessThanOrEqual(height - expectedTopSafe);
    if (width >= 768) {
      expect(flatSheet.maxWidth).toBe(560);
    }

    const backdropRoot = view.UNSAFE_getAllByType(rn.View).find((node: { props: { style?: unknown } }) => {
      const flat = StyleSheet.flatten(node.props.style) as { paddingTop?: number } | undefined;
      return flat && flat.paddingTop === expectedTopSafe;
    });
    expect(backdropRoot).toBeTruthy();
  });

  it('enforces mandatory acknowledgement before enabling Send Authorization Request and supports close button', () => {
    const onClose = jest.fn();
    const onSubmit = jest.fn();

    const view = render(
      <SafeAreaInsetsContext.Provider value={{ top: 48, right: 0, bottom: 24, left: 0 }}>
        <ConfirmAuthSheetModal
          visible
          theme={LIGHT_THEME}
          user={mockStudent}
          candidate={mockCandidate}
          onClose={onClose}
          onSubmit={onSubmit}
        />
      </SafeAreaInsetsContext.Provider>
    );

    const submitBtn = view.getByText('Send Authorization Request');
    fireEvent.press(submitBtn);
    expect(onSubmit).not.toHaveBeenCalled();

    const checkbox = view.getByRole('checkbox');
    fireEvent.press(checkbox);
    fireEvent.press(submitBtn);
    expect(onSubmit).toHaveBeenCalledWith(mockCandidate);

    fireEvent.press(view.getByLabelText('Close'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('supports swipe-down-to-dismiss via PanResponder release', () => {
    const onClose = jest.fn();
    const rn = require('react-native');
    const capturedConfigs: Array<Record<string, (...args: unknown[]) => unknown>> = [];
    const origCreate = rn.PanResponder.create.bind(rn.PanResponder);
    jest.spyOn(rn.PanResponder, 'create').mockImplementation((config: unknown) => {
      capturedConfigs.push(config as Record<string, (...args: unknown[]) => unknown>);
      return origCreate(config);
    });
    const timingSpy = jest.spyOn(rn.Animated, 'timing').mockImplementation(() => ({
      start: (cb?: (result: { finished: boolean }) => void) => cb?.({ finished: true }),
      stop: jest.fn(),
      reset: jest.fn(),
    }));

    render(
      <SafeAreaInsetsContext.Provider value={{ top: 48, right: 0, bottom: 24, left: 0 }}>
        <ConfirmAuthSheetModal
          visible
          theme={LIGHT_THEME}
          user={mockStudent}
          candidate={mockCandidate}
          onClose={onClose}
          onSubmit={jest.fn()}
        />
      </SafeAreaInsetsContext.Provider>
    );

    const headerPan = capturedConfigs[0];
    expect(headerPan).toBeTruthy();
    // Tapping close button should not be hijacked on touch start
    expect(headerPan.onStartShouldSetPanResponder({}, { dy: 0, dx: 0 })).toBe(false);
    // Dragging down should activate the pan responder
    expect(headerPan.onMoveShouldSetPanResponder({}, { dy: 12, dx: 0 })).toBe(true);

    act(() => {
      headerPan.onPanResponderRelease({}, { dy: 140, vy: 1.1 });
    });

    expect(timingSpy).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('Trusted Control — Header SafeArea Positioning & Complete Student App Catalog', () => {
  it('uses TrustedControlScreenRoot + TrustedControlHeader (no react-native SafeAreaView) across all 4 screens', () => {
    const screenFiles = [
      '../src/features/trustedControl/screens/TrustedControlHubScreen.tsx',
      '../src/features/trustedControl/screens/IncomingRequestDetailScreen.tsx',
      '../src/features/trustedControl/screens/ManageStudentDashboardScreen.tsx',
      '../src/features/trustedControl/screens/RevokedSuccessScreen.tsx',
    ];

    for (const rel of screenFiles) {
      const src = fs.readFileSync(path.resolve(__dirname, rel), 'utf8');
      expect(src).toContain('TrustedControlScreenRoot');
      expect(src).toContain('TrustedControlHeader');
      expect(src).toContain('useSmartAndroidBack');
      const rnImport = src.match(/import\s*\{[\s\S]*?\}\s*from\s*'react-native';/);
      expect(rnImport?.[0] || '').not.toContain('SafeAreaView');
    }

    const primitivesSrc = fs.readFileSync(
      path.resolve(__dirname, '../src/features/trustedControl/components/Primitives.tsx'),
      'utf8'
    );
    expect(primitivesSrc).toContain("from 'react-native-safe-area-context'");
    expect(primitivesSrc).toContain('paddingTop: insets.top');
  });

  it('positions TrustedControlHeader below Android status bar insets on phones and tablets', () => {
    const { TrustedControlHeader } = require('../src/features/trustedControl/components/Primitives');
    const onBack = jest.fn();

    const phoneView = render(
      <SafeAreaInsetsContext.Provider value={{ top: 36, right: 0, bottom: 20, left: 0 }}>
        <TrustedControlHeader
          theme={LIGHT_THEME}
          title="Trusted Control"
          subtitle="@aarav"
          onBack={onBack}
        />
      </SafeAreaInsetsContext.Provider>
    );

    const header = phoneView.getByTestId('trusted-control-header');
    const flatStyle = StyleSheet.flatten(header.props.style);
    expect(flatStyle.paddingTop).toBe(36);
    expect(phoneView.getByText('Trusted Control')).toBeTruthy();
    expect(phoneView.getByText('@aarav')).toBeTruthy();
    fireEvent.press(phoneView.getByLabelText('Back'));
    expect(onBack).toHaveBeenCalledTimes(1);

    const tabletView = render(
      <SafeAreaInsetsContext.Provider value={{ top: 28, right: 16, bottom: 16, left: 16 }}>
        <TrustedControlHeader
          theme={LIGHT_THEME}
          title="Managing Diya's Focus Lock"
          onBack={jest.fn()}
        />
      </SafeAreaInsetsContext.Provider>
    );
    const tabletHeaderStyle = StyleSheet.flatten(
      tabletView.getByTestId('trusted-control-header').props.style
    );
    expect(tabletHeaderStyle.paddingTop).toBe(28);
    expect(tabletHeaderStyle.paddingLeft).toBe(16);
    expect(tabletHeaderStyle.paddingRight).toBe(16);
  });

  it('enforces sync_student_installed_apps RPC security and preserves Controller blocking flags', () => {
    const migration = fs.readFileSync(
      path.resolve(__dirname, '../supabase/migrations/202612280001_trusted_control_app_catalog.sql'),
      'utf8'
    );
    expect(migration).toContain('create or replace function public.sync_student_installed_apps');
    expect(migration).toContain('security definer');
    expect(migration).toContain('set search_path = pg_catalog, public');
    expect(migration).toContain("coalesce((existing_item->>'blocked')::boolean, false)");
    expect(migration).toContain("coalesce((existing_item->>'permanentlyProtected')::boolean, false)");
    expect(migration).toContain('revoke all on function public.sync_student_installed_apps');
    expect(migration).toContain('grant execute on function public.sync_student_installed_apps');

    const moduleKt = fs.readFileSync(
      path.resolve(
        __dirname,
        '../native/focus-lock/android/java/com/anonymous/agonpreview/FocusLockModule.kt'
      ),
      'utf8'
    );
    expect(moduleKt).toContain('putBoolean("isSystemApp"');
  });

  it('discovers >10 student device apps on Android and does not fall back to DEFAULT_APPS_CATALOG', async () => {
    const { Platform } = require('react-native');
    const origOs = Platform.OS;
    Platform.OS = 'android';

    const mockApps = Array.from({ length: 18 }, (_, i) => ({
      packageId: `com.example.app${i + 1}`,
      name: `Student App ${i + 1}`,
      category: i % 2 === 0 ? 'Productivity' : 'Social',
      isSystemApp: i >= 14,
      iconBase64: 'iVBORw0KGgo=',
    }));

    mockGetInstalledApps.mockResolvedValue(mockApps);

    const rpcCalls: Array<{ fn: string; args: Record<string, unknown> }> = [];
    mockRpc.mockImplementation(async (fn: string, args: Record<string, unknown>) => {
      rpcCalls.push({ fn, args });
      if (fn === 'sync_student_installed_apps') {
        return { data: '2026-12-28T07:50:00.000Z', error: null };
      }
      return { data: [], error: null };
    });

    try {
      let capturedCtx: ReturnType<typeof useTrustedControl> | null = null;
      const Probe = () => {
        capturedCtx = useTrustedControl();
        return (
          <Text testID="app-count">
            {`${capturedCtx.currentUserConfig.apps.length}:${capturedCtx.currentUserConfig.catalogStatus}`}
          </Text>
        );
      };

      const view = render(
        <TrustedControlProvider>
          <Probe />
        </TrustedControlProvider>
      );

      await waitFor(() => {
        expect(view.getByTestId('app-count').props.children).toBe('18:synchronized');
      });

      expect(mockGetInstalledApps).toHaveBeenCalled();
      const syncCall = rpcCalls.find((c) => c.fn === 'sync_student_installed_apps');
      expect(syncCall).toBeTruthy();
      expect(Array.isArray(syncCall?.args.p_apps)).toBe(true);
      expect((syncCall?.args.p_apps as unknown[]).length).toBe(18);
    } finally {
      Platform.OS = origOs;
    }
  });
});

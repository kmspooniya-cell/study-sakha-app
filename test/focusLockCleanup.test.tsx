import React from 'react';
import { fireEvent, waitFor } from '@testing-library/react-native';
import { renderWithSSDS } from './ssdsTestUtils';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

let mockScheme: 'light' | 'dark' = 'light';
let mockRouteParams: Record<string, unknown> = {};
const mockDispatch = jest.fn();
const mockNavigate = jest.fn();
const mockSetParams = jest.fn();

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));

jest.mock('@react-navigation/native', () => {
  const React = require('react');
  const navigation = {
    setParams: (...args: unknown[]) => mockSetParams(...args),
    navigate: (...args: unknown[]) => mockNavigate(...args),
  };
  return {
    useFocusEffect: (callback: () => void | (() => void)) => React.useEffect(callback, [callback]),
    useNavigation: () => navigation,
    useRoute: () => ({ params: mockRouteParams }),
  };
});

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(() => Promise.resolve(null)),
  setItem: jest.fn(() => Promise.resolve()),
}));

jest.mock('../components/Shell', () => ({
  Shell: ({ children }: { children: React.ReactNode }) => {
    const { View } = require('react-native');
    return <View testID="mock-shell">{children}</View>;
  },
}));

jest.mock('../lib/store', () => ({
  useStore: () => ({
    state: {
      user: { id: 'u1', name: 'Asha' },
      settings: { themeMode: mockScheme },
    },
    dispatch: mockDispatch,
  }),
  dayKey: () => '2026-11-27',
  getUserScopedStorageKey: (base: string, userId?: string | null) => (userId ? `${base}:user:${userId}` : base),
}));

jest.mock('../lib/theme', () => ({
  useTheme: () => ({
    scheme: mockScheme,
    reduceMotion: true,
    colors:
      mockScheme === 'dark'
        ? {
            bg: '#090D16',
            card: '#111827',
            surface: '#1F2937',
            border: '#1F2937',
            text: '#F8FAFC',
            sub: '#94A3B8',
            muted: '#64748B',
            accent: '#6366F1',
            success: '#10B981',
            warning: '#F59E0B',
            danger: '#F43F5E',
          }
        : {
            bg: '#F8FAFC',
            card: '#FFFFFF',
            surface: '#F1F5F9',
            border: '#E2E8F0',
            text: '#0F172A',
            sub: '#475569',
            muted: '#64748B',
            accent: '#4F46E5',
            success: '#059669',
            warning: '#D97706',
            danger: '#E11D48',
          },
  }),
}));

jest.mock('../lib/focusLockNative', () => ({
  focusLockNative: null,
  subscribeFocusLockEvent: () => () => undefined,
}));

const mockSyncInternetBlockedPackages = jest.fn<(...args: unknown[]) => Promise<unknown>>();
const mockGetVpnStatus = jest.fn<(...args: unknown[]) => Promise<unknown>>();
jest.mock('../services/internetProtectionBridge', () => ({
  getVpnStatus: (...args: unknown[]) => mockGetVpnStatus(...args),
  requestAndroidVpnPermission: jest.fn(() => Promise.resolve(true)),
  subscribeVpnStateChanges: () => () => undefined,
  syncInternetBlockedPackages: (...args: unknown[]) => mockSyncInternetBlockedPackages(...args),
}));

jest.mock('../lib/focusHistory', () => ({
  appendFocusHistory: jest.fn(() => Promise.resolve([])),
}));

import FocusLockScreen from '../screens/FocusLockScreen';

describe('FocusLockScreen UI cleanup & feature removal', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockScheme = 'light';
    mockRouteParams = {};
    mockSetParams.mockClear();
    mockGetVpnStatus.mockResolvedValue({
      vpnPermissionGranted: true,
      vpnRunning: true,
      vpnDisconnected: false,
      activeBlockedCount: 2,
    });
    mockSyncInternetBlockedPackages.mockResolvedValue({
      vpnPermissionGranted: true,
      vpnRunning: true,
      vpnDisconnected: false,
      activeBlockedCount: 2,
    });
  });

  it('does not synchronize or stop VPN on mount and repeated remount', async () => {
    const first = renderWithSSDS(<FocusLockScreen />);
    await waitFor(() => {
      expect(first.getByText('DISCIPLINE CONTROLS')).toBeTruthy();
    });
    first.unmount();

    const second = renderWithSSDS(<FocusLockScreen />);
    await waitFor(() => {
      expect(second.getByText('DISCIPLINE CONTROLS')).toBeTruthy();
    });

    expect(mockSyncInternetBlockedPackages).not.toHaveBeenCalled();
  });

  it('renders the redesigned four-card Focus Lock dashboard and Android readiness', async () => {
    const view = renderWithSSDS(<FocusLockScreen />);

    await waitFor(() => {
      expect(view.getByText('DISCIPLINE CONTROLS')).toBeTruthy();
    });

    expect(view.getByText('Lock Mode & Strictness')).toBeTruthy();
    expect(view.getByText('App Selection')).toBeTruthy();
    expect(view.getByText('Usage Analytics')).toBeTruthy();
    expect(view.getByText('Web & Shorts')).toBeTruthy();
    expect(view.getByText('Android Protection Readiness')).toBeTruthy();
    expect(view.queryByText('Focus Timer Lock')).toBeNull();
    expect(view.queryByLabelText('Open Focus Centre timer')).toBeNull();
    expect(view.queryByText('BLOCKING PROFILES')).toBeNull();
    expect(view.queryByText('Blocking Modes')).toBeNull();
    expect(view.queryByText('Strict Mode')).toBeNull();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('opens each Discipline Controls screen correctly', async () => {
    const view = renderWithSSDS(<FocusLockScreen />);

    await waitFor(() => {
      expect(view.getByText('Lock Mode & Strictness')).toBeTruthy();
    });

    fireEvent.press(view.getByText('Lock Mode & Strictness'));
    expect(view.getByText('Choose discipline level and safety friction')).toBeTruthy();
    fireEvent.press(view.getByLabelText('Go back'));

    fireEvent.press(view.getByText('App Selection'));
    expect(view.getByText('App Management')).toBeTruthy();
    fireEvent.press(view.getByLabelText('Go back'));

    fireEvent.press(view.getByText('Usage Analytics'));
    expect(mockNavigate).toHaveBeenCalledWith('DeviceUsageAnalytics');

    fireEvent.press(view.getByText('Web & Shorts'));
    await waitFor(() => {
      expect(view.getByText('Content & Web Filtering')).toBeTruthy();
      expect(view.getByText('Browser & Short-Form Controls')).toBeTruthy();
      expect(view.getByText('Browser App Blocking')).toBeTruthy();
      expect(view.getByText('Custom Blocked URLs')).toBeTruthy();
      expect(view.getByText('Keyword Website Filters')).toBeTruthy();
      expect(view.queryByText('App-Level Browser Shielding Only')).toBeNull();
      expect(view.queryByText(/Unsupported/)).toBeNull();
      expect(view.queryByText('Adult & Explicit Filter')).toBeNull();
    });

    fireEvent.press(view.getByLabelText('Browser App Blocking'));
    fireEvent.changeText(view.getByPlaceholderText('e.g., twitter.com'), 'example.com');
    fireEvent.press(view.getAllByText('Add')[0]);
    expect(view.getByText('example.com')).toBeTruthy();
    fireEvent.changeText(view.getByPlaceholderText('Add distracting keyword...'), 'exam');
    fireEvent.press(view.getAllByText('Add')[1]);
    expect(view.getByText('#exam')).toBeTruthy();
    await waitFor(() => {
      const setItem = require('@react-native-async-storage/async-storage').setItem as jest.Mock;
      expect((setItem.mock.calls as [string, string][]).some(([, raw]) => {
        const parsed = JSON.parse(raw);
        return parsed.contentRules?.websiteBlocking === true
          && parsed.contentRules.customUrls.includes('example.com')
          && parsed.contentRules.keywords.includes('exam');
      })).toBe(true);
    });

    mockScheme = 'dark';
    const darkView = renderWithSSDS(<FocusLockScreen />);
    expect(darkView.getByText('Lock Mode & Strictness')).toBeTruthy();
  });

  it('sizes the four Discipline Controls cards evenly at narrow, medium, and wide widths', async () => {
    const view = renderWithSSDS(<FocusLockScreen />);
    const cardIds = ['strict', 'apps', 'analytics', 'content'];

    await waitFor(() => {
      expect(view.getByTestId('focus-lock-discipline-grid')).toBeTruthy();
    });

    for (const [gridWidth, expectedCardWidth] of [[240, 240], [320, 155], [630, 310], [640, 315], [800, 395]]) {
      fireEvent(view.getByTestId('focus-lock-discipline-grid'), 'layout', {
        nativeEvent: { layout: { x: 0, y: 0, width: gridWidth } },
      });

      await waitFor(() => {
        expect(cardIds.map((id) => view.getByTestId(`focus-lock-discipline-card-${id}`).props.style[1].width))
          .toEqual(Array(4).fill(expectedCardWidth));
      });
    }
  });

  it('shows the restriction empty state and opens Allowed Apps directly', async () => {
    mockRouteParams = { showRestriction: true, blockedAppName: 'Video App' };
    const view = renderWithSSDS(<FocusLockScreen />);

    await waitFor(() => {
      expect(view.getByText('No Allowed Apps')).toBeTruthy();
    });
    expect(view.getByText(/Video App is not allowed during Focus Timer/)).toBeTruthy();
    expect(mockSetParams).toHaveBeenCalledTimes(1);
    expect(mockSetParams).toHaveBeenCalledWith({
      showRestriction: undefined,
      attemptId: undefined,
      blockedPackageId: undefined,
      blockedAppName: undefined,
    });

    fireEvent.press(view.getByText('Select Allowed Apps'));
    expect(view.getByText('App Management')).toBeTruthy();
    expect(view.getByRole('tab', { name: 'Normal Mode' })).toBeTruthy();
    expect(view.getByRole('tab', { name: 'Focus Mode' }).props.accessibilityState).toEqual({ selected: true });
    expect(view.getAllByRole('tab')).toHaveLength(2);
    expect(view.queryByRole('tab', { name: 'All' })).toBeNull();
    expect(view.queryByRole('tab', { name: 'Blocked / Not Allowed' })).toBeNull();
    expect(view.queryByRole('tab', { name: 'Allowed' })).toBeNull();
    expect(view.queryByText(/^Blocklist \(/)).toBeNull();
    expect(view.queryByText('Select All')).toBeNull();
    expect(view.queryByText('Clear')).toBeNull();
  });
});

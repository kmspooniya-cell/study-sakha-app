import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { FOCUS_LOCK_STORAGE_KEY, readFocusLockSnapshot } from '../lib/focusLockSnapshot';

const mockGetItem = jest.fn<(key: string) => Promise<string | null>>();

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: (key: string) => mockGetItem(key) },
}));

jest.mock('../lib/store', () => ({
  getUserScopedStorageKey: (key: string, userId?: string | null) => `${key}:${userId ?? 'anonymous'}`,
}));

describe('Focus Lock snapshot', () => {
  beforeEach(() => {
    mockGetItem.mockReset();
  });

  it('restores the active profile separately from its blocking mode', async () => {
    mockGetItem.mockResolvedValue(JSON.stringify({
      activeProfileId: 'custom-study-profile',
      selectedModeId: 'strict',
      strictLevel: 2,
    }));

    await expect(readFocusLockSnapshot('user-1')).resolves.toMatchObject({
      activeProfileId: 'custom-study-profile',
      selectedModeId: 'strict',
      strictLevel: 2,
    });
    expect(mockGetItem).toHaveBeenCalledWith(`${FOCUS_LOCK_STORAGE_KEY}:user-1`);
  });
});

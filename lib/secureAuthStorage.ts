import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import type { ExamId } from './types';

export type PersistedAuthUser = {
  id: string;
  name: string;
  email: string;
  role: 'learner' | 'admin';
  exam: ExamId;
  joined: string;
  photoUri?: string;
  birthday?: string;
  phoneNumber?: string;
  currentCity?: string;
  examFocus?: string;
};

const CHUNK_SIZE = 1800;
const CHUNK_MARKER = '__chunked__:';
const AUTH_USER_SNAPSHOT_KEY = 'study_sakha_auth_user_v1';

const SECURE_STORE_OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

function canUseSecureStore(): boolean {
  return (
    Platform.OS !== 'web' &&
    typeof SecureStore.getItemAsync === 'function' &&
    typeof SecureStore.setItemAsync === 'function' &&
    typeof SecureStore.deleteItemAsync === 'function'
  );
}

function safeSecureKey(key: string): string {
  // SecureStore keys only allow alphanumeric, ".", "-", and "_".
  return key.replace(/[^a-zA-Z0-9._-]/g, '_');
}

async function readChunkedSecureStore(key: string): Promise<string | null> {
  const safeKey = safeSecureKey(key);
  const raw = await SecureStore.getItemAsync(safeKey, SECURE_STORE_OPTIONS);
  if (raw === null) return null;
  if (!raw.startsWith(CHUNK_MARKER)) return raw;

  const count = Number(raw.slice(CHUNK_MARKER.length));
  if (!Number.isInteger(count) || count <= 0) return null;
  const parts: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const part = await SecureStore.getItemAsync(`${safeKey}.c${i}`, SECURE_STORE_OPTIONS);
    if (part === null) return null;
    parts.push(part);
  }
  return parts.join('');
}

async function writeChunkedSecureStore(key: string, value: string): Promise<void> {
  const safeKey = safeSecureKey(key);
  await removeChunkedSecureStore(key);
  if (value.length <= CHUNK_SIZE) {
    await SecureStore.setItemAsync(safeKey, value, SECURE_STORE_OPTIONS);
    return;
  }
  const chunks: string[] = [];
  for (let offset = 0; offset < value.length; offset += CHUNK_SIZE) {
    chunks.push(value.slice(offset, offset + CHUNK_SIZE));
  }
  for (let i = 0; i < chunks.length; i += 1) {
    await SecureStore.setItemAsync(`${safeKey}.c${i}`, chunks[i], SECURE_STORE_OPTIONS);
  }
  await SecureStore.setItemAsync(safeKey, `${CHUNK_MARKER}${chunks.length}`, SECURE_STORE_OPTIONS);
}

async function removeChunkedSecureStore(key: string): Promise<void> {
  const safeKey = safeSecureKey(key);
  const existing = await SecureStore.getItemAsync(safeKey, SECURE_STORE_OPTIONS).catch(() => null);
  if (existing && existing.startsWith(CHUNK_MARKER)) {
    const count = Number(existing.slice(CHUNK_MARKER.length));
    if (Number.isInteger(count) && count > 0) {
      for (let i = 0; i < count; i += 1) {
        await SecureStore.deleteItemAsync(`${safeKey}.c${i}`, SECURE_STORE_OPTIONS).catch(() => undefined);
      }
    }
  }
  await SecureStore.deleteItemAsync(safeKey, SECURE_STORE_OPTIONS).catch(() => undefined);
}

/**
 * Secure storage adapter for Supabase Auth sessions.
 * Uses Expo SecureStore (with automatic chunking) on iOS/Android and
 * transparently migrates any legacy AsyncStorage auth keys into SecureStore.
 */
export const secureAuthStorage = {
  async getItem(key: string): Promise<string | null> {
    if (!canUseSecureStore()) {
      return AsyncStorage.getItem(key);
    }
    try {
      const secureValue = await readChunkedSecureStore(key);
      if (secureValue !== null) return secureValue;
    } catch {
      // Fall through to legacy migration check if SecureStore read fails.
    }

    // Migrate any pre-existing plain AsyncStorage session into SecureStore.
    try {
      const legacyValue = await AsyncStorage.getItem(key);
      if (legacyValue !== null) {
        await writeChunkedSecureStore(key, legacyValue).catch(() => undefined);
        await AsyncStorage.removeItem(key).catch(() => undefined);
        return legacyValue;
      }
    } catch {
      // Ignore AsyncStorage read errors.
    }
    return null;
  },

  async setItem(key: string, value: string): Promise<void> {
    if (!canUseSecureStore()) {
      await AsyncStorage.setItem(key, value);
      return;
    }
    await writeChunkedSecureStore(key, value);
    await AsyncStorage.removeItem(key).catch(() => undefined);
  },

  async removeItem(key: string): Promise<void> {
    if (!canUseSecureStore()) {
      await AsyncStorage.removeItem(key);
      return;
    }
    await removeChunkedSecureStore(key);
    await AsyncStorage.removeItem(key).catch(() => undefined);
  },
};

export async function savePersistedUserSnapshot(user: PersistedAuthUser): Promise<void> {
  try {
    await secureAuthStorage.setItem(AUTH_USER_SNAPSHOT_KEY, JSON.stringify(user));
  } catch (error) {
    console.warn('Unable to persist local user snapshot:', error);
  }
}

export async function readPersistedUserSnapshot(): Promise<PersistedAuthUser | null> {
  try {
    const raw = await secureAuthStorage.getItem(AUTH_USER_SNAPSHOT_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      typeof (parsed as PersistedAuthUser).id !== 'string' ||
      typeof (parsed as PersistedAuthUser).name !== 'string' ||
      typeof (parsed as PersistedAuthUser).exam !== 'string'
    ) {
      return null;
    }
    return parsed as PersistedAuthUser;
  } catch {
    return null;
  }
}

export async function clearPersistedUserSnapshot(): Promise<void> {
  try {
    await secureAuthStorage.removeItem(AUTH_USER_SNAPSHOT_KEY);
  } catch (error) {
    console.warn('Unable to clear local user snapshot:', error);
  }
}

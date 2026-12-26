import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';

export type ConnectivityState = {
  isOnline: boolean;
  isReachable: boolean;
  isChecking: boolean;
  lastCheckedAt: number | null;
  lastOnlineAt: number | null;
};

type ConnectivityListener = (state: ConnectivityState) => void;

const INITIAL_ONLINE =
  typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean'
    ? navigator.onLine
    : true;

let currentState: ConnectivityState = {
  isOnline: INITIAL_ONLINE,
  isReachable: INITIAL_ONLINE,
  isChecking: false,
  lastCheckedAt: null,
  lastOnlineAt: INITIAL_ONLINE ? Date.now() : null,
};

const listeners = new Set<ConnectivityListener>();
let inFlightCheck: Promise<boolean> | null = null;
let initialized = false;

function emit() {
  for (const listener of listeners) {
    try {
      listener(currentState);
    } catch {
      // Ignore subscriber errors.
    }
  }
}

function updateState(patch: Partial<ConnectivityState>) {
  const next: ConnectivityState = { ...currentState, ...patch };
  if (
    next.isOnline === currentState.isOnline &&
    next.isReachable === currentState.isReachable &&
    next.isChecking === currentState.isChecking &&
    next.lastCheckedAt === currentState.lastCheckedAt &&
    next.lastOnlineAt === currentState.lastOnlineAt
  ) {
    return;
  }
  currentState = next;
  emit();
}

function resolveProbeUrl(): string | null {
  const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
  if (supabaseUrl) {
    return `${supabaseUrl.replace(/\/+$/, '')}/auth/v1/health`;
  }
  const apiBase = process.env.EXPO_PUBLIC_API_BASE_URL?.trim();
  if (apiBase) {
    return `${apiBase.replace(/\/+$/, '')}/api/health`;
  }
  return null;
}

export function getConnectivitySnapshot(): ConnectivityState {
  return currentState;
}

export function reportNetworkSuccess(): void {
  const now = Date.now();
  updateState({
    isOnline: true,
    isReachable: true,
    isChecking: false,
    lastCheckedAt: now,
    lastOnlineAt: now,
  });
}

export function reportNetworkFailure(): void {
  updateState({
    isOnline: false,
    isReachable: false,
    isChecking: false,
    lastCheckedAt: Date.now(),
  });
}

/**
 * Probes whether the backend / internet is actually reachable.
 * Never throws; returns true if reachable, false if offline/unreachable.
 */
export async function checkConnectivity(force = false): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    reportNetworkFailure();
    return false;
  }

  const now = Date.now();
  if (!force && currentState.lastCheckedAt && now - currentState.lastCheckedAt < 5000) {
    return currentState.isOnline;
  }

  if (inFlightCheck) return inFlightCheck;

  const probeUrl = resolveProbeUrl();
  if (!probeUrl || typeof fetch !== 'function') {
    const online =
      typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean'
        ? navigator.onLine
        : currentState.isOnline;
    if (online) reportNetworkSuccess();
    else reportNetworkFailure();
    return online;
  }

  updateState({ isChecking: true });
  inFlightCheck = (async () => {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeout = controller ? setTimeout(() => controller.abort(), 4000) : null;
    try {
      const headers: Record<string, string> = {};
      const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
      if (key && probeUrl.includes('/auth/v1/health')) {
        headers.apikey = key;
      }
      await fetch(probeUrl, {
        method: 'GET',
        headers,
        signal: controller?.signal,
      });
      // Any HTTP response means network & server are reachable.
      reportNetworkSuccess();
      return true;
    } catch {
      reportNetworkFailure();
      return false;
    } finally {
      if (timeout) clearTimeout(timeout);
      inFlightCheck = null;
    }
  })();

  return inFlightCheck;
}

function ensureGlobalListeners() {
  if (initialized) return;
  initialized = true;

  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    window.addEventListener('online', () => {
      void checkConnectivity(true);
    });
    window.addEventListener('offline', () => {
      reportNetworkFailure();
    });
  }

  if (typeof AppState?.addEventListener === 'function') {
    AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void checkConnectivity(true);
      }
    });
  }
}

export function subscribeConnectivity(listener: ConnectivityListener): () => void {
  ensureGlobalListeners();
  listeners.add(listener);
  listener(currentState);
  return () => {
    listeners.delete(listener);
  };
}

export function useConnectivity(): ConnectivityState {
  const [state, setState] = useState<ConnectivityState>(() => getConnectivitySnapshot());
  useEffect(() => subscribeConnectivity(setState), []);
  return state;
}

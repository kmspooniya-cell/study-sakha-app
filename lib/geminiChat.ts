import { Platform } from 'react-native';
import type { AppNavigationTarget } from './navigation';
import { ChatMsg, ExamId, SourceRef } from './types';
import GEMINI_MODELS from './geminiModels.json';
import { supabase, supabaseConfigured } from './supabase';
import { validateApiBaseUrl } from './apiConfig';
import type { SakhaActionCall, SakhaActionResult } from './ai/actionRegistry';
export { validateApiBaseUrl } from './apiConfig';

export const GEMINI_MODEL_OPTIONS = GEMINI_MODELS;
export type GeminiModelId = (typeof GEMINI_MODEL_OPTIONS)[number]['id'];

export type ExamContext = {
  name?: string | null;
  exam?: ExamId | string | null;
  streak?: number;
  todayMinutes?: number;
  goalMinutes?: number;
  notesCount?: number;
  starredCount?: number;
  testsAttempted?: number;
  recentResult?: {
    title: string;
    accuracy: number;
    score: number;
    maxScore: number;
    percentile?: number;
    comparisonStatus?: 'unavailable' | 'estimated' | 'measured';
    weakestSubject?: string;
  } | null;
  activeReading?: {
    resourceId: string;
    title: string;
    percent: number;
  }[];
  todayTasks?: {
    label: string;
    category: string;
    taskType: string;
    completed: boolean;
  }[];
  aiPreferences?: {
    responseLanguage: string;
    responseLength: 'Concise' | 'Balanced' | 'Detailed';
    detailLevel: string;
    learningMode: string;
  };
};

export type GeminiChatResponse = {
  text: string;
  action?: ({ label: string } & AppNavigationTarget) | null;
  actions?: ({ label: string } & AppNavigationTarget)[];
  sources?: SourceRef[];
  chips?: string[];
  modelUsed?: string;
  provider?: string;
  fallbackUsed?: boolean;
  timestamp?: number;
  toolCall?: SakhaActionCall;
};

export type GeminiAttachment = { mimeType: string; data: string; name?: string };

const DEFAULT_CODESPACES_API_PORT = '3000';

function getCodespacesApiBaseUrl(): string | null {
  if (typeof window === 'undefined' || !window.location) return null;
  const hostname = window.location.hostname;
  const forwardedHost = hostname.match(/^(.*)-(\d+)(\.[^.]+\.github\.dev)$/i);
  if (!forwardedHost) return null;
  const apiPort = process.env.EXPO_PUBLIC_CODESPACES_API_PORT?.trim() || DEFAULT_CODESPACES_API_PORT;
  if (!/^\d{2,5}$/.test(apiPort)) return null;
  return `https://${forwardedHost[1]}-${apiPort}${forwardedHost[3]}`;
}

function isSuccessfulGeminiPayload(value: unknown): value is {
  text?: unknown;
  toolCall?: SakhaActionCall;
  action?: unknown;
  actions?: unknown;
  sources?: unknown;
  chips?: unknown;
  modelUsed?: unknown;
  provider?: unknown;
  fallbackUsed?: unknown;
  timestamp?: unknown;
} {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const payload = value as Record<string, unknown>;
  if (typeof payload.error === 'string') return false;
  return typeof payload.text === 'string' || (
    payload.toolCall !== undefined &&
    typeof payload.toolCall === 'object' &&
    payload.toolCall !== null &&
    typeof (payload.toolCall as Record<string, unknown>).name === 'string'
  );
}

export type ApiHealthStatus = {
  status: string;
  service?: string;
  hasGeminiKey: boolean;
  timestamp: number;
};

export type GeminiErrorCategory = 'network' | 'authentication' | 'rate-limit' | 'server' | 'model' | 'request';

export function classifyGeminiError(error: unknown): GeminiErrorCategory {
  const value = error as { status?: number; message?: string } | null;
  const status = value?.status;
  const message = (value?.message ?? '').toLowerCase();
  if (status === 401 || status === 403 || message.includes('session expired') || message.includes('sign in is required')) return 'authentication';
  if (status === 429 || message.includes('quota exceeded') || message.includes('rate limit')) return 'rate-limit';
  if (status === 504 || message.includes('gemini') || message.includes('model') || message.includes('took too long')) return 'model';
  if (typeof status === 'number' && status >= 500) return 'server';
  if (message.includes('could not be reached') || message.includes('timed out') || error instanceof TypeError) return 'network';
  return 'request';
}

const API_REQUEST_TIMEOUT_MS = 15_000;
const CHAT_REQUEST_TIMEOUT_MS = 55_000;
const SESSION_LOOKUP_TIMEOUT_MS = 10_000;

/**
 * Resolves the backend base URL for API requests.
 * Uses EXPO_PUBLIC_API_BASE_URL in mobile and production builds.
 * On web in Codespaces, derives the API forwarded hostname from the current
 * forwarded frontend hostname. Deployed web falls back to same-origin /api.
 * On native platforms (Android / iOS), throws a clear configuration error if missing.
 */
export function getApiBaseUrl(): string {
  const configuredUrl = process.env.EXPO_PUBLIC_API_BASE_URL?.trim();

  if (configuredUrl) {
    return validateApiBaseUrl(configuredUrl);
  }

  // Codespaces exposes each forwarded port as the same hostname with a port
  // segment, e.g. <codespace>-8081.app.github.dev. Browser localhost points
  // to the user's machine, so derive the Express forwarded origin instead.
  if (Platform.OS === 'web' || typeof window !== 'undefined') {
    const codespacesUrl = getCodespacesApiBaseUrl();
    if (codespacesUrl) return codespacesUrl;
    return '';
  }

  // On native mobile platforms (Android, iOS), a relative URL cannot resolve to a host
  throw new Error(
    'Backend API URL is not configured. Please set the EXPO_PUBLIC_API_BASE_URL environment variable to your deployed Study Sakha server URL (e.g., https://your-backend.example.com).'
  );
}

async function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit,
  timeoutMs = API_REQUEST_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  const onAbort = () => controller.abort();
  init.signal?.addEventListener('abort', onAbort, { once: true });
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } catch (error) {
    if (controller.signal.aborted && !init.signal?.aborted) {
      throw new Error('The Study Sakha API request timed out. Check your connection and try again.');
    }
    if (error instanceof TypeError) {
      throw new Error('The Study Sakha API could not be reached. Check your connection and try again.');
    }
    throw error;
  } finally {
    clearTimeout(timeout);
    init.signal?.removeEventListener('abort', onAbort);
  }
}

/**
 * Checks server health and verifies that the backend is reachable and configured.
 * Does not expose any secrets.
 */
export async function checkApiHealth(): Promise<ApiHealthStatus> {
  const baseUrl = getApiBaseUrl();
  const endpoint = `${baseUrl}/api/health`;

  const res = await fetchWithTimeout(endpoint, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
    },
  });

  if (!res.ok) {
    throw new Error(`Health check request failed with status ${res.status}`);
  }

  const contentType = res.headers.get('content-type') || '';
  const finalUrl = res.url || endpoint;
  const raw = await res.text();
  if (!contentType.toLowerCase().includes('application/json')) {
    throw new Error(`Sakha AI health endpoint returned ${contentType || 'an unknown content type'} from ${finalUrl}, not JSON.`);
  }
  const data = JSON.parse(raw) as Record<string, unknown>;
  return {
    status: typeof data.status === 'string' ? data.status : 'ok',
    service: typeof data.service === 'string' ? data.service : undefined,
    hasGeminiKey: Boolean(data.hasGeminiKey),
    timestamp: typeof data.timestamp === 'number' ? data.timestamp : Date.now(),
  };
}

export async function askGemini(params: {
  message: string;
  history: ChatMsg[];
  model?: GeminiModelId;
  signal?: AbortSignal;
  examContext?: ExamContext;
  actionResult?: SakhaActionResult & { name: string; args: Record<string, unknown> };
  attachments?: GeminiAttachment[];
}): Promise<GeminiChatResponse> {
  const { message, history, model, signal, examContext, actionResult, attachments } = params;
  if (!supabaseConfigured) throw new Error('Sign in is required to use Sakha AI.');
  let sessionTimer: ReturnType<typeof setTimeout> | undefined;
  let sessionResult: Awaited<ReturnType<typeof supabase.auth.getSession>>;
  try {
    sessionResult = await Promise.race([
      supabase.auth.getSession(),
      new Promise<never>((_, reject) => {
        sessionTimer = setTimeout(() => reject(new Error('Your sign-in session check timed out. Try again.')), SESSION_LOOKUP_TIMEOUT_MS);
      }),
    ]);
  } finally {
    if (sessionTimer) clearTimeout(sessionTimer);
  }
  const { data: sessionData, error: sessionError } = sessionResult;
  if (sessionError) throw sessionError;
  if (!sessionData.session) throw new Error('Your session expired. Sign in again to continue chatting.');

  // Resolve base URL (handles native Android/iOS and web)
  const baseUrl = getApiBaseUrl();
  const endpoint = `${baseUrl}/api/chat`;

  if (__DEV__) {
    console.debug('[Sakha AI] API request target', {
      frontendOrigin: typeof window !== 'undefined' && window.location ? window.location.origin : undefined,
      configuredApiBase: process.env.EXPO_PUBLIC_API_BASE_URL?.trim() || '(derived/current origin)',
      finalRequestUrl: endpoint,
    });
  }

  // Format history for server endpoint
  const formattedHistory = history
    .filter((m) => m.status !== 'error')
    .slice(-12)
    .map((m) => ({
      role: m.role,
      text: m.text,
    }));

  const requestInit: RequestInit = {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: `Bearer ${sessionData.session.access_token}`,
    },
    signal,
    body: JSON.stringify({
      message,
      history: formattedHistory,
      model,
      examContext,
      actionResult,
      attachments,
    }),
  };
  let res: Response | null = null;
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      res = await fetchWithTimeout(endpoint, requestInit, CHAT_REQUEST_TIMEOUT_MS);
      if (![429, 502, 503, 504].includes(res.status) || attempt === 1) break;
    } catch (error) {
      lastError = error;
      if (signal?.aborted || attempt === 1) throw error;
    }
    await new Promise((resolve) => setTimeout(resolve, 450));
  }
  if (!res) throw lastError instanceof Error ? lastError : new Error('The Study Sakha API could not be reached.');

  const rawResponse = typeof res.text === 'function'
    ? await res.text()
    : JSON.stringify(await res.json().catch(() => null));
  const contentType = res.headers?.get('content-type') ?? '';
  if (__DEV__) {
    console.debug('[Sakha AI] API response diagnostics', {
      frontendOrigin: typeof window !== 'undefined' && window.location ? window.location.origin : undefined,
      configuredApiBase: process.env.EXPO_PUBLIC_API_BASE_URL?.trim() || '(derived/current origin)',
      finalRequestUrl: res.url || endpoint,
      status: res.status,
      contentType,
    });
  }
  let data: unknown = null;
  try {
    data = rawResponse ? JSON.parse(rawResponse) : null;
  } catch {
    if (__DEV__) console.warn('[Sakha AI] Invalid JSON response', { status: res.status, contentType, bodyLength: rawResponse.length });
  }

  if (!res.ok) {
    const payload = data as { error?: unknown; needsKey?: unknown } | null;
    const errorText = typeof payload?.error === 'string'
      ? payload.error
      : `Sakha AI request failed (HTTP ${res.status}).`;
    const err = new Error(errorText) as Error & { needsKey?: boolean; status?: number; category?: GeminiErrorCategory };
    err.needsKey = payload?.needsKey === true;
    err.status = res.status;
    err.category = classifyGeminiError(err);
    throw err;
  }

  if (!isSuccessfulGeminiPayload(data)) {
    const payload = data as { error?: unknown } | null;
    const errorText = typeof payload?.error === 'string'
      ? payload.error
      : contentType.toLowerCase().includes('text/html')
        ? 'The Sakha AI API returned a web page instead of JSON. Check the configured backend URL and deployment.'
      : 'Sakha AI returned an incomplete response. Please retry.';
    const err = new Error(errorText) as Error & { status?: number; category?: GeminiErrorCategory };
    err.status = res.status;
    err.category = 'server';
    if (__DEV__) console.warn('[Sakha AI] Malformed successful response', { status: res.status, bodyLength: rawResponse.length });
    throw err;
  }

  if (__DEV__) console.debug('[Sakha AI] Response received', { status: res.status, toolCall: Boolean(data.toolCall), hasText: typeof data.text === 'string' && data.text.length > 0 });

  const responseData = data as Record<string, unknown>;

  return {
    text: typeof responseData.text === 'string' ? responseData.text : '',
    action: (responseData.action as GeminiChatResponse['action']) || null,
    actions: (Array.isArray(responseData.actions) ? responseData.actions : responseData.action ? [responseData.action] : []) as GeminiChatResponse['actions'],
    sources: (Array.isArray(responseData.sources) ? responseData.sources : []) as SourceRef[],
    chips: (Array.isArray(responseData.chips) ? responseData.chips : []) as string[],
    modelUsed: typeof responseData.modelUsed === 'string' ? responseData.modelUsed : undefined,
    provider: typeof responseData.provider === 'string' ? responseData.provider : undefined,
    fallbackUsed: typeof responseData.fallbackUsed === 'boolean' ? responseData.fallbackUsed : undefined,
    toolCall: responseData.toolCall as SakhaActionCall | undefined,
    timestamp: typeof responseData.timestamp === 'number' ? responseData.timestamp : Date.now(),
  };
}

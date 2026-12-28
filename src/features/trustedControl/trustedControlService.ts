import AsyncStorage from '@react-native-async-storage/async-storage';
import { getUserScopedStorageKey } from '../../../lib/store';
import { supabase, supabaseConfigured } from '../../../lib/supabase';
import {
  DEFAULT_APPS_CATALOG,
  LOCKED_STUDENT_STATES,
  createDefaultStudentConfig,
  toStudentProfile,
} from './constants';
import type { AppCatalogItem, AuthorizationRecord, Student, StudentConfig } from './types';

const TRUSTED_CONTROL_CACHE_KEY = 'study-sakha-trusted-control-cache-v1';

export interface TrustedControlSnapshot {
  authorizations: AuthorizationRecord[];
  profiles: Record<string, Student>;
  studentConfigs: Record<string, StudentConfig>;
}

function getCacheKey(userId: string): string {
  return getUserScopedStorageKey(TRUSTED_CONTROL_CACHE_KEY, userId);
}

export async function loadCachedTrustedControlSnapshot(
  userId: string
): Promise<TrustedControlSnapshot | null> {
  if (!userId) return null;
  try {
    const raw = await AsyncStorage.getItem(getCacheKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<TrustedControlSnapshot>;
    return {
      authorizations: Array.isArray(parsed.authorizations) ? parsed.authorizations : [],
      profiles: parsed.profiles && typeof parsed.profiles === 'object' ? parsed.profiles : {},
      studentConfigs:
        parsed.studentConfigs && typeof parsed.studentConfigs === 'object'
          ? parsed.studentConfigs
          : {},
    };
  } catch {
    return null;
  }
}

export async function saveCachedTrustedControlSnapshot(
  userId: string,
  snapshot: TrustedControlSnapshot
): Promise<void> {
  if (!userId) return;
  try {
    await AsyncStorage.setItem(getCacheKey(userId), JSON.stringify(snapshot));
  } catch {
    // Ignore storage write errors
  }
}

function parseAppsArray(rawApps: unknown): AppCatalogItem[] {
  if (!Array.isArray(rawApps) || rawApps.length === 0) {
    return DEFAULT_APPS_CATALOG.map((a) => ({ ...a }));
  }
  return rawApps
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      id: typeof item.id === 'string' ? item.id : String(item.id ?? ''),
      name: typeof item.name === 'string' ? item.name : 'App',
      category: typeof item.category === 'string' ? item.category : 'App',
      color: typeof item.color === 'string' ? item.color : '#2B4C7E',
      abbr: typeof item.abbr === 'string' ? item.abbr : 'AP',
      blocked: Boolean(item.blocked),
    }))
    .filter((item) => item.id.length > 0);
}

function mapConfigRow(studentId: string, row: Record<string, unknown> | null): StudentConfig {
  const base = createDefaultStudentConfig(studentId);
  if (!row) return base;
  return {
    studentId,
    apps: parseAppsArray(row.apps),
    blockingMode: typeof row.blocking_mode === 'string' ? row.blocking_mode : base.blockingMode,
    focusLockEnabled:
      typeof row.focus_lock_enabled === 'boolean'
        ? row.focus_lock_enabled
        : base.focusLockEnabled,
    scheduledProtection:
      typeof row.scheduled_protection === 'boolean'
        ? row.scheduled_protection
        : base.scheduledProtection,
    durationMinutes:
      typeof row.duration_minutes === 'number' && Number.isFinite(row.duration_minutes)
        ? row.duration_minutes
        : base.durationMinutes,
    startTime: typeof row.start_time === 'string' ? row.start_time : base.startTime,
    endTime: typeof row.end_time === 'string' ? row.end_time : base.endTime,
    repeatDays:
      Array.isArray(row.repeat_days) && row.repeat_days.length > 0
        ? row.repeat_days.filter((d): d is string => typeof d === 'string')
        : base.repeatDays,
    uninstallBlocked:
      typeof row.uninstall_protection_enabled === 'boolean'
        ? row.uninstall_protection_enabled
        : base.uninstallBlocked,
  };
}

export async function fetchTrustedControlSnapshot(
  userId: string
): Promise<TrustedControlSnapshot> {
  if (!userId || !supabaseConfigured) {
    return (await loadCachedTrustedControlSnapshot(userId)) ?? {
      authorizations: [],
      profiles: {},
      studentConfigs: {},
    };
  }

  const { data: authRows, error: authError } = await supabase
    .from('trusted_control_authorizations')
    .select('*')
    .or(`student_user_id.eq.${userId},controller_user_id.eq.${userId}`);

  if (authError) {
    const cached = await loadCachedTrustedControlSnapshot(userId);
    if (cached) return cached;
    throw authError;
  }

  const authorizations: AuthorizationRecord[] = (Array.isArray(authRows) ? authRows : []).map(
    (row: any) => ({
      authorization_id: String(row.authorization_id || `${row.student_user_id}_${row.controller_user_id}`),
      student_user_id: String(row.student_user_id),
      controller_user_id: String(row.controller_user_id),
      status: row.status,
      requested_at: row.requested_at || row.created_at || new Date().toISOString(),
      accepted_at: row.accepted_at ?? null,
      revoked_at: row.revoked_at ?? null,
      last_synced_at: row.last_synced_at ?? null,
      created_at: row.created_at || new Date().toISOString(),
      updated_at: row.updated_at || new Date().toISOString(),
    })
  );

  const profileIds = Array.from(
    new Set(
      [userId, ...authorizations.flatMap((a) => [a.student_user_id, a.controller_user_id])].filter(
        Boolean
      )
    )
  );

  const profiles: Record<string, Student> = {};
  if (profileIds.length > 0) {
    const { data: profileRows } = await supabase.rpc('get_trusted_control_profiles', {
      p_user_ids: profileIds,
    });
    if (Array.isArray(profileRows)) {
      for (const row of profileRows as Array<{ id: string; display_name?: string; username?: string }>) {
        profiles[row.id] = toStudentProfile({
          id: row.id,
          name: row.display_name,
          username: row.username,
        });
      }
    }
  }

  const activeStudentIds = Array.from(
    new Set(
      authorizations
        .filter((a) => LOCKED_STUDENT_STATES.includes(a.status))
        .map((a) => a.student_user_id)
    )
  );

  const studentConfigs: Record<string, StudentConfig> = {};
  if (activeStudentIds.length > 0) {
    const { data: cfgRows } = await supabase
      .from('student_focus_configs')
      .select('*')
      .in('student_user_id', activeStudentIds);

    if (Array.isArray(cfgRows)) {
      for (const row of cfgRows as Array<Record<string, unknown>>) {
        const sid = String(row.student_user_id || '');
        if (sid) {
          studentConfigs[sid] = mapConfigRow(sid, row);
        }
      }
    }
  }

  const snapshot: TrustedControlSnapshot = {
    authorizations,
    profiles,
    studentConfigs,
  };
  await saveCachedTrustedControlSnapshot(userId, snapshot);
  return snapshot;
}

export async function searchTrustedControlStudents(
  query: string,
  currentUserId: string
): Promise<Student[]> {
  if (!supabaseConfigured || !currentUserId) return [];
  const { data, error } = await supabase.rpc('search_trusted_control_students', {
    query_text: query.trim(),
  });
  if (error || !Array.isArray(data)) return [];
  return (data as Array<{ id: string; display_name?: string; username?: string }>)
    .filter((row) => row.id && row.id !== currentUserId)
    .map((row) =>
      toStudentProfile({
        id: row.id,
        name: row.display_name,
        username: row.username,
      })
    );
}

export async function sendTrustedControlRequest(
  controllerUserId: string
): Promise<AuthorizationRecord> {
  if (!supabaseConfigured) {
    throw new Error('Supabase is not configured');
  }
  const { data, error } = await supabase.rpc('send_trusted_control_request', {
    p_controller_user_id: controllerUserId,
  });
  if (error) throw error;
  return data as AuthorizationRecord;
}

export async function cancelTrustedControlRequest(authId: string): Promise<boolean> {
  if (!supabaseConfigured) {
    throw new Error('Supabase is not configured');
  }
  const { data, error } = await supabase.rpc('cancel_trusted_control_request', {
    p_authorization_id: authId,
  });
  if (error) throw error;
  return Boolean(data);
}

export async function respondTrustedControlRequest(
  authId: string,
  decision: 'accept' | 'decline'
): Promise<AuthorizationRecord> {
  if (!supabaseConfigured) {
    throw new Error('Supabase is not configured');
  }
  const { data, error } = await supabase.rpc('respond_trusted_control_request', {
    p_authorization_id: authId,
    p_decision: decision,
  });
  if (error) throw error;
  return data as AuthorizationRecord;
}

export async function revokeTrustedControl(authId: string): Promise<AuthorizationRecord> {
  if (!supabaseConfigured) {
    throw new Error('Supabase is not configured');
  }
  const { data, error } = await supabase.rpc('revoke_trusted_control', {
    p_authorization_id: authId,
  });
  if (error) throw error;
  return data as AuthorizationRecord;
}

export async function updateManagedStudentFocusConfig(
  studentUserId: string,
  config: Partial<StudentConfig>
): Promise<string> {
  if (!supabaseConfigured) {
    throw new Error('Supabase is not configured');
  }
  const { data, error } = await supabase.rpc('update_managed_student_focus_config', {
    p_student_user_id: studentUserId,
    p_config: config,
  });
  if (error) throw error;
  return typeof data === 'string' ? data : new Date().toISOString();
}

export function subscribeTrustedControlChanges(
  userId: string,
  onChange: () => void
): () => void {
  if (!supabaseConfigured || !userId) return () => {};

  const channel = supabase
    .channel(`trusted_control_${userId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'trusted_control_authorizations',
      },
      (payload: any) => {
        const nextRow = payload?.new;
        const oldRow = payload?.old;
        const touchesUser =
          nextRow?.student_user_id === userId ||
          nextRow?.controller_user_id === userId ||
          oldRow?.student_user_id === userId ||
          oldRow?.controller_user_id === userId;
        if (touchesUser) onChange();
      }
    )
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'student_focus_configs',
        filter: `student_user_id=eq.${userId}`,
      },
      () => {
        onChange();
      }
    )
    .subscribe();

  return () => {
    void supabase.removeChannel(channel);
  };
}

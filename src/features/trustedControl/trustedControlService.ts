import AsyncStorage from '@react-native-async-storage/async-storage';
import { getUserScopedStorageKey } from '../../../lib/store';
import { supabase, supabaseConfigured } from '../../../lib/supabase';
import {
  LOCKED_STUDENT_STATES,
  computeAvatarBg,
  computeInitials,
  createDefaultStudentConfig,
  toStudentProfile,
} from './constants';
import type {
  AppCatalogItem,
  AppCatalogStatus,
  AuthorizationRecord,
  Student,
  StudentConfig,
} from './types';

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

const VALID_CATALOG_STATUSES: AppCatalogStatus[] = [
  'not_synced',
  'discovering',
  'synchronized',
  'no_apps',
  'permission_unavailable',
  'discovery_failed',
  'sync_pending',
];

function parseAppsArray(rawApps: unknown): AppCatalogItem[] {
  if (!Array.isArray(rawApps)) {
    return [];
  }
  return rawApps
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => {
      const id =
        typeof item.id === 'string' && item.id.trim().length > 0
          ? item.id.trim()
          : typeof item.packageId === 'string' && item.packageId.trim().length > 0
            ? item.packageId.trim()
            : '';
      const name =
        typeof item.name === 'string' && item.name.trim().length > 0
          ? item.name.trim()
          : id || 'App';
      return {
        id,
        packageId:
          typeof item.packageId === 'string' && item.packageId.trim().length > 0
            ? item.packageId.trim()
            : id,
        name,
        category:
          typeof item.category === 'string' && item.category.trim().length > 0
            ? item.category.trim()
            : 'Installed app',
        color:
          typeof item.color === 'string' && item.color.trim().length > 0
            ? item.color.trim()
            : computeAvatarBg(id || name),
        abbr:
          typeof item.abbr === 'string' && item.abbr.trim().length > 0
            ? item.abbr.trim()
            : computeInitials(name),
        iconBase64:
          typeof item.iconBase64 === 'string' && item.iconBase64.length > 0
            ? item.iconBase64
            : undefined,
        isSystemApp: typeof item.isSystemApp === 'boolean' ? item.isSystemApp : undefined,
        blocked: Boolean(item.blocked),
        permanentlyProtected: Boolean(item.permanentlyProtected),
      };
    })
    .filter((item) => item.id.length > 0);
}

function mapConfigRow(studentId: string, row: Record<string, unknown> | null): StudentConfig {
  const base = createDefaultStudentConfig(studentId);
  if (!row) return base;
  const apps = parseAppsArray(row.apps);
  const rawCatalogStatus =
    typeof row.apps_catalog_status === 'string' ? row.apps_catalog_status : undefined;
  const catalogSyncedAt =
    typeof row.apps_catalog_synced_at === 'string' ? row.apps_catalog_synced_at : null;
  let catalogStatus: AppCatalogStatus = base.catalogStatus ?? 'not_synced';
  if (rawCatalogStatus && VALID_CATALOG_STATUSES.includes(rawCatalogStatus as AppCatalogStatus)) {
    catalogStatus = rawCatalogStatus as AppCatalogStatus;
  } else if (catalogSyncedAt) {
    catalogStatus = apps.length > 0 ? 'synchronized' : 'no_apps';
  } else if (apps.length > 0) {
    catalogStatus = 'synchronized';
  }
  return {
    studentId,
    apps,
    catalogStatus,
    catalogSyncedAt,
    catalogError: typeof row.apps_catalog_error === 'string' ? row.apps_catalog_error : null,
    catalogPlatform:
      typeof row.apps_catalog_platform === 'string' ? row.apps_catalog_platform : null,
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

export async function syncStudentInstalledApps(
  apps: AppCatalogItem[],
  catalogStatus: AppCatalogStatus,
  catalogError: string | null = null,
  platform = 'android'
): Promise<string> {
  if (!supabaseConfigured) {
    throw new Error('Supabase is not configured');
  }
  const { data, error } = await supabase.rpc('sync_student_installed_apps', {
    p_apps: apps,
    p_catalog_status: catalogStatus,
    p_catalog_error: catalogError,
    p_catalog_platform: platform,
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

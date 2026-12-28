import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, AppState, Easing, Platform } from 'react-native';
import { focusLockNative } from '../../../lib/focusLockNative';
import { useStore } from '../../../lib/store';
import {
  AUTH_STATES,
  LOCKED_STUDENT_STATES,
  MAX_MANAGED_STUDENTS,
  PENDING_REQUEST_STATES,
  computeAvatarBg,
  computeInitials,
  createDefaultStudentConfig,
  isoNow,
  toStudentProfile,
} from './constants';
import {
  cancelTrustedControlRequest,
  fetchTrustedControlSnapshot,
  loadCachedTrustedControlSnapshot,
  respondTrustedControlRequest,
  revokeTrustedControl,
  saveCachedTrustedControlSnapshot,
  searchTrustedControlStudents,
  sendTrustedControlRequest,
  subscribeTrustedControlChanges,
  syncStudentInstalledApps,
  updateManagedStudentFocusConfig,
} from './trustedControlService';
import type {
  AppCatalogItem,
  AppCatalogStatus,
  AuthorizationRecord,
  RevokedInfo,
  Student,
  StudentConfig,
  ToastItem,
  ToastTone,
} from './types';

interface TrustedControlContextValue {
  currentUser: Student;
  authorizations: AuthorizationRecord[];
  profiles: Record<string, Student>;
  studentConfigs: Record<string, StudentConfig>;
  incomingLockedAuth: AuthorizationRecord | null;
  incomingPendingAuth: AuthorizationRecord | null;
  latestIncomingAuth: AuthorizationRecord | null;
  managedList: AuthorizationRecord[];
  incomingRequests: AuthorizationRecord[];
  outgoingRequests: AuthorizationRecord[];
  isStudentLocked: boolean;
  controllerProfile: Student | null;
  currentUserConfig: StudentConfig;
  lastRevokedInfo: RevokedInfo | null;
  loading: boolean;
  toast: ToastItem | null;
  toastOpacity: Animated.Value;
  toastTranslateY: Animated.Value;
  showToast: (message: string, tone?: ToastTone) => void;
  getStudentProfile: (id: string | null | undefined) => Student | null;
  getStudentConfig: (studentId: string) => StudentConfig;
  refresh: () => Promise<void>;
  syncOwnAppCatalog: (force?: boolean) => Promise<void>;
  searchStudents: (query: string) => Promise<Student[]>;
  sendRequest: (candidate: Student) => Promise<boolean>;
  cancelRequest: (authId: string) => Promise<void>;
  acceptRequest: (authId: string) => Promise<string | null>;
  declineRequest: (authId: string) => Promise<void>;
  revokeControl: (authId: string) => Promise<RevokedInfo | null>;
  toggleStudentAppBlock: (studentId: string, appId: string) => Promise<void>;
  toggleManagedFocusLock: (studentId: string) => Promise<void>;
  toggleManagedSchedule: (studentId: string) => Promise<void>;
  updateManagedDuration: (studentId: string, mins: number) => Promise<void>;
  updateManagedTime: (studentId: string, field: 'startTime' | 'endTime', value: string) => Promise<void>;
  toggleManagedDay: (studentId: string, day: string) => Promise<void>;
  toggleManagedUninstallBlock: (studentId: string) => Promise<void>;
}

const TrustedControlContext = createContext<TrustedControlContextValue | null>(null);

export const TrustedControlProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { state } = useStore();
  const userId = state.user?.id || '';
  const activeUserIdRef = useRef(userId);

  const [authorizations, setAuthorizations] = useState<AuthorizationRecord[]>([]);
  const [profiles, setProfiles] = useState<Record<string, Student>>({});
  const [studentConfigs, setStudentConfigs] = useState<Record<string, StudentConfig>>({});
  const [lastRevokedInfo, setLastRevokedInfo] = useState<RevokedInfo | null>(null);
  const [loading, setLoading] = useState(false);

  const fallbackUser = useMemo<Student>(
    () =>
      toStudentProfile({
        id: userId || 'anonymous',
        name: state.user?.name || 'Study Sakha Student',
        username: (state.user as { username?: string } | null)?.username,
      }),
    [state.user, userId]
  );

  const fallbackUserRef = useRef(fallbackUser);
  const studentConfigsRef = useRef(studentConfigs);
  useEffect(() => {
    activeUserIdRef.current = userId;
    fallbackUserRef.current = fallbackUser;
  }, [fallbackUser, userId]);

  useEffect(() => {
    studentConfigsRef.current = studentConfigs;
  }, [studentConfigs]);

  const currentUser = useMemo<Student>(
    () => profiles[userId] || fallbackUser,
    [fallbackUser, profiles, userId]
  );

  const [toast, setToast] = useState<ToastItem | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastOpacity = useRef(new Animated.Value(0)).current;
  const toastTranslateY = useRef(new Animated.Value(12)).current;

  const showToast = useCallback(
    (message: string, tone: ToastTone = 'default') => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      setToast({ id: Date.now(), message, tone });
      toastOpacity.setValue(0);
      toastTranslateY.setValue(12);
      Animated.parallel([
        Animated.timing(toastOpacity, {
          toValue: 1,
          duration: 180,
          easing: Easing.out(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(toastTranslateY, {
          toValue: 0,
          duration: 180,
          easing: Easing.out(Easing.ease),
          useNativeDriver: true,
        }),
      ]).start();

      toastTimerRef.current = setTimeout(() => {
        Animated.parallel([
          Animated.timing(toastOpacity, {
            toValue: 0,
            duration: 160,
            useNativeDriver: true,
          }),
          Animated.timing(toastTranslateY, {
            toValue: 8,
            duration: 160,
            useNativeDriver: true,
          }),
        ]).start(() => setToast(null));
      }, 2400);
    },
    [toastOpacity, toastTranslateY]
  );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const refresh = useCallback(async () => {
    const targetUserId = userId;
    if (!targetUserId) {
      setAuthorizations([]);
      setProfiles({});
      setStudentConfigs({});
      return;
    }
    setLoading(true);
    try {
      const snapshot = await fetchTrustedControlSnapshot(targetUserId);
      if (activeUserIdRef.current !== targetUserId) return;
      setAuthorizations(snapshot.authorizations);
      setProfiles({
        ...snapshot.profiles,
        [targetUserId]: snapshot.profiles[targetUserId] || fallbackUserRef.current,
      });
      setStudentConfigs((prev) => {
        const prevMine = prev[targetUserId];
        const nextMine = snapshot.studentConfigs[targetUserId];
        const merged = { ...snapshot.studentConfigs };
        if (
          prevMine &&
          prevMine.apps.length > 0 &&
          (!nextMine || nextMine.apps.length === 0)
        ) {
          merged[targetUserId] = {
            ...(nextMine || prevMine),
            apps: prevMine.apps,
            catalogStatus: prevMine.catalogStatus,
            catalogSyncedAt: prevMine.catalogSyncedAt,
            catalogError: prevMine.catalogError,
            catalogPlatform: prevMine.catalogPlatform,
          };
        }
        return merged;
      });
    } catch {
      // Keep cached state on transient failure; offline never auto-revokes control.
    } finally {
      if (activeUserIdRef.current === targetUserId) {
        setLoading(false);
      }
    }
  }, [userId]);

  const lastSyncedCatalogSigRef = useRef<string>('');
  const syncingCatalogRef = useRef<boolean>(false);

  const syncOwnAppCatalog = useCallback(
    async (force = false) => {
      const targetUserId = userId;
      if (!targetUserId || Platform.OS !== 'android') return;
      if (syncingCatalogRef.current) return;
      syncingCatalogRef.current = true;

      const updateLocalCatalog = (
        apps: AppCatalogItem[],
        catalogStatus: AppCatalogStatus,
        catalogSyncedAt: string | null,
        catalogError: string | null
      ) => {
        if (activeUserIdRef.current !== targetUserId) return;
        setStudentConfigs((prev) => {
          const base = prev[targetUserId] || createDefaultStudentConfig(targetUserId);
          return {
            ...prev,
            [targetUserId]: {
              ...base,
              apps,
              catalogStatus,
              catalogSyncedAt,
              catalogError,
              catalogPlatform: 'android',
            },
          };
        });
      };

      try {
        if (!focusLockNative?.getInstalledApps) {
          const sig = 'permission_unavailable';
          if (force || lastSyncedCatalogSigRef.current !== sig) {
            lastSyncedCatalogSigRef.current = sig;
            const errMsg = 'Native application discovery is unavailable on this build.';
            updateLocalCatalog([], 'permission_unavailable', null, errMsg);
            await syncStudentInstalledApps([], 'permission_unavailable', errMsg, 'android').catch(
              () => undefined
            );
          }
          return;
        }

        const existingApps = studentConfigsRef.current[targetUserId]?.apps || [];
        const existingById = new Map(existingApps.map((a) => [a.id, a]));
        if (existingApps.length === 0) {
          updateLocalCatalog([], 'discovering', null, null);
        }

        const discovered = await focusLockNative.getInstalledApps();
        if (activeUserIdRef.current !== targetUserId) return;

        const mappedApps: AppCatalogItem[] = (Array.isArray(discovered) ? discovered : [])
          .filter((app) => Boolean(app?.packageId))
          .map((app) => {
            const existing = existingById.get(app.packageId);
            const displayName = (app.name || '').trim() || app.packageId;
            return {
              id: app.packageId,
              packageId: app.packageId,
              name: displayName,
              category: app.category || 'Installed app',
              color: existing?.color || computeAvatarBg(app.packageId),
              abbr: existing?.abbr || computeInitials(displayName),
              iconBase64: app.iconBase64 || existing?.iconBase64,
              isSystemApp: Boolean(app.isSystemApp),
              blocked: existing?.blocked ?? false,
              permanentlyProtected: existing?.permanentlyProtected ?? false,
            };
          });

        const status: AppCatalogStatus = mappedApps.length === 0 ? 'no_apps' : 'synchronized';
        const sig = `${status}:${mappedApps.map((a) => `${a.id}:${a.name}:${a.iconBase64 ? 1 : 0}`).join('|')}`;
        if (!force && lastSyncedCatalogSigRef.current === sig) {
          return;
        }

        updateLocalCatalog(mappedApps, status, isoNow(), null);
        try {
          const syncedAt = await syncStudentInstalledApps(mappedApps, status, null, 'android');
          if (activeUserIdRef.current === targetUserId) {
            lastSyncedCatalogSigRef.current = sig;
            updateLocalCatalog(mappedApps, status, syncedAt, null);
          }
        } catch {
          // Offline or transient RPC error: mark pending so next refresh/foreground retries
          if (activeUserIdRef.current === targetUserId) {
            updateLocalCatalog(mappedApps, 'sync_pending', null, 'Waiting for network to sync app catalog.');
          }
        }
      } catch (err) {
        if (activeUserIdRef.current !== targetUserId) return;
        const message = err instanceof Error ? err.message : 'Installed apps could not be discovered.';
        const isPermission = /permission|denied|unavailable/i.test(message);
        const failStatus: AppCatalogStatus = isPermission ? 'permission_unavailable' : 'discovery_failed';
        const existingApps = studentConfigsRef.current[targetUserId]?.apps || [];
        updateLocalCatalog(existingApps, failStatus, null, message);
        await syncStudentInstalledApps([], failStatus, message, 'android').catch(() => undefined);
      } finally {
        syncingCatalogRef.current = false;
      }
    },
    [userId]
  );

  useEffect(() => {
    // Immediately clear previous user's state on logout or account switch
    lastSyncedCatalogSigRef.current = '';
    setAuthorizations([]);
    setProfiles({});
    setStudentConfigs({});
    setLastRevokedInfo(null);

    if (!userId) return;
    let active = true;
    const targetUserId = userId;

    void loadCachedTrustedControlSnapshot(targetUserId).then((cached) => {
      if (!active || activeUserIdRef.current !== targetUserId || !cached) return;
      setAuthorizations(cached.authorizations);
      setProfiles({
        ...cached.profiles,
        [targetUserId]: cached.profiles[targetUserId] || fallbackUserRef.current,
      });
      setStudentConfigs(cached.studentConfigs);
    });
    void refresh();
    void syncOwnAppCatalog();
    const unsubscribe = subscribeTrustedControlChanges(targetUserId, () => {
      if (active && activeUserIdRef.current === targetUserId) {
        void refresh();
      }
    });
    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active' && active && activeUserIdRef.current === targetUserId) {
        void refresh();
        void syncOwnAppCatalog();
      }
    });
    return () => {
      active = false;
      unsubscribe();
      appStateSub.remove();
    };
  }, [refresh, syncOwnAppCatalog, userId]);

  const persistSnapshot = useCallback(
    (
      nextAuths: AuthorizationRecord[],
      nextProfiles: Record<string, Student>,
      nextConfigs: Record<string, StudentConfig>
    ) => {
      if (!userId) return;
      void saveCachedTrustedControlSnapshot(userId, {
        authorizations: nextAuths,
        profiles: nextProfiles,
        studentConfigs: nextConfigs,
      });
    },
    [userId]
  );

  const incomingLockedAuth = useMemo(
    () =>
      authorizations.find(
        (a) => a.student_user_id === userId && LOCKED_STUDENT_STATES.includes(a.status)
      ) || null,
    [authorizations, userId]
  );

  const incomingPendingAuth = useMemo(
    () =>
      authorizations.find(
        (a) => a.student_user_id === userId && PENDING_REQUEST_STATES.includes(a.status)
      ) || null,
    [authorizations, userId]
  );

  const latestIncomingAuth = useMemo(() => {
    const mine = authorizations
      .filter((a) => a.student_user_id === userId)
      .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime());
    return mine[0] || null;
  }, [authorizations, userId]);

  const managedList = useMemo(
    () =>
      authorizations.filter(
        (a) => a.controller_user_id === userId && LOCKED_STUDENT_STATES.includes(a.status)
      ),
    [authorizations, userId]
  );

  const incomingRequests = useMemo(
    () =>
      authorizations.filter(
        (a) => a.controller_user_id === userId && PENDING_REQUEST_STATES.includes(a.status)
      ),
    [authorizations, userId]
  );

  const outgoingRequests = useMemo(
    () =>
      authorizations.filter(
        (a) => a.student_user_id === userId && PENDING_REQUEST_STATES.includes(a.status)
      ),
    [authorizations, userId]
  );

  const getStudentProfile = useCallback(
    (id: string | null | undefined): Student | null => {
      if (!id) return null;
      if (id === userId) return currentUser;
      return profiles[id] || null;
    },
    [currentUser, profiles, userId]
  );

  const getStudentConfig = useCallback(
    (studentId: string): StudentConfig =>
      studentConfigs[studentId] || createDefaultStudentConfig(studentId),
    [studentConfigs]
  );

  const controllerProfile = useMemo(() => {
    const ctrlId = incomingLockedAuth?.controller_user_id || incomingPendingAuth?.controller_user_id;
    return getStudentProfile(ctrlId);
  }, [getStudentProfile, incomingLockedAuth, incomingPendingAuth]);

  const currentUserConfig = useMemo(
    () => getStudentConfig(userId),
    [getStudentConfig, userId]
  );

  // Sync Trusted Control lock & controller-managed rules directly to Android native enforcement
  useEffect(() => {
    if (Platform.OS !== 'android' || !userId || !focusLockNative) return;
    let active = true;
    const syncNative = async () => {
      try {
        if (focusLockNative?.setActiveUser) {
          await focusLockNative.setActiveUser(userId);
        }
        if (!active || activeUserIdRef.current !== userId) return;
        if (focusLockNative?.setTrustedControlState) {
          await focusLockNative.setTrustedControlState({
            userId,
            locked: Boolean(incomingLockedAuth),
            controllerId: incomingLockedAuth?.controller_user_id,
          });
        }
        if (!incomingLockedAuth || !active || activeUserIdRef.current !== userId) return;

        const blockedPackageIds = currentUserConfig.apps
          .filter((a) => a.blocked && /^[A-Za-z0-9_]+(\.[A-Za-z0-9_]+)+$/.test(a.id))
          .map((a) => a.id);

        if (focusLockNative?.setManualProtection) {
          await focusLockNative
            .setManualProtection({
              userId,
              enabled: currentUserConfig.focusLockEnabled && blockedPackageIds.length > 0,
              strategy: 'block',
              packageIds: blockedPackageIds,
              trustedControlSync: true,
            })
            .catch(() => undefined);
        }

        if (focusLockNative?.setScheduledProtection) {
          const dayMap: Record<string, number> = {
            Sun: 0,
            Mon: 1,
            Tue: 2,
            Wed: 3,
            Thu: 4,
            Fri: 5,
            Sat: 6,
          };
          const repeatDays = currentUserConfig.repeatDays
            .map((d) => dayMap[d])
            .filter((n): n is number => typeof n === 'number');
          const todayIso = new Date().toISOString().slice(0, 10);
          await focusLockNative
            .setScheduledProtection({
              userId,
              enabled: currentUserConfig.scheduledProtection && blockedPackageIds.length > 0,
              trustedControlSync: true,
              schedules: [
                {
                  id: `tc_${incomingLockedAuth.authorization_id}`,
                  date: todayIso,
                  startTime: currentUserConfig.startTime,
                  endTime: currentUserConfig.endTime,
                  recurrence: 'weekly',
                  repeatDays: repeatDays.length > 0 ? repeatDays : [1, 2, 3, 4, 5, 6],
                  strategy: 'block',
                  packageIds: blockedPackageIds,
                },
              ],
            })
            .catch(() => undefined);
        }
      } catch {
        // Native sync errors never clear lock state
      }
    };
    void syncNative();
    return () => {
      active = false;
    };
  }, [currentUserConfig, incomingLockedAuth, userId]);

  const searchStudents = useCallback(
    async (query: string) => {
      const targetUserId = userId;
      const results = await searchTrustedControlStudents(query, targetUserId);
      if (activeUserIdRef.current !== targetUserId) return [];
      if (results.length > 0) {
        setProfiles((prev) => {
          const next = { ...prev };
          for (const s of results) next[s.id] = s;
          return next;
        });
      }
      return results;
    },
    [userId]
  );

  const sendRequest = useCallback(
    async (candidate: Student): Promise<boolean> => {
      if (!userId || candidate.id === userId) return false;
      if (incomingLockedAuth || incomingPendingAuth) {
        showToast('An active or pending authorization already exists', 'warning');
        return false;
      }
      try {
        const created = await sendTrustedControlRequest(candidate.id);
        const nextProfiles = { ...profiles, [candidate.id]: candidate };
        const nextAuths = [
          ...authorizations.filter((a) => a.authorization_id !== created.authorization_id),
          created,
        ];
        setProfiles(nextProfiles);
        setAuthorizations(nextAuths);
        persistSnapshot(nextAuths, nextProfiles, studentConfigs);
        showToast(`Request sent to ${candidate.name}`, 'success');
        return true;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not send request', 'danger');
        return false;
      }
    },
    [
      authorizations,
      incomingLockedAuth,
      incomingPendingAuth,
      persistSnapshot,
      profiles,
      showToast,
      studentConfigs,
      userId,
    ]
  );

  const cancelRequest = useCallback(
    async (authId: string) => {
      try {
        await cancelTrustedControlRequest(authId);
        const nextAuths = authorizations.filter((a) => a.authorization_id !== authId);
        setAuthorizations(nextAuths);
        persistSnapshot(nextAuths, profiles, studentConfigs);
        showToast('Pending request cancelled', 'default');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not cancel request', 'danger');
      }
    },
    [authorizations, persistSnapshot, profiles, showToast, studentConfigs]
  );

  const acceptRequest = useCallback(
    async (authId: string): Promise<string | null> => {
      if (managedList.length >= MAX_MANAGED_STUDENTS) {
        showToast(`Maximum limit of ${MAX_MANAGED_STUDENTS} managed students reached`, 'warning');
        return null;
      }
      try {
        const updated = await respondTrustedControlRequest(authId, 'accept');
        const nextAuths = authorizations.map((a) =>
          a.authorization_id === authId ? updated : a
        );
        setAuthorizations(nextAuths);
        const stu = getStudentProfile(updated.student_user_id);
        showToast(`Now managing ${stu ? stu.shortName : 'student'}'s Focus Lock`, 'success');
        void refresh();
        return updated.student_user_id;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not accept request', 'danger');
        return null;
      }
    },
    [authorizations, getStudentProfile, managedList.length, refresh, showToast]
  );

  const declineRequest = useCallback(
    async (authId: string) => {
      try {
        const updated = await respondTrustedControlRequest(authId, 'decline');
        const nextAuths = authorizations.map((a) =>
          a.authorization_id === authId ? updated : a
        );
        setAuthorizations(nextAuths);
        persistSnapshot(nextAuths, profiles, studentConfigs);
        showToast('Authorization request declined', 'default');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not decline request', 'danger');
      }
    },
    [authorizations, persistSnapshot, profiles, showToast, studentConfigs]
  );

  const revokeControl = useCallback(
    async (authId: string): Promise<RevokedInfo | null> => {
      const auth = authorizations.find((a) => a.authorization_id === authId);
      if (!auth || auth.controller_user_id !== userId || !LOCKED_STUDENT_STATES.includes(auth.status)) {
        showToast('Only the active Controller can revoke Trusted Control', 'danger');
        return null;
      }
      try {
        const updated = await revokeTrustedControl(authId);
        const stu = getStudentProfile(auth.student_user_id);
        const revokedInfo: RevokedInfo = {
          studentName: stu ? stu.name : 'Student',
          studentUsername: stu ? stu.username : '',
          revokedAt: updated.revoked_at || isoNow(),
        };
        const nextAuths = authorizations.map((a) =>
          a.authorization_id === authId ? updated : a
        );
        setAuthorizations(nextAuths);
        setLastRevokedInfo(revokedInfo);
        persistSnapshot(nextAuths, profiles, studentConfigs);
        showToast('Trusted Control revoked', 'success');
        return revokedInfo;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Could not revoke control', 'danger');
        return null;
      }
    },
    [authorizations, getStudentProfile, persistSnapshot, profiles, showToast, studentConfigs, userId]
  );

  const mutateManagedConfig = useCallback(
    async (studentId: string, patch: Partial<StudentConfig>) => {
      const isAllowed = authorizations.some(
        (a) =>
          a.student_user_id === studentId &&
          a.controller_user_id === userId &&
          LOCKED_STUDENT_STATES.includes(a.status)
      );
      if (!isAllowed) return;

      const prevCfg = getStudentConfig(studentId);
      const nextCfg: StudentConfig = { ...prevCfg, ...patch };
      const nextConfigs = { ...studentConfigs, [studentId]: nextCfg };
      setStudentConfigs(nextConfigs);

      try {
        const syncedAt = await updateManagedStudentFocusConfig(studentId, patch);
        const nextAuths = authorizations.map((a) =>
          a.student_user_id === studentId &&
          a.controller_user_id === userId &&
          LOCKED_STUDENT_STATES.includes(a.status)
            ? { ...a, last_synced_at: syncedAt, updated_at: syncedAt }
            : a
        );
        setAuthorizations(nextAuths);
        persistSnapshot(nextAuths, profiles, nextConfigs);
      } catch (err) {
        setStudentConfigs((prev) => ({ ...prev, [studentId]: prevCfg }));
        showToast(err instanceof Error ? err.message : 'Could not sync setting', 'danger');
      }
    },
    [authorizations, getStudentConfig, persistSnapshot, profiles, showToast, studentConfigs, userId]
  );

  const toggleStudentAppBlock = useCallback(
    async (studentId: string, appId: string) => {
      const cfg = getStudentConfig(studentId);
      const target = cfg.apps.find((a) => a.id === appId);
      if (!target) return;
      const nextBlocked = !target.blocked;
      const nextApps = cfg.apps.map((a) => (a.id === appId ? { ...a, blocked: nextBlocked } : a));
      await mutateManagedConfig(studentId, { apps: nextApps });
      showToast(
        nextBlocked ? `${target.name} blocked` : `${target.name} unblocked`,
        nextBlocked ? 'warning' : 'default'
      );
    },
    [getStudentConfig, mutateManagedConfig, showToast]
  );

  const toggleManagedFocusLock = useCallback(
    async (studentId: string) => {
      const nextVal = !getStudentConfig(studentId).focusLockEnabled;
      await mutateManagedConfig(studentId, { focusLockEnabled: nextVal });
      showToast(nextVal ? 'Focus Lock active' : 'Focus Lock paused', 'success');
    },
    [getStudentConfig, mutateManagedConfig, showToast]
  );

  const toggleManagedSchedule = useCallback(
    async (studentId: string) => {
      const nextVal = !getStudentConfig(studentId).scheduledProtection;
      await mutateManagedConfig(studentId, { scheduledProtection: nextVal });
      showToast(nextVal ? 'Daily schedule enabled' : 'Daily schedule disabled', 'default');
    },
    [getStudentConfig, mutateManagedConfig, showToast]
  );

  const updateManagedDuration = useCallback(
    async (studentId: string, mins: number) => {
      await mutateManagedConfig(studentId, { durationMinutes: mins });
      showToast(`Duration set to ${mins} minutes`, 'success');
    },
    [mutateManagedConfig, showToast]
  );

  const updateManagedTime = useCallback(
    async (studentId: string, field: 'startTime' | 'endTime', value: string) => {
      await mutateManagedConfig(studentId, { [field]: value });
      showToast('Schedule time updated', 'success');
    },
    [mutateManagedConfig, showToast]
  );

  const toggleManagedDay = useCallback(
    async (studentId: string, day: string) => {
      const cfg = getStudentConfig(studentId);
      if (cfg.repeatDays.includes(day) && cfg.repeatDays.length <= 1) {
        showToast('At least one repeat day is required', 'warning');
        return;
      }
      const nextDays = cfg.repeatDays.includes(day)
        ? cfg.repeatDays.filter((d) => d !== day)
        : [...cfg.repeatDays, day];
      await mutateManagedConfig(studentId, { repeatDays: nextDays });
    },
    [getStudentConfig, mutateManagedConfig, showToast]
  );

  const toggleManagedUninstallBlock = useCallback(
    async (studentId: string) => {
      const nextVal = !getStudentConfig(studentId).uninstallBlocked;
      await mutateManagedConfig(studentId, { uninstallBlocked: nextVal });
      showToast(
        nextVal ? 'Uninstall Protection enabled' : 'Uninstall Protection disabled',
        nextVal ? 'success' : 'default'
      );
    },
    [getStudentConfig, mutateManagedConfig, showToast]
  );

  const value = useMemo<TrustedControlContextValue>(
    () => ({
      currentUser,
      authorizations,
      profiles,
      studentConfigs,
      incomingLockedAuth,
      incomingPendingAuth,
      latestIncomingAuth,
      managedList,
      incomingRequests,
      outgoingRequests,
      isStudentLocked: Boolean(incomingLockedAuth),
      controllerProfile,
      currentUserConfig,
      lastRevokedInfo,
      loading,
      toast,
      toastOpacity,
      toastTranslateY,
      showToast,
      getStudentProfile,
      getStudentConfig,
      refresh,
      syncOwnAppCatalog,
      searchStudents,
      sendRequest,
      cancelRequest,
      acceptRequest,
      declineRequest,
      revokeControl,
      toggleStudentAppBlock,
      toggleManagedFocusLock,
      toggleManagedSchedule,
      updateManagedDuration,
      updateManagedTime,
      toggleManagedDay,
      toggleManagedUninstallBlock,
    }),
    [
      acceptRequest,
      authorizations,
      cancelRequest,
      controllerProfile,
      currentUser,
      currentUserConfig,
      declineRequest,
      getStudentConfig,
      getStudentProfile,
      incomingLockedAuth,
      incomingPendingAuth,
      incomingRequests,
      lastRevokedInfo,
      latestIncomingAuth,
      loading,
      managedList,
      outgoingRequests,
      profiles,
      refresh,
      revokeControl,
      searchStudents,
      sendRequest,
      showToast,
      studentConfigs,
      syncOwnAppCatalog,
      toast,
      toastOpacity,
      toastTranslateY,
      toggleManagedDay,
      toggleManagedFocusLock,
      toggleManagedSchedule,
      toggleManagedUninstallBlock,
      toggleStudentAppBlock,
      updateManagedDuration,
      updateManagedTime,
    ]
  );

  return <TrustedControlContext.Provider value={value}>{children}</TrustedControlContext.Provider>;
};

export function useOptionalTrustedControl(): TrustedControlContextValue | null {
  return useContext(TrustedControlContext);
}

export function useTrustedControl(): TrustedControlContextValue {
  const ctx = useContext(TrustedControlContext);
  if (!ctx) {
    throw new Error('useTrustedControl must be used within a TrustedControlProvider');
  }
  return ctx;
}

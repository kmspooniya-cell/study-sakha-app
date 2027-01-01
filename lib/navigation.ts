import type { LinkingOptions, NavigatorScreenParams, RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { ExamId } from './types';
import type { FocusSessionSetup } from '../components/FocusSessionSetupModal';
import type { GroupRoomId } from './groupRooms';

type HeaderParams = { headerBrand?: 'SakhaAI' };
type OptionalScreenParams = HeaderParams | undefined;
type LibraryParams = HeaderParams & { exam?: ExamId; subject?: string; category?: string };

export type AppStackParamList = {
  DashboardRoot: OptionalScreenParams;
  Library: LibraryParams | undefined;
  Groups: (HeaderParams & {
    inviteGroupId?: string;
    inviteToken?: string;
    fullScreen?: boolean;
    openGroupRoom?: {
      groupId: string;
      roomId: GroupRoomId;
      focusSession?: {
        sessionId: string;
        subject: string;
        startedAt: string;
        elapsedSeconds: number;
        status: 'focusing' | 'paused' | 'break';
      };
    };
  }) | undefined;
  More: OptionalScreenParams;
  LibraryNotes: LibraryParams | undefined;
  LibraryBooks: LibraryParams | undefined;
  LibraryPYQSets: LibraryParams | undefined;
  LibraryStarred: LibraryParams | undefined;
  LibraryDownloads: LibraryParams | undefined;
  PYQ: (HeaderParams & { exam?: ExamId; subject?: string }) | undefined;
  Tests: OptionalScreenParams;
  TestPlayer: HeaderParams & { testId: string };
  TestResult: HeaderParams & { resultId: string };
  SakhaAI: (HeaderParams & { prompt?: string }) | undefined;
  NoteEditor: (HeaderParams & { resourceId?: string; noteId?: string }) | undefined;
  BookReader: HeaderParams & { resourceId: string };
  CurrentAffairs: OptionalScreenParams;
  Search: OptionalScreenParams;
  Notifications: OptionalScreenParams;
  NotificationSettings: OptionalScreenParams;
  Statistics: OptionalScreenParams;
  TaskPerformance: (HeaderParams & { startDate?: string; endDate?: string }) | undefined;
  StudyPlanner: (HeaderParams & { openPlanId?: string; openDate?: string }) | undefined;
  StudyJournal: OptionalScreenParams;
  Alarm: OptionalScreenParams;
  Boost: OptionalScreenParams;
  FocusCenter: (HeaderParams & {
    focusSession?: FocusSessionSetup;
    roomFocus?: { groupId: string; roomId: GroupRoomId; roomSessionId: string };
  }) | undefined;
  FocusCompletion: {
    session: {
      id: string;
      sessionId: string;
      startedAt: string;
      endedAt: string;
      completedAt?: string;
      focusedSeconds: number;
      actualSeconds?: number;
      plannedSeconds: number | null;
      plannedMinutes?: number;
      mode: 'timer' | 'stopwatch' | 'pomodoro';
      tagType?: 'subject' | 'activity';
      subject?: string;
      activity?: string;
      topic?: string;
      focusQuality?: 'distracted' | 'steady' | 'flow';
      taskId?: string;
      scheduleId?: string;
      scheduleOccurrenceId?: string;
      groupId?: string;
      minutes?: number;
      status: 'completed' | 'saved_early';
    };
    message: string;
    groupSyncWarning?: string;
  };
  FocusLock: (HeaderParams & {
    emergencyPkg?: string;
    showRestriction?: boolean;
    attemptId?: string;
    blockedPackageId?: string;
    blockedAppName?: string;
    openAllowedApps?: boolean;
  }) | undefined;
  TrustedControlHub: (HeaderParams & {
    initialTab?: 'my_controller' | 'people_i_control' | 'requests';
  }) | undefined;
  IncomingRequestDetail: HeaderParams & {
    authId: string;
  };
  ManageStudentDashboard: HeaderParams & {
    studentId: string;
  };
  RevokedSuccess: HeaderParams & {
    studentName: string;
    studentUsername: string;
    revokedAt: string;
  };
  DeviceUsageAnalytics: OptionalScreenParams;
  Profile: OptionalScreenParams;
  Settings: (HeaderParams & { openDetail?: string }) | undefined;
  AppGuide: OptionalScreenParams;
  Admin: OptionalScreenParams;
};

export type AppStackNavigationTarget = NavigatorScreenParams<AppStackParamList>;

export type RootStackParamList = {
  SignIn: undefined;
  SignUp: undefined;
  Dashboard: NavigatorScreenParams<AppStackParamList> | undefined;
};

export type AppNavigationParamList = AppStackParamList & {
  Dashboard: undefined;
};
export type AppStackRouteName = keyof AppStackParamList;
export type AppNavigationRouteName = keyof AppNavigationParamList;

type NavigationTargetFor<RouteName extends keyof AppNavigationParamList> =
  undefined extends AppNavigationParamList[RouteName]
    ? { route: RouteName; params?: Exclude<AppNavigationParamList[RouteName], undefined> }
    : { route: RouteName; params: AppNavigationParamList[RouteName] };

export type AppNavigationTarget = {
  [RouteName in keyof AppNavigationParamList]: NavigationTargetFor<RouteName>;
}[keyof AppNavigationParamList];

export type AppNavigation = NativeStackNavigationProp<AppStackParamList>;
export type AuthNavigation = NativeStackNavigationProp<RootStackParamList>;
export type AppRoute<RouteName extends keyof AppStackParamList> = RouteProp<AppStackParamList, RouteName>;
export type AppHeaderRoute = RouteProp<AppStackParamList, keyof AppStackParamList>;
export type AppLinkingOptions = LinkingOptions<RootStackParamList>;

export function normalizeFocusLockPath(path: string): string {
  return path.replace(/^focus-lock(?=$|[/?#])/, 'focus/lock');
}

const APP_BACK_TARGETS: Partial<Record<AppStackRouteName, AppStackRouteName>> = {
  LibraryNotes: 'Library',
  LibraryBooks: 'Library',
  LibraryPYQSets: 'Library',
  LibraryStarred: 'Library',
  LibraryDownloads: 'Library',
  TestPlayer: 'Tests',
  TestResult: 'Tests',
  TaskPerformance: 'Statistics',
  NotificationSettings: 'Notifications',
  TrustedControlHub: 'FocusLock',
  IncomingRequestDetail: 'TrustedControlHub',
  ManageStudentDashboard: 'TrustedControlHub',
  RevokedSuccess: 'TrustedControlHub',
};

export function shouldHideAppShell(routeName?: string, params?: unknown): boolean {
  if (!routeName) return false;
  if (
    routeName === 'Notifications' ||
    routeName === 'NotificationSettings' ||
    routeName === 'FocusLock' ||
    routeName === 'DeviceUsageAnalytics' ||
    routeName === 'TrustedControlHub' ||
    routeName === 'IncomingRequestDetail' ||
    routeName === 'ManageStudentDashboard' ||
    routeName === 'RevokedSuccess'
  ) {
    return true;
  }
  if (routeName === 'Groups' && params && typeof params === 'object' && 'fullScreen' in params) {
    return Boolean((params as { fullScreen?: boolean }).fullScreen);
  }
  return false;
}

export function getAndroidBackTarget(
  currentRoute: AppStackRouteName,
  previousRoutes: readonly AppStackRouteName[]
): AppStackRouteName | null {
  if (currentRoute === 'DashboardRoot' || currentRoute === 'FocusLock') return null;
  if (currentRoute === 'NoteEditor' || currentRoute === 'BookReader') {
    return previousRoutes.at(-1) ?? 'DashboardRoot';
  }
  return APP_BACK_TARGETS[currentRoute] ?? 'DashboardRoot';
}

export function getNotificationNavigationRoute(response: unknown): 'Notifications' | null {
  if (!response || typeof response !== 'object') return null;
  const notification = (response as { notification?: unknown }).notification;
  if (!notification || typeof notification !== 'object') return null;
  const request = (notification as { request?: unknown }).request;
  if (!request || typeof request !== 'object') return null;
  const content = (request as { content?: unknown }).content;
  if (!content || typeof content !== 'object') return null;
  const data = (content as { data?: unknown }).data;
  if (!data || typeof data !== 'object') return null;
  const route = (data as { route?: unknown }).route;
  if (route === 'Notifications') return 'Notifications';
  const hasKnownPayload =
    typeof (data as { plannerItemId?: unknown }).plannerItemId === 'string' ||
    typeof (data as { taskId?: unknown }).taskId === 'string' ||
    typeof (data as { groupId?: unknown }).groupId === 'string' ||
    typeof (data as { testId?: unknown }).testId === 'string' ||
    typeof (data as { resultId?: unknown }).resultId === 'string' ||
    typeof (data as { kind?: unknown }).kind === 'string';
  return hasKnownPayload ? 'Notifications' : null;
}

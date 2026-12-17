import type { BitmojiId, GroupIconType } from '../groups/types/groupCreator';

export type UserRole = 'leader' | 'member';

export type StudiconId = 'desk' | 'owl' | 'reader' | 'timer' | 'books';

export type SkinId = 'sakura' | 'alpine' | 'mint' | 'indigo' | 'sand';

export type JoinMethod = 'instant' | 'approval';

export type SlowModeOption = 'off' | '30s' | '2m' | '5m';

export interface GroupProfile {
  nickname: string;
  statusMessage: string;
  studicon: StudiconId;
  skin: SkinId;
}

export interface NotificationSettings {
  focusShield: boolean;
  dailyReminder: boolean;
  reminderTime: string;
  leaderNudges: boolean;
  chatMessages: boolean;
  challengeUpdates: boolean;
  memberJoins: boolean;
}

export interface GroupChallenge {
  id: string;
  title: string;
  targetHours: number;
  currentHours: number;
  durationDays: number;
  participants: number;
  joined: boolean;
}

export interface LegacyMission {
  id: string;
  title: string;
  description: string;
  progress: number; // 0 to 100
  rewardBadge: string;
}

export interface JoinRequestItem {
  id: string;
  userId?: string;
  name: string;
  targetExam: string;
  avgDailyHours: number;
  note: string;
  requestedAt: string;
}

export interface GroupMember {
  id: string;
  userId?: string;
  name: string;
  role: 'leader' | 'co-leader' | 'member';
  backendRole?: 'Owner' | 'Admin' | 'Moderator' | 'Mentor' | 'Member';
  status: string;
  studicon: StudiconId;
  todayHours: number;
  isOnline: boolean;
}

export interface NicknameRules {
  enabled: boolean;
  prefix: string;
  minLength: number;
  requireTargetYear: boolean;
}

export interface GroupState {
  id: string;
  name: string;
  initials: string;
  leaderName: string;
  ownerId?: string | null;
  privacy?: 'Public' | 'Private';
  accentHex?: string;
  iconType?: GroupIconType;
  bitmojiId?: BitmojiId | null;
  auraIndex?: number;
  imageUri?: string | null;
  introduction: string;
  rules: string[];
  tags: string[];
  category: string;
  dailyGoalHours: number;
  capacity: number;
  joinMethod: JoinMethod;
  nicknameRules: NicknameRules;
  isPasswordProtected: boolean;
  password: string;
  groupChatEnabled: boolean;
  slowMode: SlowModeOption;
  muteChatInFocusHours: boolean;
  showAddedTime: boolean;
  lastPromotedText: string;
  lastNudgedText: string;
  inviteCode: string;
  challenges: GroupChallenge[];
  missions: LegacyMission[];
  joinRequests: JoinRequestItem[];
  members: GroupMember[];
  memberCount: number;
  notifications: NotificationSettings;
  profile: GroupProfile;
}

export type GroupStackParamList = {
  GroupSettings: undefined;
  ProfileSettings: undefined;
  NotificationSettings: undefined;
  GroupChallenge: undefined;
  LegacyMissions: undefined;
  ChangeGroupName: undefined;
  ChangeGroupIcon: undefined;
  GroupIntroRules: undefined;
  ChangeCategory: undefined;
  ChangeDailyGoal: undefined;
  ChangeCapacity: undefined;
  JoinMethod: undefined;
  NicknameRules: undefined;
  ChangePassword: undefined;
  JoinRequests: undefined;
  ManageMembers: undefined;
  NudgeEveryone: undefined;
  GroupChatSetting: undefined;
  ShowAddedTime: undefined;
  PromoteGroup: undefined;
  DangerZone: undefined;
};

export type GroupSettingsRouteName = keyof GroupStackParamList;

export interface GroupSettingsNavigation {
  navigate: (screen: GroupSettingsRouteName) => void;
  goBack: () => void;
  popToTop: () => void;
}

export interface GroupSettingsScreenProps {
  navigation: GroupSettingsNavigation;
}

export interface SourceGroupDescriptor {
  id: string;
  name: string;
  shortName: string;
  description: string;
  exam: string;
  subject: string;
  category?: string;
  privacy: 'Public' | 'Private';
  joinMethod: 'Open Join' | 'Password Protected' | 'Answer-based Entry' | 'Leader Approval';
  hasPassword?: boolean;
  membersCount?: number;
  memberLimit?: number;
  dailyTargetHours?: number;
  joined: boolean;
  ownerId?: string | null;
  memberRole?: string | null;
  accentHex: string;
  iconType?: GroupIconType;
  bitmojiId?: BitmojiId | null;
  auraIndex?: number;
  imageUri?: string | null;
}

export interface PersistedGroupSettingsData {
  iconType?: GroupIconType;
  bitmojiId?: BitmojiId | null;
  auraIndex?: number;
  imageUri?: string | null;
  accentHex?: string;
  category?: string;
  dailyGoalHours?: number;
  capacity?: number;
  introduction?: string;
  rules?: string[];
  tags?: string[];
  nicknameRules?: NicknameRules;
  isPasswordProtected?: boolean;
  password?: string;
  groupChatEnabled?: boolean;
  slowMode?: SlowModeOption;
  muteChatInFocusHours?: boolean;
  showAddedTime?: boolean;
  lastPromotedText?: string;
  lastNudgedText?: string;
  challenges?: GroupChallenge[];
  missions?: LegacyMission[];
  notifications?: NotificationSettings;
  profile?: GroupProfile;
}

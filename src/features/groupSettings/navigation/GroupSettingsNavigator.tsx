import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import {
  GroupMetaPatch,
  GroupSettingsProvider,
  useGroupSettings,
} from '../context/GroupSettingsContext';
import { ToastBanner } from '../components/SettingsUI';
import {
  GroupSettingsNavigation,
  GroupSettingsRouteName,
  SourceGroupDescriptor,
} from '../types';
import { GroupSettingsScreen } from '../screens/GroupSettingsScreen';
import { ProfileSettingsScreen } from '../screens/ProfileSettingsScreen';
import { NotificationSettingsScreen } from '../screens/NotificationSettingsScreen';
import {
  GroupChallengeScreen,
  LegacyMissionsScreen,
} from '../screens/ChallengesMissionsScreens';
import {
  ChangeCapacityScreen,
  ChangeCategoryScreen,
  ChangeDailyGoalScreen,
  ChangeGroupIconScreen,
  ChangeGroupNameScreen,
  ChangePasswordScreen,
  GroupIntroRulesScreen,
  JoinMethodScreen,
  NicknameRulesScreen,
} from '../screens/LeaderConfigScreens';
import {
  DangerZoneScreen,
  GroupChatSettingScreen,
  JoinRequestsScreen,
  ManageMembersScreen,
  NudgeEveryoneScreen,
  PromoteGroupScreen,
  ShowAddedTimeScreen,
} from '../screens/CommunityModerationScreens';

export const LEADER_ONLY_ROUTES: ReadonlySet<GroupSettingsRouteName> = new Set<GroupSettingsRouteName>([
  'ChangeGroupName',
  'ChangeGroupIcon',
  'ChangeCategory',
  'ChangeDailyGoal',
  'ChangeCapacity',
  'JoinMethod',
  'NicknameRules',
  'ChangePassword',
  'JoinRequests',
  'ManageMembers',
  'NudgeEveryone',
  'GroupChatSetting',
  'PromoteGroup',
]);

interface GroupSettingsStackViewProps {
  onCloseToDetail: () => void;
  onExitToMain: () => void;
  registerHardwareBack?: (handler: (() => boolean) | null) => void;
}

const GroupSettingsStackView: React.FC<GroupSettingsStackViewProps> = ({
  onCloseToDetail,
  onExitToMain,
  registerHardwareBack,
}) => {
  const { isLeader, showToast } = useGroupSettings();
  const [stack, setStack] = useState<GroupSettingsRouteName[]>(['GroupSettings']);

  const currentScreen = stack[stack.length - 1] ?? 'GroupSettings';

  const goBack = useCallback(() => {
    setStack((prev) => {
      if (prev.length > 1) {
        return prev.slice(0, -1);
      }
      onCloseToDetail();
      return prev;
    });
  }, [onCloseToDetail]);

  const navigate = useCallback(
    (screen: GroupSettingsRouteName) => {
      if (LEADER_ONLY_ROUTES.has(screen) && !isLeader) {
        showToast('Only a group leader can access this setting.');
        return;
      }
      setStack((prev) => (prev[prev.length - 1] === screen ? prev : [...prev, screen]));
    },
    [isLeader, showToast]
  );

  const popToTop = useCallback(() => {
    setStack(['GroupSettings']);
    onExitToMain();
  }, [onExitToMain]);

  useEffect(() => {
    if (!registerHardwareBack) return;
    registerHardwareBack(() => {
      if (stack.length > 1) {
        setStack((prev) => (prev.length > 1 ? prev.slice(0, -1) : prev));
        return true;
      }
      onCloseToDetail();
      return true;
    });
    return () => {
      registerHardwareBack(null);
    };
  }, [onCloseToDetail, registerHardwareBack, stack.length]);

  const navigation = useMemo<GroupSettingsNavigation>(
    () => ({ navigate, goBack, popToTop }),
    [goBack, navigate, popToTop]
  );

  const renderScreen = () => {
    switch (currentScreen) {
      case 'ProfileSettings':
        return <ProfileSettingsScreen navigation={navigation} />;
      case 'NotificationSettings':
        return <NotificationSettingsScreen navigation={navigation} />;
      case 'GroupChallenge':
        return <GroupChallengeScreen navigation={navigation} />;
      case 'LegacyMissions':
        return <LegacyMissionsScreen navigation={navigation} />;
      case 'ChangeGroupName':
        return <ChangeGroupNameScreen navigation={navigation} />;
      case 'ChangeGroupIcon':
        return <ChangeGroupIconScreen navigation={navigation} />;
      case 'GroupIntroRules':
        return <GroupIntroRulesScreen navigation={navigation} />;
      case 'ChangeCategory':
        return <ChangeCategoryScreen navigation={navigation} />;
      case 'ChangeDailyGoal':
        return <ChangeDailyGoalScreen navigation={navigation} />;
      case 'ChangeCapacity':
        return <ChangeCapacityScreen navigation={navigation} />;
      case 'JoinMethod':
        return <JoinMethodScreen navigation={navigation} />;
      case 'NicknameRules':
        return <NicknameRulesScreen navigation={navigation} />;
      case 'ChangePassword':
        return <ChangePasswordScreen navigation={navigation} />;
      case 'JoinRequests':
        return <JoinRequestsScreen navigation={navigation} />;
      case 'ManageMembers':
        return <ManageMembersScreen navigation={navigation} />;
      case 'NudgeEveryone':
        return <NudgeEveryoneScreen navigation={navigation} />;
      case 'GroupChatSetting':
        return <GroupChatSettingScreen navigation={navigation} />;
      case 'ShowAddedTime':
        return <ShowAddedTimeScreen navigation={navigation} />;
      case 'PromoteGroup':
        return <PromoteGroupScreen navigation={navigation} />;
      case 'DangerZone':
        return <DangerZoneScreen navigation={navigation} />;
      case 'GroupSettings':
      default:
        return <GroupSettingsScreen navigation={navigation} />;
    }
  };

  return (
    <View style={{ flex: 1, minHeight: 0 }}>
      {renderScreen()}
      <ToastBanner />
    </View>
  );
};

export interface GroupSettingsHostProps {
  userId: string;
  userName: string;
  sourceGroup: SourceGroupDescriptor;
  onCloseToDetail: () => void;
  onExitToMain: () => void;
  onOpenInvite: () => void;
  onApplyGroupPatch: (groupId: string, patch: GroupMetaPatch) => void;
  onDisbandGroup: (groupId: string) => Promise<void>;
  onLeaveGroup: (groupId: string) => Promise<void>;
  onSendNudgeMessage?: (groupId: string, text: string) => Promise<void>;
  registerHardwareBack?: (handler: (() => boolean) | null) => void;
}

export const GroupSettingsHost: React.FC<GroupSettingsHostProps> = ({
  userId,
  userName,
  sourceGroup,
  onCloseToDetail,
  onExitToMain,
  onOpenInvite,
  onApplyGroupPatch,
  onDisbandGroup,
  onLeaveGroup,
  onSendNudgeMessage,
  registerHardwareBack,
}) => {
  return (
    <GroupSettingsProvider
      key={`${userId}:${sourceGroup.id}`}
      userId={userId}
      userName={userName}
      sourceGroup={sourceGroup}
      onOpenInvite={onOpenInvite}
      onApplyGroupPatch={onApplyGroupPatch}
      onDisbandGroup={onDisbandGroup}
      onLeaveGroup={onLeaveGroup}
      onSendNudgeMessage={onSendNudgeMessage}
    >
      <GroupSettingsStackView
        onCloseToDetail={onCloseToDetail}
        onExitToMain={onExitToMain}
        registerHardwareBack={registerHardwareBack}
      />
    </GroupSettingsProvider>
  );
};

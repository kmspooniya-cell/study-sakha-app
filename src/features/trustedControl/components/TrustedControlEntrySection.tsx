import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { STATE_META } from '../constants';
import { styles } from '../styles';
import { cardShadow, useTrustedControlTheme } from '../theme';
import type { AuthorizationRecord, BadgeTone, Student } from '../types';
import { AppIcon } from './AppIcon';
import { Badge, IconBox } from './Primitives';

export interface TrustedControlEntrySectionProps {
  incomingLockedAuth: AuthorizationRecord | null;
  incomingPendingAuth: AuthorizationRecord | null;
  incomingRequestsCount: number;
  managedCount: number;
  controllerProfile: Student | null;
  onPress: () => void;
}

export const TrustedControlEntrySection: React.FC<TrustedControlEntrySectionProps> = ({
  incomingLockedAuth,
  incomingPendingAuth,
  incomingRequestsCount,
  managedCount,
  controllerProfile,
  onPress,
}) => {
  const theme = useTrustedControlTheme();
  const locked = !!incomingLockedAuth;

  let tcBadgeLabel = 'Not Configured';
  let tcBadgeTone: BadgeTone = 'muted';
  let tcSubline = '';

  if (incomingLockedAuth) {
    const meta = STATE_META[incomingLockedAuth.status] || STATE_META.ACTIVE;
    tcBadgeLabel = meta.label;
    tcBadgeTone = meta.tone;
    tcSubline = controllerProfile
      ? `Managed by ${controllerProfile.name}`
      : 'Managed by Controller';
  } else if (incomingPendingAuth) {
    tcBadgeLabel = 'Pending';
    tcBadgeTone = 'warning';
    tcSubline = controllerProfile
      ? `Waiting for ${controllerProfile.shortName}`
      : 'Request pending';
  } else if (incomingRequestsCount > 0) {
    tcBadgeLabel = `${incomingRequestsCount} Request${incomingRequestsCount > 1 ? 's' : ''}`;
    tcBadgeTone = 'warning';
  } else if (managedCount > 0) {
    tcBadgeLabel = `Managing ${managedCount}`;
    tcBadgeTone = 'secondary';
  }

  return (
    <View>
      <View style={styles.sectionHead}>
        <Text style={[styles.tEyebrow, { color: theme.textMuted }]}>
          Trusted Control
        </Text>
      </View>

      <TouchableOpacity
        activeOpacity={0.86}
        onPress={onPress}
        testID="trusted-control-entry-card"
        style={[
          styles.flCard,
          cardShadow(theme),
          styles.flCardRow,
          {
            backgroundColor: theme.surface,
            borderColor: locked ? theme.primaryBorderLock : theme.border,
          },
        ]}
      >
        <View style={[styles.rowGap12, styles.flex1]}>
          <IconBox
            theme={theme}
            tone={locked ? 'primary' : managedCount > 0 ? 'secondary' : 'primary'}
            icon={locked ? 'shieldLock' : 'shieldCheck'}
          />
          <View style={styles.flex1}>
            <View style={styles.wrapRow}>
              <Text style={[styles.tCardTitle, { color: theme.textPrimary }]}>
                Trusted Control
              </Text>
              <Badge theme={theme} tone={tcBadgeTone} label={tcBadgeLabel} small />
            </View>
            {!!tcSubline && (
              <Text
                style={[styles.tCaption, { color: theme.textMuted, marginTop: 2 }]}
                numberOfLines={1}
              >
                {tcSubline}
              </Text>
            )}
          </View>
        </View>
        <AppIcon name="chevronRight" size={16} color={theme.textMuted} />
      </TouchableOpacity>
    </View>
  );
};

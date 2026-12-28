import React from 'react';
import { SafeAreaView, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { AppNavigation, AppRoute } from '../../../../lib/navigation';
import { AppIcon } from '../components/AppIcon';
import {
  ActionButton,
  MetaStrip,
  ScreenAnimatedView,
} from '../components/Primitives';
import { formatDateTime } from '../constants';
import { styles } from '../styles';
import { cardShadow, getToneColors, useTrustedControlTheme } from '../theme';

export const RevokedSuccessScreen: React.FC = () => {
  const theme = useTrustedControlTheme();
  const navigation = useNavigation<AppNavigation>();
  const route = useRoute<AppRoute<'RevokedSuccess'>>();
  const { studentName, revokedAt } = route.params;
  const successColors = getToneColors(theme, 'success');

  return (
    <SafeAreaView style={[styles.safeRoot, { backgroundColor: theme.bg }]}>
      <View
        style={[
          styles.appHeader,
          { backgroundColor: theme.surface, borderBottomColor: theme.border },
        ]}
      >
        <View style={[styles.rowGap10, styles.flex1]}>
          <TouchableOpacity
            onPress={() =>
              navigation.navigate('TrustedControlHub', { initialTab: 'people_i_control' })
            }
            style={[styles.headerSquareBtn, { backgroundColor: theme.surfaceMuted }]}
            accessibilityLabel="Back"
          >
            <AppIcon name="arrowLeft" size={16} color={theme.textPrimary} />
          </TouchableOpacity>
          <View style={styles.flex1}>
            <Text style={[styles.tScreenTitle, { color: theme.textPrimary }]} numberOfLines={1}>
              Control Returned
            </Text>
          </View>
        </View>
      </View>

      <ScrollView style={styles.flex1} showsVerticalScrollIndicator={false}>
        <ScreenAnimatedView animKey="revoked_ok" style={styles.screenStack}>
          <View
            style={[
              styles.card,
              cardShadow(theme),
              {
                backgroundColor: theme.surface,
                borderColor: theme.border,
                padding: 18,
                gap: 16,
                alignItems: 'center',
              },
            ]}
          >
            <View style={[styles.successCircleLg, { backgroundColor: successColors.bg }]}>
              <AppIcon name="checkCircle" size={28} color={successColors.fg} />
            </View>

            <View style={{ alignItems: 'center' }}>
              <Text style={[styles.tScreenTitle, { color: theme.textPrimary }]}>
                Control Returned
              </Text>
              <Text
                style={[
                  styles.tSecondary,
                  {
                    color: theme.textSecondary,
                    textAlign: 'center',
                    marginTop: 6,
                    lineHeight: 19,
                  },
                ]}
              >
                <Text style={styles.bold}>{studentName}</Text> has regained full management
                access to their Focus Lock settings and Block List.
              </Text>
            </View>

            <View style={{ width: '100%' }}>
              <MetaStrip
                theme={theme}
                leftLabel="Status"
                leftValue="Revoked"
                rightLabel="Recorded At"
                rightValue={formatDateTime(revokedAt)}
              />
            </View>

            <ActionButton
              theme={theme}
              variant="primary"
              label="Back to Trusted Control"
              fullWidth
              onPress={() =>
                navigation.navigate('TrustedControlHub', { initialTab: 'people_i_control' })
              }
            />
          </View>
        </ScreenAnimatedView>
      </ScrollView>
    </SafeAreaView>
  );
};

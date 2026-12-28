import React, { useCallback, useState } from 'react';
import { SafeAreaView, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { AppNavigation, AppRoute } from '../../../../lib/navigation';
import { AppIcon } from '../components/AppIcon';
import { AcceptControlDialog, DeclineRequestDialog } from '../components/Modals';
import {
  ActionButton,
  Avatar,
  Badge,
  ScreenAnimatedView,
  ToastOverlay,
} from '../components/Primitives';
import { MAX_MANAGED_STUDENTS, formatDateTime } from '../constants';
import { styles } from '../styles';
import { cardShadow, useTrustedControlTheme } from '../theme';
import { useTrustedControl } from '../TrustedControlContext';

export const IncomingRequestDetailScreen: React.FC = () => {
  const theme = useTrustedControlTheme();
  const navigation = useNavigation<AppNavigation>();
  const route = useRoute<AppRoute<'IncomingRequestDetail'>>();
  const { authId } = route.params;

  const {
    incomingRequests,
    managedList,
    toast,
    toastOpacity,
    toastTranslateY,
    showToast,
    getStudentProfile,
    acceptRequest,
    declineRequest,
  } = useTrustedControl();

  const [showAcceptDialog, setShowAcceptDialog] = useState(false);
  const [showDeclineDialog, setShowDeclineDialog] = useState(false);

  const req = incomingRequests.find((a) => a.authorization_id === authId) || null;
  const stu = req ? getStudentProfile(req.student_user_id) : null;

  const handleAccept = useCallback(async () => {
    if (!req) return;
    setShowAcceptDialog(false);
    const studentId = await acceptRequest(req.authorization_id);
    if (studentId) {
      navigation.replace('ManageStudentDashboard', { studentId });
    }
  }, [acceptRequest, navigation, req]);

  const handleDecline = useCallback(async () => {
    if (!req) return;
    setShowDeclineDialog(false);
    await declineRequest(req.authorization_id);
    navigation.goBack();
  }, [declineRequest, navigation, req]);

  const responsibilities = [
    `Manage ${stu ? stu.shortName : 'the student'}'s blocked application list`,
    'Permanently protect selected applications from removal',
    'Configure Focus Lock schedules and blocking policies',
    'Retain exclusive authority to revoke Trusted Control',
  ];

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
            onPress={() => navigation.goBack()}
            style={[styles.headerSquareBtn, { backgroundColor: theme.surfaceMuted }]}
            accessibilityLabel="Back"
          >
            <AppIcon name="arrowLeft" size={16} color={theme.textPrimary} />
          </TouchableOpacity>
          <View style={styles.flex1}>
            <Text style={[styles.tScreenTitle, { color: theme.textPrimary }]} numberOfLines={1}>
              Control Request
            </Text>
          </View>
        </View>
      </View>

      <ScrollView style={styles.flex1} showsVerticalScrollIndicator={false}>
        {!req ? (
          <View style={styles.screenStack}>
            <View
              style={[
                styles.card,
                cardShadow(theme),
                styles.cardBody,
                {
                  backgroundColor: theme.surface,
                  borderColor: theme.border,
                  gap: 12,
                },
              ]}
            >
              <Text style={[styles.tCardTitle, { color: theme.textPrimary }]}>
                Request no longer pending
              </Text>
              <ActionButton
                theme={theme}
                variant="secondary"
                size="md"
                label="Back to Requests"
                onPress={() => navigation.goBack()}
              />
            </View>
          </View>
        ) : (
          <ScreenAnimatedView animKey={`req_${req.authorization_id}`} style={styles.screenStack}>
            <View
              style={[
                styles.card,
                cardShadow(theme),
                styles.cardBody,
                {
                  backgroundColor: theme.surface,
                  borderColor: theme.border,
                  gap: 12,
                },
              ]}
            >
              <View style={styles.rowBetween}>
                <Badge theme={theme} tone="warning" label="Incoming Request" />
                <Text style={[styles.tCaption, styles.tabular, { color: theme.textMuted }]}>
                  {formatDateTime(req.requested_at)}
                </Text>
              </View>
              <View style={styles.rowGap12}>
                <Avatar student={stu} size="lg" />
                <View style={styles.flex1}>
                  <Text style={[styles.tSection, { color: theme.textPrimary }]} numberOfLines={1}>
                    {stu ? stu.name : 'Student'}
                  </Text>
                  <Text
                    style={[styles.tSecondary, { color: theme.textSecondary, marginTop: 2 }]}
                    numberOfLines={1}
                  >
                    {stu ? stu.username : ''}
                  </Text>
                </View>
              </View>
            </View>

            <View>
              <View style={styles.sectionHead}>
                <Text style={[styles.tEyebrow, { color: theme.textMuted }]}>
                  Requested Responsibilities
                </Text>
              </View>
              <View
                style={[
                  styles.listGroup,
                  cardShadow(theme),
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                {responsibilities.map((item, idx) => (
                  <View
                    key={item}
                    style={[
                      styles.compactListRow,
                      idx > 0 && { borderTopWidth: 1, borderTopColor: theme.divider },
                    ]}
                  >
                    <AppIcon name="checkCircle" size={16} color={theme.secondary} />
                    <Text style={[styles.tBody, styles.flex1, { color: theme.textPrimary }]}>
                      {item}
                    </Text>
                  </View>
                ))}
              </View>
            </View>

            <View style={styles.twoColRow}>
              <View style={styles.flex1}>
                <ActionButton
                  theme={theme}
                  variant="secondary"
                  label="Decline"
                  fullWidth
                  onPress={() => setShowDeclineDialog(true)}
                />
              </View>
              <View style={styles.flex1}>
                <ActionButton
                  theme={theme}
                  variant="teal"
                  label="Accept Control"
                  fullWidth
                  onPress={() => {
                    if (managedList.length >= MAX_MANAGED_STUDENTS) {
                      showToast(
                        `Maximum limit of ${MAX_MANAGED_STUDENTS} managed students reached`,
                        'warning'
                      );
                      return;
                    }
                    setShowAcceptDialog(true);
                  }}
                />
              </View>
            </View>
          </ScreenAnimatedView>
        )}
      </ScrollView>

      <AcceptControlDialog
        visible={showAcceptDialog}
        theme={theme}
        student={stu}
        authId={req?.authorization_id || null}
        onClose={() => setShowAcceptDialog(false)}
        onConfirm={() => void handleAccept()}
      />

      <DeclineRequestDialog
        visible={showDeclineDialog}
        theme={theme}
        student={stu}
        authId={req?.authorization_id || null}
        onClose={() => setShowDeclineDialog(false)}
        onConfirm={() => void handleDecline()}
      />

      <ToastOverlay
        theme={theme}
        toast={toast}
        opacity={toastOpacity}
        translateY={toastTranslateY}
      />
    </SafeAreaView>
  );
};

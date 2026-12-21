import React, { useContext, useState } from 'react';
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import {
  ArrowLeftIcon,
  BellIcon,
  ChevronRightIcon,
  ChevronsUpDownIcon,
  ClockIcon,
  GraduationCapIcon,
} from './PlannerIcons';
import {
  PlannerSubject,
  PlannerTimeframe,
  ReminderOption,
} from '../plannerSettings.types';
import { CreateTimeframeView } from './CreateTimeframeView';
import { ReminderVerticalPopup } from './ReminderVerticalPopup';
import { SubjectPreferenceView } from './SubjectPreferenceView';

export type PlannerSettingsSubScreen = 'menu' | 'subjects' | 'timeframes';

interface PlannerSettingsViewProps {
  activeSubScreen: PlannerSettingsSubScreen;
  onChangeSubScreen: (next: PlannerSettingsSubScreen) => void;
  openedFromPopup: boolean;
  onClose: () => void;
  subjects: PlannerSubject[];
  onAddSubject: (name: string, color: string) => void;
  onDeleteSubject: (subject: PlannerSubject) => void;
  timeframes: PlannerTimeframe[];
  onCreateTimeframe: (tf: Omit<PlannerTimeframe, 'id'>) => void;
  onUpdateTimeframe: (tf: PlannerTimeframe) => void;
  onDeleteTimeframe: (id: string) => void;
  defaultReminder: ReminderOption;
  onChangeDefaultReminder: (reminder: ReminderOption) => void;
  isDark?: boolean;
}

export const PlannerSettingsView: React.FC<PlannerSettingsViewProps> = ({
  activeSubScreen,
  onChangeSubScreen,
  openedFromPopup,
  onClose,
  subjects,
  onAddSubject,
  onDeleteSubject,
  timeframes,
  onCreateTimeframe,
  onUpdateTimeframe,
  onDeleteTimeframe,
  defaultReminder,
  onChangeDefaultReminder,
  isDark = false,
}) => {
  const insets = useContext(SafeAreaInsetsContext) ?? { top: 0, bottom: 0, left: 0, right: 0 };
  const [reminderPopupVisible, setReminderPopupVisible] = useState(false);

  const headerTitle =
    activeSubScreen === 'subjects'
      ? 'Subject Preference'
      : activeSubScreen === 'timeframes'
        ? 'Create Timeframe'
        : 'Planner Settings';

  const handleBack = () => {
    if (openedFromPopup) {
      onClose();
      return;
    }
    if (activeSubScreen !== 'menu') {
      onChangeSubScreen('menu');
      return;
    }
    onClose();
  };

  const screenBg = isDark ? '#020617' : '#F8FAFC';
  const headerBg = isDark ? '#0F172A' : '#FFFFFF';
  const headerBorder = isDark ? '#1E293B' : '#E5E7EB';
  const cardBg = isDark ? '#0F172A' : '#FFFFFF';
  const cardBorder = isDark ? '#1E293B' : '#E5E7EB';
  const dividerColor = isDark ? '#1E293B' : '#F1F5F9';
  const textPrimary = isDark ? '#F8FAFC' : '#111827';
  const textSecondary = isDark ? '#94A3B8' : '#64748B';
  const iconBoxBg = isDark ? '#1E293B' : '#F3F5F9';
  const iconColor = isDark ? '#E2E8F0' : '#1E293B';
  const backBtnBg = isDark ? '#1E293B' : '#F3F5F9';
  const doneBg = isDark ? '#FFFFFF' : '#18181B';
  const doneText = isDark ? '#18181B' : '#FFFFFF';

  const subjectSubtitle = `${subjects.length} ${subjects.length === 1 ? 'subject' : 'subjects'}`;
  const timeframeSubtitle = `${timeframes.length} ${timeframes.length === 1 ? 'readymade slot' : 'readymade slots'}`;

  return (
    <View style={[styles.container, { backgroundColor: screenBg, paddingBottom: insets.bottom }]}>
      {/* Header: Back arrow + Title ONLY + optional Done pill */}
      <View
        style={[
          styles.header,
          {
            paddingTop: Math.max(12, insets.top + 8),
            backgroundColor: headerBg,
            borderBottomColor: headerBorder,
          },
        ]}
      >
        <View style={styles.headerLeft}>
          <TouchableOpacity
            activeOpacity={0.75}
            onPress={handleBack}
            accessibilityRole="button"
            accessibilityLabel="Back"
            style={[styles.backBtn, { backgroundColor: backBtnBg }]}
          >
            <ArrowLeftIcon size={20} color={textPrimary} strokeWidth={2} />
          </TouchableOpacity>
          <Text numberOfLines={1} accessibilityRole="header" style={[styles.headerTitle, { color: textPrimary }]}>
            {headerTitle}
          </Text>
        </View>

        {openedFromPopup && (
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Done"
            style={[styles.donePill, { backgroundColor: doneBg }]}
          >
            <Text style={[styles.donePillText, { color: doneText }]}>Done</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Body */}
      {activeSubScreen === 'menu' && (
        <View style={styles.menuBody}>
          <View style={[styles.menuCard, { backgroundColor: cardBg, borderColor: cardBorder }]}>
            {/* Row 1: Subject Preference */}
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() => onChangeSubScreen('subjects')}
              accessibilityRole="button"
              style={styles.menuRow}
            >
              <View style={[styles.rowIconBox, { backgroundColor: iconBoxBg }]}>
                <GraduationCapIcon size={19} color={iconColor} strokeWidth={2} />
              </View>
              <View style={styles.rowTextBlock}>
                <Text style={[styles.rowTitle, { color: textPrimary }]}>Subject Preference</Text>
                <Text style={[styles.rowSubtitle, { color: textSecondary }]}>{subjectSubtitle}</Text>
              </View>
              <ChevronRightIcon size={18} color="#94A3B8" strokeWidth={2} />
            </TouchableOpacity>

            <View style={[styles.hairlineDivider, { backgroundColor: dividerColor }]} />

            {/* Row 2: Create Timeframe */}
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() => onChangeSubScreen('timeframes')}
              accessibilityRole="button"
              style={styles.menuRow}
            >
              <View style={[styles.rowIconBox, { backgroundColor: iconBoxBg }]}>
                <ClockIcon size={19} color={iconColor} strokeWidth={2} />
              </View>
              <View style={styles.rowTextBlock}>
                <Text style={[styles.rowTitle, { color: textPrimary }]}>Create Timeframe</Text>
                <Text style={[styles.rowSubtitle, { color: textSecondary }]}>{timeframeSubtitle}</Text>
              </View>
              <ChevronRightIcon size={18} color="#94A3B8" strokeWidth={2} />
            </TouchableOpacity>

            <View style={[styles.hairlineDivider, { backgroundColor: dividerColor }]} />

            {/* Row 3: Reminder */}
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() => setReminderPopupVisible(true)}
              accessibilityRole="button"
              style={styles.menuRow}
            >
              <View style={[styles.rowIconBox, { backgroundColor: iconBoxBg }]}>
                <BellIcon size={19} color={iconColor} strokeWidth={2} />
              </View>
              <View style={styles.rowTextBlock}>
                <Text style={[styles.rowTitle, { color: textPrimary }]}>Reminder</Text>
                <Text style={[styles.rowSubtitle, { color: textSecondary }]}>{defaultReminder}</Text>
              </View>
              <ChevronsUpDownIcon size={18} color="#94A3B8" strokeWidth={2} />
            </TouchableOpacity>
          </View>
        </View>
      )}

      {activeSubScreen === 'subjects' && (
        <SubjectPreferenceView
          subjects={subjects}
          onAddSubject={onAddSubject}
          onDeleteSubject={onDeleteSubject}
          isDark={isDark}
        />
      )}

      {activeSubScreen === 'timeframes' && (
        <CreateTimeframeView
          timeframes={timeframes}
          onCreateTimeframe={onCreateTimeframe}
          onUpdateTimeframe={onUpdateTimeframe}
          onDeleteTimeframe={onDeleteTimeframe}
          isDark={isDark}
        />
      )}

      <ReminderVerticalPopup
        visible={reminderPopupVisible}
        selectedOption={defaultReminder}
        onSelect={onChangeDefaultReminder}
        onClose={() => setReminderPopupVisible(false)}
        isDark={isDark}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    gap: 12,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
    minWidth: 0,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#111827',
    flexShrink: 1,
  },
  donePill: {
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#18181B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  donePillText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  menuBody: {
    padding: 16,
  },
  menuCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    overflow: 'hidden',
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 15,
    gap: 12,
  },
  rowIconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#F3F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTextBlock: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#111827',
  },
  rowSubtitle: {
    fontSize: 12.5,
    fontWeight: '500',
    color: '#64748B',
  },
  hairlineDivider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginHorizontal: 16,
  },
});

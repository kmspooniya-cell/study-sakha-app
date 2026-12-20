import React from 'react';
import {
  StyleProp,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
  ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useGroupColors } from '../theme';
import { useGroupSettings } from '../context/GroupSettingsContext';

export const SectionTitle: React.FC<{ title: string; rightText?: string }> = ({
  title,
  rightText,
}) => {
  const c = useGroupColors();
  return (
    <View style={styles.sectionHeader}>
      <Text style={[styles.sectionTitle, { color: c.muted }]}>{title}</Text>
      {rightText ? (
        <Text style={[styles.sectionRight, { color: c.primary }]}>{rightText}</Text>
      ) : null}
    </View>
  );
};

export const SettingsCard: React.FC<{ children: React.ReactNode; style?: StyleProp<ViewStyle> }> = ({
  children,
  style,
}) => {
  const c = useGroupColors();
  return (
    <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }, style]}>
      {children}
    </View>
  );
};

interface SettingsRowProps {
  label: string;
  subtitle?: string;
  value?: string;
  rightAccessory?: React.ReactNode;
  icon?: keyof typeof Ionicons.glyphMap;
  iconBg?: string;
  iconColor?: string;
  onPress?: () => void;
  showChevron?: boolean;
  isDanger?: boolean;
  badgeCount?: number;
  isLast?: boolean;
  testID?: string;
}

export const SettingsRow: React.FC<SettingsRowProps> = ({
  label,
  subtitle,
  value,
  rightAccessory,
  icon,
  iconBg,
  iconColor,
  onPress,
  showChevron = true,
  isDanger = false,
  badgeCount,
  isLast = false,
  testID,
}) => {
  const c = useGroupColors();
  const resolvedIconBg = iconBg ?? c.surfaceMuted;
  const resolvedIconColor = iconColor ?? c.ink;

  const content = (
    <>
      <View style={styles.rowLeft}>
        {icon ? (
          <View
            style={[
              styles.iconWrap,
              { backgroundColor: isDanger ? c.dangerSoft : resolvedIconBg },
            ]}
          >
            <Ionicons
              name={icon}
              size={18}
              color={isDanger ? c.danger : resolvedIconColor}
            />
          </View>
        ) : null}
        <View style={styles.rowTextWrap}>
          <Text
            style={[styles.rowLabel, { color: isDanger ? c.danger : c.ink }]}
            numberOfLines={1}
            ellipsizeMode="tail"
          >
            {label}
          </Text>
          {subtitle ? (
            <Text
              style={[styles.rowSubtitle, { color: c.muted }]}
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              {subtitle}
            </Text>
          ) : null}
        </View>
      </View>

      <View style={styles.rowRight}>
        {typeof badgeCount === 'number' && badgeCount > 0 ? (
          <View style={[styles.countBadge, { backgroundColor: c.primary }]}>
            <Text style={styles.countBadgeText}>{badgeCount}</Text>
          </View>
        ) : null}
        {rightAccessory}
        {value !== undefined ? (
          <Text style={[styles.rowValue, { color: c.muted }]} numberOfLines={1} ellipsizeMode="tail">
            {value}
          </Text>
        ) : null}
        {showChevron && onPress ? (
          <Ionicons name="chevron-forward" size={18} color={c.muted} />
        ) : null}
      </View>
    </>
  );

  if (onPress) {
    return (
      <TouchableOpacity
        onPress={onPress}
        activeOpacity={0.65}
        accessibilityRole="button"
        accessibilityLabel={label}
        testID={testID}
        style={[styles.row, !isLast && [styles.rowBorder, { borderBottomColor: c.divider }]]}
      >
        {content}
      </TouchableOpacity>
    );
  }

  return (
    <View
      testID={testID}
      style={[styles.row, !isLast && [styles.rowBorder, { borderBottomColor: c.divider }]]}
    >
      {content}
    </View>
  );
};

interface ToggleRowProps {
  label: string;
  subtitle?: string;
  value: boolean;
  onValueChange: (val: boolean) => void;
  isLast?: boolean;
  testID?: string;
}

export const ToggleRow: React.FC<ToggleRowProps> = ({
  label,
  subtitle,
  value,
  onValueChange,
  isLast = false,
  testID,
}) => {
  const c = useGroupColors();
  return (
    <View style={[styles.toggleRow, !isLast && [styles.rowBorder, { borderBottomColor: c.divider }]]}>
      <View style={{ flex: 1, paddingRight: 12 }}>
        <Text style={[styles.rowLabel, { color: c.ink }]}>{label}</Text>
        {subtitle ? <Text style={[styles.toggleSubtitle, { color: c.muted }]}>{subtitle}</Text> : null}
      </View>
      <Switch
        testID={testID}
        value={value}
        onValueChange={onValueChange}
        trackColor={{ false: c.border, true: c.primary }}
        thumbColor={value ? c.primary : c.surface}
      />
    </View>
  );
};

export const PrimaryButton: React.FC<{
  title: string;
  onPress: () => void;
  disabled?: boolean;
  variant?: 'primary' | 'outline' | 'danger';
  style?: StyleProp<ViewStyle>;
  testID?: string;
}> = ({ title, onPress, disabled = false, variant = 'primary', style, testID }) => {
  const c = useGroupColors();
  const isOutline = variant === 'outline';
  const isDanger = variant === 'danger';
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.78}
      accessibilityRole="button"
      accessibilityLabel={title}
      testID={testID}
      style={[
        styles.btn,
        { backgroundColor: c.primary },
        isOutline && {
          backgroundColor: c.primarySoft,
          borderWidth: 1.5,
          borderColor: c.primary,
        },
        isDanger && { backgroundColor: c.danger },
        disabled && styles.btnDisabled,
        style,
      ]}
    >
      <Text
        style={[
          styles.btnText,
          { color: c.ink },
          isOutline && { color: c.primary },
          disabled && styles.btnDisabledText,
        ]}
        numberOfLines={1}
        ellipsizeMode="tail"
      >
        {title}
      </Text>
    </TouchableOpacity>
  );
};

export const ToastBanner: React.FC = () => {
  const { toastMessage } = useGroupSettings();
  const c = useGroupColors();
  if (!toastMessage) return null;
  return (
    <View pointerEvents="none" style={styles.toastWrap}>
      <View style={styles.toastPill}>
        <Ionicons name="checkmark-circle" size={16} color={c.success} />
        <Text style={styles.toastText}>{toastMessage}</Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 18,
    marginBottom: 8,
    paddingHorizontal: 4,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  sectionRight: {
    fontSize: 12,
    fontWeight: '600',
  },
  card: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    shadowColor: '#0F172A',
    shadowOpacity: 0.03,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  row: {
    minHeight: 54,
    paddingHorizontal: 14,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  toggleRow: {
    minHeight: 56,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    minWidth: 0,
  },
  iconWrap: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  rowLabel: {
    fontSize: 15,
    fontWeight: '600',
    flexShrink: 1,
  },
  rowTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  rowSubtitle: {
    fontSize: 12,
    marginTop: 2,
    lineHeight: 16,
  },
  toggleSubtitle: {
    fontSize: 12.5,
    marginTop: 2,
    lineHeight: 17,
  },
  rowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: '45%',
    flexShrink: 0,
  },
  rowValue: {
    fontSize: 13.5,
    fontWeight: '500',
    flexShrink: 1,
  },
  countBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 10,
  },
  countBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  btn: {
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  btnDisabled: {
    backgroundColor: '#CBD5E1',
    borderColor: '#CBD5E1',
  },
  btnText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '700',
  },
  btnDisabledText: {
    color: '#64748B',
  },
  toastWrap: {
    position: 'absolute',
    bottom: 24,
    left: 16,
    right: 16,
    alignItems: 'center',
    zIndex: 999,
  },
  toastPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#0F172A',
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 999,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 6,
  },
  toastText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '600',
  },
});

import React, { useEffect, useState } from 'react';
import {
  Animated,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { CheckIcon } from './PlannerIcons';
import { REMINDER_OPTIONS, ReminderOption } from '../plannerSettings.types';

interface ReminderVerticalPopupProps {
  visible: boolean;
  selectedOption: ReminderOption;
  onSelect: (option: ReminderOption) => void;
  onClose: () => void;
  isDark?: boolean;
}

export const ReminderVerticalPopup: React.FC<ReminderVerticalPopupProps> = ({
  visible,
  selectedOption,
  onSelect,
  onClose,
  isDark = false,
}) => {
  const [anim] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (visible) {
      Animated.spring(anim, {
        toValue: 1,
        useNativeDriver: true,
        damping: 22,
        stiffness: 260,
      }).start();
    } else {
      anim.setValue(0);
    }
  }, [visible, anim]);

  const scale = anim.interpolate({ inputRange: [0, 1], outputRange: [0.95, 1] });
  const translateY = anim.interpolate({ inputRange: [0, 1], outputRange: [-8, 0] });

  const cardBg = isDark ? '#0F172A' : '#FFFFFF';
  const cardBorder = isDark ? '#1E293B' : '#E5E7EB';
  const selectedRowBg = isDark ? '#1E293B' : '#F8FAFC';
  const optionTextColor = isDark ? '#E2E8F0' : '#1E293B';
  const optionTextSelectedColor = isDark ? '#FFFFFF' : '#0F172A';
  const checkColor = isDark ? '#94A3B8' : '#64748B';

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Animated.View
          style={[
            styles.menuCard,
            {
              backgroundColor: cardBg,
              borderColor: cardBorder,
              opacity: anim,
              transform: [{ translateY }, { scale }],
            },
          ]}
        >
          <Pressable onPress={(e) => e.stopPropagation()}>
            <ScrollView
              showsVerticalScrollIndicator={false}
              bounces={false}
              contentContainerStyle={styles.listContent}
            >
              {REMINDER_OPTIONS.map((option) => {
                const isSelected = selectedOption === option;
                return (
                  <TouchableOpacity
                    key={option}
                    activeOpacity={0.7}
                    onPress={() => {
                      onSelect(option);
                      onClose();
                    }}
                    style={[
                      styles.optionRow,
                      isSelected && { backgroundColor: selectedRowBg },
                    ]}
                  >
                    <View style={styles.checkCol}>
                      {isSelected && <CheckIcon size={18} color={checkColor} strokeWidth={2.4} />}
                    </View>
                    <Text
                      style={[
                        styles.optionText,
                        { color: optionTextColor },
                        isSelected && { fontWeight: '600', color: optionTextSelectedColor },
                      ]}
                    >
                      {option}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </Pressable>
        </Animated.View>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.15)',
    alignItems: 'flex-end',
    paddingTop: 96,
    paddingRight: 16,
    paddingBottom: 28,
  },
  menuCard: {
    width: '72%',
    maxWidth: 280,
    maxHeight: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.16,
    shadowRadius: 32,
    elevation: 14,
    overflow: 'hidden',
  },
  listContent: {
    paddingVertical: 8,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 14,
  },
  checkCol: {
    width: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionText: {
    fontSize: 15,
    fontWeight: '500',
    color: '#1E293B',
  },
});

import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useGroupColors } from '../theme';

interface ScreenHeaderProps {
  title: string;
  onBack: () => void;
  rightSlot?: React.ReactNode;
}

export const ScreenHeader: React.FC<ScreenHeaderProps> = ({ title, onBack, rightSlot }) => {
  const c = useGroupColors();

  return (
    <View style={[styles.header, { backgroundColor: c.surface, borderBottomColor: c.border }]}>
      <TouchableOpacity
        onPress={onBack}
        style={styles.backBtn}
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel="Go back"
        testID="group-settings-back-btn"
      >
        <Ionicons name="chevron-back" size={24} color={c.ink} />
      </TouchableOpacity>
      <Text style={[styles.title, { color: c.ink }]} numberOfLines={1} ellipsizeMode="tail">
        {title}
      </Text>
      <View style={styles.rightSlot}>{rightSlot ?? null}</View>
    </View>
  );
};

const styles = StyleSheet.create({
  header: {
    height: 54,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    flex: 1,
    textAlign: 'center',
    fontSize: 17,
    fontWeight: '700',
    marginHorizontal: 8,
  },
  rightSlot: {
    minWidth: 38,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
});

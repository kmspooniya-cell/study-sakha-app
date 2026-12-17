import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getStudiconById, useGroupColors } from '../theme';
import { StudiconId } from '../types';

interface StudiconIconProps {
  id: StudiconId;
  size?: number;
  containerSize?: number;
}

export const StudiconIcon: React.FC<StudiconIconProps> = ({
  id,
  size = 24,
  containerSize = 48,
}) => {
  const cfg = getStudiconById(id);
  const c = useGroupColors();

  return (
    <View
      style={[
        styles.box,
        {
          backgroundColor: c.surface,
          width: containerSize,
          height: containerSize,
          borderRadius: Math.round(containerSize * 0.28),
        },
      ]}
    >
      <Ionicons name={cfg.iconName} size={size} color={cfg.color} />
    </View>
  );
};

const styles = StyleSheet.create({
  box: {
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0F172A',
    shadowOpacity: 0.06,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
});

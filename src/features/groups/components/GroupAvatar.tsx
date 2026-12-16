import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { BITMOJI_AURAS, BitmojiId, GroupIconType } from '../types/groupCreator';
import { BitmojiArtwork } from './BitmojiArtwork';

interface GroupAvatarProps {
  iconType: GroupIconType;
  bitmojiId?: BitmojiId | null;
  auraIndex?: number;
  imageUri?: string | null;
  initials?: string;
  fallbackBg?: string;
  size?: number;
  borderRadius?: number;
  isDark?: boolean;
  uidPrefix: string;
}

export const GroupAvatar: React.FC<GroupAvatarProps> = ({
  iconType,
  bitmojiId,
  auraIndex = 0,
  imageUri,
  initials = 'SS',
  fallbackBg = '#2563EB',
  size = 50,
  borderRadius = 16,
  isDark = false,
  uidPrefix,
}) => {
  if (iconType === 'image' && imageUri) {
    return (
      <View style={[styles.base, { width: size, height: size, borderRadius, overflow: 'hidden' }]}>
        <Image source={{ uri: imageUri }} style={{ width: size, height: size }} resizeMode="cover" />
      </View>
    );
  }

  if (iconType === 'bitmoji' && bitmojiId) {
    const aura = BITMOJI_AURAS[auraIndex] || BITMOJI_AURAS[0];
    const colors = isDark ? aura.darkGradient : aura.lightGradient;
    return (
      <LinearGradient
        colors={colors}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.base, { width: size, height: size, borderRadius, padding: size * 0.1 }]}
      >
        <BitmojiArtwork id={bitmojiId} size={size * 0.8} uidPrefix={uidPrefix} />
      </LinearGradient>
    );
  }

  return (
    <View style={[styles.base, { width: size, height: size, borderRadius, backgroundColor: fallbackBg }]}>
      <Text style={[styles.initialsText, { fontSize: size * 0.34 }]}>{initials}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  initialsText: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
});

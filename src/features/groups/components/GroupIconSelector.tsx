import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Animated,
  Easing,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import { Check, Image as ImageIcon, Search, X } from 'lucide-react-native';
import {
  BITMOJI_AURAS,
  BITMOJI_CATEGORIES,
  BITMOJI_LIBRARY,
  BitmojiCategory,
  BitmojiId,
  BitmojiItem,
  JoinMethod,
} from '../types/groupCreator';
import { BitmojiArtwork } from './BitmojiArtwork';
import { useSSDSTheme } from '../../../../lib/ssds';

export interface GroupIconSelectionPayload {
  iconType: 'bitmoji' | 'image';
  bitmojiId: BitmojiId | null;
  auraIndex: number;
  imageUri: string | null;
}

export interface GroupIconSelectionValue {
  iconType: 'bitmoji' | 'image' | null;
  bitmojiId: BitmojiId | null;
  auraIndex: number;
  imageUri: string | null;
}

export function getGroupCreatorDesignTokens(
  isDark: boolean,
  colors?: ReturnType<typeof useSSDSTheme>['tokens']['colors'],
) {
  const c = colors;
  return {
    teal: c?.secondary ?? '#2B6E63',
    tealDark: c?.secondaryDark ?? '#1F544B',
    tealLight: c?.secondaryLight ?? (isDark ? 'rgba(43, 110, 99, 0.25)' : '#E8F3F1'),
    tealText: c?.textLink ?? (isDark ? '#34D399' : '#2B6E63'),
    ink: c?.textPrimary ?? (isDark ? '#FFFFFF' : '#182026'),
    sheetBg: c?.background ?? (isDark ? '#0F172A' : '#F6F8FB'),
    cardBg: c?.surface ?? (isDark ? '#1E293B' : '#FFFFFF'),
    border: c?.border ?? (isDark ? '#334155' : 'rgba(226, 232, 240, 0.8)'),
    divider: c?.divider ?? (isDark ? 'rgba(51, 65, 85, 0.7)' : '#F1F5F9'),
    muted: c?.textPlaceholder ?? (isDark ? '#64748B' : '#94A3B8'),
    secondaryText: c?.textSecondary ?? (isDark ? '#94A3B8' : '#64748B'),
    danger: c?.danger ?? (isDark ? '#FB7185' : '#F43F5E'),
    dangerBg: c?.dangerBackground ?? (isDark ? 'rgba(251, 113, 133, 0.14)' : 'rgba(244, 63, 94, 0.08)'),
    backdrop: isDark ? 'rgba(15, 23, 42, 0.65)' : 'rgba(15, 23, 42, 0.55)',
    dragHandle: c?.borderStrong ?? (isDark ? '#334155' : '#E2E8F0'),
    disabledBg: c?.surfaceDisabled ?? (isDark ? '#1E293B' : '#E2E8F0'),
    disabledText: c?.textDisabled ?? (isDark ? '#64748B' : '#94A3B8'),
    inactiveSegment: c?.backgroundTertiary ?? (isDark ? '#334155' : '#E2E8F0'),
    activeCardBg: c?.secondaryLight ?? (isDark ? 'rgba(43, 110, 99, 0.20)' : 'rgba(232, 243, 241, 0.45)'),
    iconBoxIdleBg: c?.backgroundSecondary ?? (isDark ? '#0F172A' : '#F1F5F9'),
    inverse: c?.textInverse ?? '#FFFFFF',
  };
}

interface BitmojiTileProps {
  item: BitmojiItem;
  selected: boolean;
  auraIndex: number;
  isDark: boolean;
  tokens: ReturnType<typeof getGroupCreatorDesignTokens>;
  onSelect: (item: BitmojiItem) => void;
}

const BitmojiTile: React.FC<BitmojiTileProps> = React.memo(
  function BitmojiTile({ item, selected, auraIndex, isDark, tokens, onSelect }) {
    const [floatAnim] = useState(() => new Animated.Value(0));

    useEffect(() => {
      if (!selected) {
        floatAnim.setValue(0);
        return;
      }
      const loop = Animated.loop(
        Animated.sequence([
          Animated.timing(floatAnim, {
            toValue: -4,
            duration: 1200,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(floatAnim, {
            toValue: 0,
            duration: 1200,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ])
      );
      loop.start();
      return () => loop.stop();
    }, [selected, floatAnim]);

    const aura = BITMOJI_AURAS[auraIndex] || BITMOJI_AURAS[0];
    const auraColors = isDark ? aura.darkGradient : aura.lightGradient;

    return (
      <Pressable
        onPress={() => onSelect(item)}
        accessibilityRole="button"
        accessibilityLabel={`Select ${item.name} bitmoji`}
        accessibilityState={{ selected }}
        style={({ pressed }) => [
          styles.bitmojiTile,
          {
            backgroundColor: selected ? tokens.tealLight : tokens.cardBg,
            borderColor: selected ? tokens.teal : tokens.border,
            borderWidth: selected ? 2 : 1,
            opacity: pressed ? 0.85 : 1,
          },
        ]}
      >
        {selected && (
          <View style={[styles.tileCheckBadge, { backgroundColor: tokens.teal }]}>
            <Check size={10} color={tokens.inverse} strokeWidth={3} />
          </View>
        )}
        <Animated.View style={{ transform: [{ translateY: floatAnim }] }}>
          {selected ? (
            <LinearGradient
              colors={auraColors}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.tileIconStage}
            >
              <BitmojiArtwork id={item.id} size={52} uidPrefix="grid" />
            </LinearGradient>
          ) : (
            <View
              style={[
                styles.tileIconStage,
                { backgroundColor: isDark ? '#0F172A' : '#F8FAFC' },
              ]}
            >
              <BitmojiArtwork id={item.id} size={52} uidPrefix="grid" />
            </View>
          )}
        </Animated.View>
        <Text
          numberOfLines={1}
          style={[
            styles.tileName,
            { color: selected ? tokens.tealText : tokens.ink },
          ]}
        >
          {item.name}
        </Text>
      </Pressable>
    );
  }
);

export interface GroupIconSelectorProps {
  value: GroupIconSelectionValue;
  onChange: (next: GroupIconSelectionValue) => void;
  groupName: string;
  dailyGoal?: number | null;
  capacity?: number | null;
  joinMethod?: JoinMethod | null;
  isDark: boolean;
  bitmojiSearch?: string;
  onChangeBitmojiSearch?: (query: string) => void;
  bitmojiFilter?: BitmojiCategory;
  onChangeBitmojiFilter?: (category: BitmojiCategory) => void;
  onDismissKeyboard?: () => void;
  onSearchFocus?: () => void;
  searchContainerRef?: (el: View | null) => void;
}

/**
 * Shared Step 3 Group Icon selector used by both CreateGroupModal and ChangeGroupIconScreen.
 */
export const GroupIconSelector: React.FC<GroupIconSelectorProps> = ({
  value,
  onChange,
  groupName,
  dailyGoal,
  capacity,
  joinMethod,
  isDark,
  bitmojiSearch: controlledSearch,
  onChangeBitmojiSearch,
  bitmojiFilter: controlledFilter,
  onChangeBitmojiFilter,
  onDismissKeyboard,
  onSearchFocus,
  searchContainerRef,
}) => {
  const { tokens: ssdsTokens } = useSSDSTheme();
  const tokens = useMemo(
    () => getGroupCreatorDesignTokens(isDark, ssdsTokens.colors),
    [isDark, ssdsTokens.colors],
  );
  const [internalSearch, setInternalSearch] = useState('');
  const [internalFilter, setInternalFilter] = useState<BitmojiCategory>('All');
  const [reactionOverride, setReactionOverride] = useState<string | null>(null);
  const [previewScale] = useState(() => new Animated.Value(1));
  const [previewRotate] = useState(() => new Animated.Value(0));

  const bitmojiSearch = controlledSearch !== undefined ? controlledSearch : internalSearch;
  const setBitmojiSearch = onChangeBitmojiSearch ?? setInternalSearch;
  const bitmojiFilter = controlledFilter !== undefined ? controlledFilter : internalFilter;
  const setBitmojiFilter = onChangeBitmojiFilter ?? setInternalFilter;

  const triggerPreviewBounce = useCallback(() => {
    previewScale.setValue(1);
    previewRotate.setValue(0);
    Animated.parallel([
      Animated.sequence([
        Animated.timing(previewScale, { toValue: 1.18, duration: 90, useNativeDriver: true }),
        Animated.timing(previewScale, { toValue: 0.94, duration: 95, useNativeDriver: true }),
        Animated.timing(previewScale, { toValue: 1.06, duration: 95, useNativeDriver: true }),
        Animated.timing(previewScale, { toValue: 1, duration: 120, useNativeDriver: true }),
      ]),
      Animated.sequence([
        Animated.timing(previewRotate, { toValue: -6, duration: 90, useNativeDriver: true }),
        Animated.timing(previewRotate, { toValue: 5, duration: 95, useNativeDriver: true }),
        Animated.timing(previewRotate, { toValue: -2, duration: 95, useNativeDriver: true }),
        Animated.timing(previewRotate, { toValue: 0, duration: 120, useNativeDriver: true }),
      ]),
    ]).start();
  }, [previewRotate, previewScale]);

  const handleUploadImage = useCallback(async () => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(
          'Photo access needed',
          'Please allow photo library access in your device settings to upload a group photo.'
        );
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
        base64: Platform.OS === 'web',
      });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      const resolvedUri =
        Platform.OS === 'web' && asset.base64
          ? `data:${asset.mimeType ?? 'image/jpeg'};base64,${asset.base64}`
          : asset.uri;
      setReactionOverride(null);
      onChange({
        ...value,
        iconType: 'image',
        bitmojiId: null,
        imageUri: resolvedUri,
      });
    } catch {
      Alert.alert('Unable to pick image', 'Please try selecting another photo.');
    }
  }, [onChange, value]);

  const handleClearImage = useCallback(() => {
    setReactionOverride(null);
    onChange({
      ...value,
      iconType: null,
      imageUri: null,
    });
  }, [onChange, value]);

  const handleSelectBitmoji = useCallback(
    (item: BitmojiItem) => {
      setReactionOverride(item.quote);
      onChange({
        ...value,
        iconType: 'bitmoji',
        bitmojiId: item.id,
        imageUri: null,
      });
      triggerPreviewBounce();
    },
    [onChange, triggerPreviewBounce, value]
  );

  const handleSelectAura = useCallback(
    (index: number) => {
      onChange({
        ...value,
        auraIndex: index,
      });
      triggerPreviewBounce();
    },
    [onChange, triggerPreviewBounce, value]
  );

  const selectedBitmojiItem = useMemo(
    () => (value.bitmojiId ? BITMOJI_LIBRARY.find((b) => b.id === value.bitmojiId) ?? null : null),
    [value.bitmojiId]
  );

  const handleTapPreviewStage = useCallback(() => {
    if (value.iconType !== 'bitmoji' || !selectedBitmojiItem) return;
    setReactionOverride(selectedBitmojiItem.quote);
    triggerPreviewBounce();
  }, [selectedBitmojiItem, triggerPreviewBounce, value.iconType]);

  const filteredBitmojis = useMemo(() => {
    const query = bitmojiSearch.trim().toLowerCase();
    return BITMOJI_LIBRARY.filter((item) => {
      if (bitmojiFilter !== 'All' && item.category !== bitmojiFilter) {
        return false;
      }
      if (!query) return true;
      return (
        item.name.toLowerCase().includes(query) ||
        item.keywords.toLowerCase().includes(query)
      );
    });
  }, [bitmojiFilter, bitmojiSearch]);

  const previewReactionText =
    value.iconType === 'image'
      ? 'Custom photo ready for your group!'
      : value.iconType === 'bitmoji' && selectedBitmojiItem
      ? reactionOverride ?? selectedBitmojiItem.quote
      : 'Upload a photo or pick a bitmoji';

  const activeAura = BITMOJI_AURAS[value.auraIndex] || BITMOJI_AURAS[0];
  const activeAuraGradient = isDark ? activeAura.darkGradient : activeAura.lightGradient;

  const spinInterpolate = previewRotate.interpolate({
    inputRange: [-10, 10],
    outputRange: ['-10deg', '10deg'],
  });

  return (
    <View style={styles.stepStack}>
      {/* Live Interactive Preview Card */}
      <View
        style={[
          styles.previewCard,
          { backgroundColor: tokens.cardBg, borderColor: tokens.border },
        ]}
      >
        <Pressable
          onPress={handleTapPreviewStage}
          accessibilityRole="button"
          accessibilityLabel="Preview group icon"
        >
          <Animated.View
            style={{
              transform: [
                { scale: previewScale },
                { rotate: spinInterpolate },
              ],
            }}
          >
            {value.iconType === 'image' && value.imageUri ? (
              <View
                style={[
                  styles.previewAvatarStage,
                  {
                    borderWidth: 2,
                    borderColor: tokens.teal,
                    overflow: 'hidden',
                  },
                ]}
              >
                <Image
                  source={{ uri: value.imageUri }}
                  style={styles.previewImage}
                  resizeMode="cover"
                />
              </View>
            ) : value.iconType === 'bitmoji' && value.bitmojiId ? (
              <LinearGradient
                colors={activeAuraGradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={[
                  styles.previewAvatarStage,
                  {
                    borderWidth: 2,
                    borderColor: tokens.teal,
                  },
                ]}
              >
                <BitmojiArtwork
                  id={value.bitmojiId}
                  size={52}
                  uidPrefix="preview"
                />
              </LinearGradient>
            ) : (
              <View
                style={[
                  styles.previewAvatarStage,
                  {
                    borderWidth: 2,
                    borderStyle: 'dashed',
                    borderColor: tokens.border,
                    backgroundColor: isDark ? '#0F172A' : '#F8FAFC',
                  },
                ]}
              >
                <ImageIcon size={24} color={tokens.muted} />
              </View>
            )}
          </Animated.View>
        </Pressable>

        <View style={styles.previewCenter}>
          <Text
            numberOfLines={1}
            style={[styles.previewGroupName, { color: tokens.ink }]}
          >
            {groupName.trim() || 'Study Group'}
          </Text>
          <Text
            numberOfLines={1}
            style={[styles.previewMeta, { color: tokens.muted }]}
          >
            {dailyGoal ?? 0}h/day • {capacity ?? 0} people •{' '}
            {joinMethod === 'approval' ? 'Approval' : 'Instant'}
          </Text>
          <Text
            numberOfLines={2}
            style={[styles.previewReaction, { color: tokens.tealText }]}
          >
            {previewReactionText}
          </Text>
        </View>

        <View
          pointerEvents={value.iconType === 'bitmoji' ? 'auto' : 'none'}
          style={[
            styles.auraCol,
            { opacity: value.iconType === 'bitmoji' ? 1 : 0.35 },
          ]}
        >
          <Text style={[styles.auraHeading, { color: tokens.secondaryText }]}>
            BACKDROP
          </Text>
          <View style={styles.auraGrid}>
            {BITMOJI_AURAS.map((aura, index) => {
              const active = value.auraIndex === index;
              return (
                <Pressable
                  key={aura.name}
                  onPress={() => handleSelectAura(index)}
                  accessibilityRole="button"
                  accessibilityLabel={`${aura.name} backdrop aura`}
                  accessibilityState={{ selected: active }}
                  style={[
                    styles.auraDotOuter,
                    active && {
                      borderColor: tokens.teal,
                      borderWidth: 2,
                      transform: [{ scale: 1.1 }],
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.auraDotInner,
                      { backgroundColor: aura.dot },
                    ]}
                  />
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>

      {/* Upload Image Action Row */}
      <View style={styles.uploadRow}>
        <Pressable
          onPress={() => void handleUploadImage()}
          accessibilityRole="button"
          accessibilityLabel={
            value.iconType === 'image' ? 'Change photo' : 'Upload image'
          }
          style={({ pressed }) => [
            styles.uploadBtn,
            {
              backgroundColor: isDark ? '#1E293B' : '#182026',
              opacity: pressed ? 0.88 : 1,
            },
          ]}
        >
          <ImageIcon size={18} color="#34D399" />
          <Text style={styles.uploadBtnText}>
            {value.iconType === 'image' ? 'Change photo' : 'Upload image'}
          </Text>
        </Pressable>

        {value.iconType === 'image' && value.imageUri && (
          <Pressable
            onPress={handleClearImage}
            accessibilityRole="button"
            accessibilityLabel="Clear uploaded image"
            style={({ pressed }) => [
              styles.clearPhotoBtn,
              {
                backgroundColor: tokens.dangerBg,
                borderColor: tokens.danger,
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            <Text style={[styles.clearPhotoText, { color: tokens.danger }]}>
              Clear
            </Text>
          </Pressable>
        )}
      </View>

      {/* Divider Row */}
      <View style={styles.orDividerRow}>
        <View style={[styles.orLine, { backgroundColor: tokens.divider }]} />
        <Text style={[styles.orLabel, { color: tokens.muted }]}>
          OR CHOOSE BITMOJI
        </Text>
        <View style={[styles.orLine, { backgroundColor: tokens.divider }]} />
      </View>

      {/* Bitmoji Search Bar */}
      <View
        ref={searchContainerRef}
        collapsable={false}
        style={[
          styles.searchBar,
          { backgroundColor: tokens.cardBg, borderColor: tokens.border },
        ]}
      >
        <Search size={16} color={tokens.muted} />
        <TextInput
          value={bitmojiSearch}
          onChangeText={setBitmojiSearch}
          onFocus={onSearchFocus}
          onSubmitEditing={onDismissKeyboard}
          returnKeyType="search"
          placeholder="Search for a bitmoji (e.g. Owl, RAS, Chai)..."
          placeholderTextColor={tokens.muted}
          style={[styles.searchInput, { color: tokens.ink }]}
        />
        {bitmojiSearch.length > 0 && (
          <Pressable
            onPress={() => setBitmojiSearch('')}
            accessibilityRole="button"
            accessibilityLabel="Clear bitmoji search"
            hitSlop={8}
          >
            <X size={16} color={tokens.muted} />
          </Pressable>
        )}
      </View>

      {/* Category Filter Chips */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterChipsContent}
      >
        {BITMOJI_CATEGORIES.map((cat) => {
          const active = bitmojiFilter === cat;
          return (
            <Pressable
              key={cat}
              onPress={() => setBitmojiFilter(cat)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              style={[
                styles.filterChip,
                {
                  backgroundColor: active ? tokens.teal : tokens.cardBg,
                  borderColor: active ? tokens.teal : tokens.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.filterChipText,
                  { color: active ? tokens.inverse : tokens.secondaryText },
                ]}
              >
                {cat}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* 3-Column Interactive Bitmoji Grid */}
      {filteredBitmojis.length === 0 ? (
        <View
          style={[
            styles.emptyBitmojiCard,
            { backgroundColor: tokens.cardBg, borderColor: tokens.border },
          ]}
        >
          <Text style={[styles.emptyBitmojiTitle, { color: tokens.ink }]}>
            No bitmojis match your search
          </Text>
          <Text style={[styles.emptyBitmojiSub, { color: tokens.muted }]}>
            Try a different keyword or reset your filters.
          </Text>
          <Pressable
            onPress={() => {
              setBitmojiSearch('');
              setBitmojiFilter('All');
            }}
            accessibilityRole="button"
            style={[styles.resetFiltersBtn, { backgroundColor: tokens.tealLight }]}
          >
            <Text style={[styles.resetFiltersText, { color: tokens.tealText }]}>
              Reset filters
            </Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.bitmojiGrid}>
          {filteredBitmojis.map((item) => (
            <BitmojiTile
              key={item.id}
              item={item}
              selected={value.iconType === 'bitmoji' && value.bitmojiId === item.id}
              auraIndex={value.auraIndex}
              isDark={isDark}
              tokens={tokens}
              onSelect={handleSelectBitmoji}
            />
          ))}
        </View>
      )}
    </View>
  );
};

const FONT_SANS = Platform.OS === 'web' ? "'Inter', system-ui, -apple-system, sans-serif" : undefined;

const styles = StyleSheet.create({
  stepStack: {
    gap: 14,
  },
  previewCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  previewAvatarStage: {
    width: 64,
    height: 64,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewImage: {
    width: 64,
    height: 64,
  },
  previewCenter: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  previewGroupName: {
    fontFamily: FONT_SANS,
    fontSize: 15,
    fontWeight: '800',
  },
  previewMeta: {
    fontFamily: FONT_SANS,
    fontSize: 11,
    fontWeight: '500',
  },
  previewReaction: {
    fontFamily: FONT_SANS,
    fontSize: 11,
    fontWeight: '600',
    marginTop: 1,
  },
  auraCol: {
    alignItems: 'center',
    gap: 6,
  },
  auraHeading: {
    fontFamily: FONT_SANS,
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  auraGrid: {
    width: 72,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    justifyContent: 'center',
  },
  auraDotOuter: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  auraDotInner: {
    width: 14,
    height: 14,
    borderRadius: 7,
  },
  uploadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  uploadBtn: {
    flex: 1,
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  uploadBtnText: {
    fontFamily: FONT_SANS,
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  clearPhotoBtn: {
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clearPhotoText: {
    fontFamily: FONT_SANS,
    fontSize: 13.5,
    fontWeight: '700',
  },
  orDividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginVertical: 2,
  },
  orLine: {
    flex: 1,
    height: 1,
  },
  orLabel: {
    fontFamily: FONT_SANS,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  searchBar: {
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  searchInput: {
    flex: 1,
    fontFamily: FONT_SANS,
    fontSize: 13.5,
    fontWeight: '500',
    paddingVertical: 0,
  },
  filterChipsContent: {
    gap: 8,
    paddingVertical: 2,
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  filterChipText: {
    fontFamily: FONT_SANS,
    fontSize: 12,
    fontWeight: '700',
  },
  bitmojiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  bitmojiTile: {
    width: '31.2%',
    flexGrow: 1,
    maxWidth: '32.5%',
    borderRadius: 16,
    padding: 10,
    alignItems: 'center',
    gap: 8,
    position: 'relative',
  },
  tileCheckBadge: {
    position: 'absolute',
    top: 7,
    right: 7,
    width: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  tileIconStage: {
    width: 64,
    height: 64,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileName: {
    fontFamily: FONT_SANS,
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'center',
  },
  emptyBitmojiCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 20,
    alignItems: 'center',
    gap: 8,
  },
  emptyBitmojiTitle: {
    fontFamily: FONT_SANS,
    fontSize: 14,
    fontWeight: '700',
  },
  emptyBitmojiSub: {
    fontFamily: FONT_SANS,
    fontSize: 12,
    textAlign: 'center',
  },
  resetFiltersBtn: {
    marginTop: 4,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
  },
  resetFiltersText: {
    fontFamily: FONT_SANS,
    fontSize: 12,
    fontWeight: '700',
  },
});

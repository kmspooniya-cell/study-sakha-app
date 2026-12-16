import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  Image,
  Keyboard,
  LayoutChangeEvent,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  AlertCircle,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Search,
  ShieldCheck,
  Tag,
  Users,
  X,
  Zap,
} from 'lucide-react-native';
import {
  BITMOJI_AURAS,
  BITMOJI_CATEGORIES,
  BITMOJI_LIBRARY,
  BitmojiItem,
  CAPACITY_PRESETS,
  CreateGroupFormState,
  CreateGroupPayload,
  getGroupInitials,
  GOAL_PRESETS,
  INITIAL_FORM_STATE,
  STUDY_CATEGORIES,
} from '../types/groupCreator';
import { BitmojiArtwork } from './BitmojiArtwork';
import { useKeyboardHeight } from '../../../../hooks/useKeyboardHeight';

export interface CreateGroupModalProps {
  visible: boolean;
  onClose: () => void;
  onCreateGroup: (payload: CreateGroupPayload) => Promise<void> | void;
  isDark: boolean;
}

type SubPickerType = 'category' | 'goal' | 'capacity' | null;

function getDesignTokens(isDark: boolean) {
  return {
    teal: '#2B6E63',
    tealDark: '#1F544B',
    tealLight: isDark ? 'rgba(43, 110, 99, 0.25)' : '#E8F3F1',
    tealText: isDark ? '#34D399' : '#2B6E63',
    ink: isDark ? '#FFFFFF' : '#182026',
    sheetBg: isDark ? '#0F172A' : '#F6F8FB',
    cardBg: isDark ? '#1E293B' : '#FFFFFF',
    border: isDark ? '#334155' : 'rgba(226, 232, 240, 0.8)',
    divider: isDark ? 'rgba(51, 65, 85, 0.7)' : '#F1F5F9',
    muted: isDark ? '#64748B' : '#94A3B8',
    secondaryText: isDark ? '#94A3B8' : '#64748B',
    danger: isDark ? '#FB7185' : '#F43F5E',
    dangerBg: isDark ? 'rgba(251, 113, 133, 0.14)' : 'rgba(244, 63, 94, 0.08)',
    backdrop: isDark ? 'rgba(15, 23, 42, 0.65)' : 'rgba(15, 23, 42, 0.55)',
    dragHandle: isDark ? '#334155' : '#E2E8F0',
    disabledBg: isDark ? '#1E293B' : '#E2E8F0',
    disabledText: isDark ? '#64748B' : '#94A3B8',
    inactiveSegment: isDark ? '#334155' : '#E2E8F0',
    activeCardBg: isDark ? 'rgba(43, 110, 99, 0.20)' : 'rgba(232, 243, 241, 0.45)',
    iconBoxIdleBg: isDark ? '#0F172A' : '#F1F5F9',
  };
}

interface RangeSliderProps {
  value: number | null;
  min: number;
  max: number;
  step?: number;
  onChange: (val: number) => void;
  trackBg: string;
  activeColor: string;
  accessibilityLabel: string;
}

const RangeSlider: React.FC<RangeSliderProps> = ({
  value,
  min,
  max,
  step = 1,
  onChange,
  trackBg,
  activeColor,
  accessibilityLabel,
}) => {
  const [trackWidth, setTrackWidth] = useState(260);

  const snapFromX = useCallback(
    (locationX: number) => {
      const width = Math.max(1, trackWidth);
      const ratio = Math.max(0, Math.min(1, locationX / width));
      const raw = min + ratio * (max - min);
      const snapped = Math.round((raw - min) / step) * step + min;
      return Math.max(min, Math.min(max, snapped));
    },
    [min, max, step, trackWidth]
  );

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (evt) => {
          onChange(snapFromX(evt.nativeEvent.locationX));
        },
        onPanResponderMove: (evt) => {
          onChange(snapFromX(evt.nativeEvent.locationX));
        },
      }),
    [onChange, snapFromX]
  );

  const handleLayout = useCallback((evt: LayoutChangeEvent) => {
    const w = Math.max(1, evt.nativeEvent.layout.width);
    setTrackWidth(w);
  }, []);

  const displayRatio =
    value === null || max <= min
      ? 0
      : Math.max(0, Math.min(1, (value - min) / (max - min)));
  const thumbLeft = Math.max(0, Math.min(trackWidth - 22, displayRatio * trackWidth - 11));

  return (
    <View
      onLayout={handleLayout}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min, max, now: value ?? min }}
      accessibilityActions={[
        { name: 'increment', label: 'Increase' },
        { name: 'decrement', label: 'Decrease' },
      ]}
      onAccessibilityAction={(e) => {
        const current = value ?? min;
        if (e.nativeEvent.actionName === 'increment') {
          onChange(Math.min(max, current + step));
        } else if (e.nativeEvent.actionName === 'decrement') {
          onChange(Math.max(min, current - step));
        }
      }}
      style={sliderStyles.touchArea}
      {...panResponder.panHandlers}
    >
      <View pointerEvents="none" style={[sliderStyles.track, { backgroundColor: trackBg }]}>
        <View
          style={[
            sliderStyles.fill,
            {
              width: `${displayRatio * 100}%`,
              backgroundColor: activeColor,
            },
          ]}
        />
      </View>
      <View
        pointerEvents="none"
        style={[
          sliderStyles.thumb,
          {
            left: thumbLeft,
            backgroundColor: activeColor,
          },
        ]}
      />
    </View>
  );
};

const sliderStyles = StyleSheet.create({
  touchArea: {
    height: 44,
    justifyContent: 'center',
    width: '100%',
  },
  track: {
    height: 6,
    borderRadius: 999,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 999,
  },
  thumb: {
    position: 'absolute',
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2.5,
    borderColor: '#FFFFFF',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
  },
});

interface BitmojiTileProps {
  item: BitmojiItem;
  selected: boolean;
  auraIndex: number;
  isDark: boolean;
  tokens: ReturnType<typeof getDesignTokens>;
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
            <Check size={10} color="#FFFFFF" strokeWidth={3} />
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

export const CreateGroupModal: React.FC<CreateGroupModalProps> = ({
  visible,
  onClose,
  onCreateGroup,
  isDark,
}) => {
  const { height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { keyboardHeight, isKeyboardOpen } = useKeyboardHeight();
  const tokens = useMemo(() => getDesignTokens(isDark), [isDark]);

  const [form, setForm] = useState<CreateGroupFormState>(() => ({ ...INITIAL_FORM_STATE }));
  const [step1Error, setStep1Error] = useState<string | null>(null);
  const [bitmojiSearch, setBitmojiSearch] = useState('');
  const [activeSubPicker, setActiveSubPicker] = useState<SubPickerType>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [reactionOverride, setReactionOverride] = useState<string | null>(null);

  const nameInputRef = useRef<TextInput | null>(null);
  const passwordInputRef = useRef<TextInput | null>(null);
  const bodyScrollRef = useRef<ScrollView | null>(null);
  const contentRef = useRef<View | null>(null);
  const focusedKeyRef = useRef<string | null>(null);
  const fieldRefs = useRef<Record<string, View | null>>({});
  const headerHeightRef = useRef<number>(110);
  const scrollOffsetRef = useRef<number>(0);
  const wasVisibleRef = useRef(false);
  const prevStepRef = useRef<1 | 2 | 3>(1);

  const scrollFieldIntoView = useCallback(
    (key: string) => {
      const fieldNode = fieldRefs.current[key];
      const contentNode = contentRef.current;
      if (!fieldNode || !contentNode || !bodyScrollRef.current) return;

      fieldNode.measureLayout(
        contentNode,
        (_x, y, _w, h) => {
          const visibleAboveKb = windowHeight * 0.92 - headerHeightRef.current - keyboardHeight;
          const currentScrollY = scrollOffsetRef.current;
          const isAboveViewport = y < currentScrollY;
          const isCoveredByKeyboard = y + h > currentScrollY + visibleAboveKb;
          if (
            isAboveViewport ||
            isCoveredByKeyboard ||
            key === 'intro' ||
            key === 'bitmojiSearch'
          ) {
            bodyScrollRef.current?.scrollTo({
              y: Math.max(0, y - 20),
              animated: true,
            });
          }
        },
        () => {
          if (key === 'intro') {
            bodyScrollRef.current?.scrollToEnd({ animated: true });
          }
        }
      );
    },
    [windowHeight, keyboardHeight]
  );

  // Re-align smoothly after keyboard height settles & padding expands
  useEffect(() => {
    if (keyboardHeight > 0 && focusedKeyRef.current) {
      const key = focusedKeyRef.current;
      const raf = requestAnimationFrame(() => scrollFieldIntoView(key));
      const timer = setTimeout(() => scrollFieldIntoView(key), 110);
      return () => {
        cancelAnimationFrame(raf);
        clearTimeout(timer);
      };
    }
    if (keyboardHeight === 0) {
      focusedKeyRef.current = null;
    }
    return undefined;
  }, [keyboardHeight, scrollFieldIntoView]);

  const onFieldFocus = useCallback(
    (key: string) => {
      focusedKeyRef.current = key;
      scrollFieldIntoView(key);
    },
    [scrollFieldIntoView]
  );

  const dismissKeyboard = useCallback(() => {
    focusedKeyRef.current = null;
    Keyboard.dismiss();
  }, []);

  // Animations
  const [sheetSlideAnim] = useState(() => new Animated.Value(40));
  const [backdropOpacityAnim] = useState(() => new Animated.Value(0));
  const [stepTranslateX] = useState(() => new Animated.Value(0));
  const [stepOpacity] = useState(() => new Animated.Value(1));
  const [radioDotScale] = useState(() => new Animated.Value(1));
  const [previewScale] = useState(() => new Animated.Value(1));
  const [previewRotate] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (visible && !wasVisibleRef.current) {
      setForm({ ...INITIAL_FORM_STATE });
      setStep1Error(null);
      setBitmojiSearch('');
      setActiveSubPicker(null);
      setShowPassword(false);
      setSubmitting(false);
      setReactionOverride(null);
      prevStepRef.current = 1;
      stepTranslateX.setValue(0);
      stepOpacity.setValue(1);
      sheetSlideAnim.setValue(48);
      backdropOpacityAnim.setValue(0);
      Animated.parallel([
        Animated.timing(backdropOpacityAnim, {
          toValue: 1,
          duration: 220,
          useNativeDriver: true,
        }),
        Animated.timing(sheetSlideAnim, {
          toValue: 0,
          duration: 260,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start();
      wasVisibleRef.current = true;
      return undefined;
    }
    if (!visible && wasVisibleRef.current) {
      wasVisibleRef.current = false;
      dismissKeyboard();
    }
    return undefined;
  }, [visible, backdropOpacityAnim, sheetSlideAnim, stepOpacity, stepTranslateX, dismissKeyboard]);

  useEffect(() => {
    if (!visible) return;
    if (prevStepRef.current !== form.step) {
      const forward = form.step > prevStepRef.current;
      prevStepRef.current = form.step;
      dismissKeyboard();
      stepTranslateX.setValue(forward ? 24 : -24);
      stepOpacity.setValue(0);
      Animated.parallel([
        Animated.timing(stepTranslateX, {
          toValue: 0,
          duration: 260,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(stepOpacity, {
          toValue: 1,
          duration: 260,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start();
      scrollOffsetRef.current = 0;
      bodyScrollRef.current?.scrollTo({ y: 0, animated: false });
    }
  }, [form.step, visible, stepOpacity, stepTranslateX, dismissKeyboard]);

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

  const handleCloseModal = useCallback(() => {
    if (submitting) return;
    dismissKeyboard();
    setActiveSubPicker(null);
    onClose();
  }, [dismissKeyboard, onClose, submitting]);

  const handleHeaderLeft = useCallback(() => {
    if (submitting) return;
    dismissKeyboard();
    if (form.step === 1) {
      handleCloseModal();
      return;
    }
    setForm((prev) => ({ ...prev, step: (prev.step - 1) as 1 | 2 | 3 }));
  }, [dismissKeyboard, form.step, handleCloseModal, submitting]);

  const openSubPicker = useCallback(
    (picker: Exclude<SubPickerType, null>) => {
      dismissKeyboard();
      setActiveSubPicker(picker);
    },
    [dismissKeyboard]
  );

  const handleStep1Next = useCallback(() => {
    if (!form.name.trim()) {
      setStep1Error('Please enter a group name to continue.');
      nameInputRef.current?.focus();
      return;
    }
    if (!form.category) {
      dismissKeyboard();
      setStep1Error('Please select a category to continue.');
      return;
    }
    if (form.dailyGoal === null) {
      dismissKeyboard();
      setStep1Error('Please select a daily goal time to continue.');
      return;
    }
    if (form.capacity === null) {
      dismissKeyboard();
      setStep1Error('Please select group capacity to continue.');
      return;
    }
    dismissKeyboard();
    setStep1Error(null);
    setForm((prev) => ({ ...prev, step: 2 }));
  }, [dismissKeyboard, form.capacity, form.category, form.dailyGoal, form.name]);

  const handleSelectJoinMethod = useCallback(
    (method: 'instant' | 'approval') => {
      radioDotScale.setValue(0.4);
      Animated.spring(radioDotScale, {
        toValue: 1,
        friction: 5,
        useNativeDriver: true,
      }).start();
      setForm((prev) => ({ ...prev, joinMethod: method }));
    },
    [radioDotScale]
  );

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
      setForm((prev) => ({
        ...prev,
        iconType: 'image',
        bitmojiId: null,
        imageUri: resolvedUri,
      }));
    } catch {
      Alert.alert('Unable to pick image', 'Please try selecting another photo.');
    }
  }, []);

  const handleClearImage = useCallback(() => {
    setReactionOverride(null);
    setForm((prev) => ({
      ...prev,
      iconType: null,
      imageUri: null,
    }));
  }, []);

  const handleSelectBitmoji = useCallback(
    (item: BitmojiItem) => {
      setReactionOverride(item.quote);
      setForm((prev) => ({
        ...prev,
        iconType: 'bitmoji',
        bitmojiId: item.id,
        imageUri: null,
      }));
      triggerPreviewBounce();
    },
    [triggerPreviewBounce]
  );

  const handleSelectAura = useCallback(
    (index: number) => {
      setForm((prev) => ({ ...prev, auraIndex: index }));
      triggerPreviewBounce();
    },
    [triggerPreviewBounce]
  );

  const selectedBitmojiItem = useMemo(
    () => (form.bitmojiId ? BITMOJI_LIBRARY.find((b) => b.id === form.bitmojiId) ?? null : null),
    [form.bitmojiId]
  );

  const handleTapPreviewStage = useCallback(() => {
    if (form.iconType !== 'bitmoji' || !selectedBitmojiItem) return;
    setReactionOverride(selectedBitmojiItem.quote);
    triggerPreviewBounce();
  }, [form.iconType, selectedBitmojiItem, triggerPreviewBounce]);

  const filteredBitmojis = useMemo(() => {
    const query = bitmojiSearch.trim().toLowerCase();
    return BITMOJI_LIBRARY.filter((item) => {
      if (form.bitmojiFilter !== 'All' && item.category !== form.bitmojiFilter) {
        return false;
      }
      if (!query) return true;
      return (
        item.name.toLowerCase().includes(query) ||
        item.keywords.toLowerCase().includes(query)
      );
    });
  }, [bitmojiSearch, form.bitmojiFilter]);

  const handleCreateSubmit = useCallback(async () => {
    if (
      submitting ||
      !form.iconType ||
      !form.category ||
      form.dailyGoal === null ||
      form.capacity === null ||
      !form.joinMethod
    ) {
      return;
    }
    const payload: CreateGroupPayload = {
      name: form.name.trim(),
      initials: getGroupInitials(form.name),
      password: form.password,
      category: form.category,
      dailyGoal: form.dailyGoal,
      capacity: form.capacity,
      intro: form.intro.trim(),
      joinMethod: form.joinMethod,
      iconType: form.iconType,
      bitmojiId: form.iconType === 'bitmoji' ? form.bitmojiId : null,
      auraIndex: form.auraIndex,
      imageUri: form.iconType === 'image' ? form.imageUri : null,
    };
    setSubmitting(true);
    try {
      await onCreateGroup(payload);
      setForm({ ...INITIAL_FORM_STATE });
      onClose();
    } catch {
      // Parent handler reports error via toast/alert.
    } finally {
      setSubmitting(false);
    }
  }, [form, onClose, onCreateGroup, submitting]);

  const subtitleText =
    form.step === 1
      ? 'Step 1 of 3 • Circle Details'
      : form.step === 2
      ? 'Step 2 of 3 • Join Privacy'
      : 'Step 3 of 3 • Group Icon';

  const previewReactionText =
    form.iconType === 'image'
      ? 'Custom photo ready for your group!'
      : form.iconType === 'bitmoji' && selectedBitmojiItem
      ? reactionOverride ?? selectedBitmojiItem.quote
      : 'Upload a photo or pick a bitmoji';

  const activeAura = BITMOJI_AURAS[form.auraIndex] || BITMOJI_AURAS[0];
  const activeAuraGradient = isDark ? activeAura.darkGradient : activeAura.lightGradient;

  const spinInterpolate = previewRotate.interpolate({
    inputRange: [-10, 10],
    outputRange: ['-10deg', '10deg'],
  });

  const step2Disabled = form.joinMethod === null;
  const step3Disabled = form.iconType === null || submitting;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={handleCloseModal}
      statusBarTranslucent
    >
      <View style={styles.modalRoot}>
        <Animated.View
          style={[
            styles.backdrop,
            { backgroundColor: tokens.backdrop, opacity: backdropOpacityAnim },
          ]}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={handleCloseModal}
            accessibilityLabel="Close create group modal"
          />
        </Animated.View>

        <Animated.View
          style={[
            styles.sheetContainer,
            {
              backgroundColor: tokens.sheetBg,
              maxHeight: windowHeight * 0.92,
              transform: [{ translateY: sheetSlideAnim }],
            },
          ]}
        >
          {/* Fixed Header Surface (tap drag handle or header to dismiss keyboard) */}
          <Pressable
            accessible={false}
            onPress={dismissKeyboard}
            onLayout={(e) => {
              headerHeightRef.current = e.nativeEvent.layout.height;
            }}
            style={[
              styles.headerSurface,
              {
                backgroundColor: tokens.cardBg,
                borderBottomColor: tokens.divider,
              },
            ]}
          >
            <View style={styles.dragHandleRow}>
              <View style={[styles.dragHandle, { backgroundColor: tokens.dragHandle }]} />
            </View>

            <View style={styles.headerRow}>
              <Pressable
                onPress={handleHeaderLeft}
                accessibilityRole="button"
                accessibilityLabel={form.step === 1 ? 'Close modal' : 'Back to previous step'}
                style={({ pressed }) => [
                  styles.headerLeftBtn,
                  {
                    backgroundColor: tokens.sheetBg,
                    borderColor: tokens.border,
                    opacity: pressed ? 0.75 : 1,
                  },
                ]}
              >
                {form.step === 1 ? (
                  <X size={18} color={tokens.ink} strokeWidth={2.2} />
                ) : (
                  <ChevronLeft size={20} color={tokens.ink} strokeWidth={2.2} />
                )}
              </Pressable>

              <View style={styles.headerCenter}>
                <Text style={[styles.headerTitle, { color: tokens.ink }]}>
                  Create Study Group
                </Text>
                <Text style={[styles.headerSubtitle, { color: tokens.tealText }]}>
                  {subtitleText}
                </Text>
              </View>

              <View style={[styles.stepBadgePill, { backgroundColor: tokens.tealLight }]}>
                <Text style={[styles.stepBadgeText, { color: tokens.tealText }]}>
                  {form.step} / 3
                </Text>
              </View>
            </View>

            {/* 3-Segment Progress Bar */}
            <View style={styles.progressRow}>
              {[1, 2, 3].map((segment) => {
                const active = segment <= form.step;
                return (
                  <View
                    key={segment}
                    style={[
                      styles.progressSegment,
                      {
                        backgroundColor: active ? tokens.teal : tokens.inactiveSegment,
                      },
                    ]}
                  />
                );
              })}
            </View>
          </Pressable>

          {/* Scrollable Body + Inline CTA */}
          <ScrollView
            ref={bodyScrollRef}
            style={styles.bodyScroll}
            contentContainerStyle={{
              paddingHorizontal: 16,
              paddingTop: 16,
              paddingBottom: isKeyboardOpen ? keyboardHeight + 24 : Math.max(insets.bottom, 20),
            }}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
            showsVerticalScrollIndicator={false}
            scrollEventThrottle={16}
            onScroll={(e) => {
              scrollOffsetRef.current = e.nativeEvent.contentOffset.y;
            }}
          >
            <View ref={contentRef} collapsable={false}>
              <Pressable accessible={false} onPress={dismissKeyboard}>
                <Animated.View
                  style={{
                    opacity: stepOpacity,
                    transform: [{ translateX: stepTranslateX }],
                  }}
                >
                  {form.step === 1 && (
                    <View style={styles.stepStack}>
                      {/* Card 1: Group Name & Password */}
                      <View
                        collapsable={false}
                        style={[
                          styles.card,
                          { backgroundColor: tokens.cardBg, borderColor: tokens.border },
                        ]}
                      >
                        <View
                          ref={(el) => {
                            fieldRefs.current.name = el;
                          }}
                          collapsable={false}
                          style={styles.fieldBlock}
                        >
                          <Text style={[styles.fieldLabel, { color: tokens.secondaryText }]}>
                            GROUP NAME *
                          </Text>
                          <TextInput
                            ref={nameInputRef}
                            value={form.name}
                            onChangeText={(text) => {
                              setForm((prev) => ({ ...prev, name: text }));
                              if (
                                step1Error === 'Please enter a group name to continue.' &&
                                text.trim().length > 0
                              ) {
                                setStep1Error(null);
                              }
                            }}
                            onFocus={() => onFieldFocus('name')}
                            onSubmitEditing={() => passwordInputRef.current?.focus()}
                            submitBehavior="submit"
                            maxLength={40}
                            placeholder="Enter group name"
                            placeholderTextColor={tokens.muted}
                            style={[styles.textInput, { color: tokens.ink }]}
                            returnKeyType="next"
                          />
                        </View>

                        <View style={[styles.hairline, { backgroundColor: tokens.divider }]} />

                        <View
                          ref={(el) => {
                            fieldRefs.current.password = el;
                          }}
                          collapsable={false}
                          style={styles.fieldBlock}
                        >
                          <Text style={[styles.fieldLabel, { color: tokens.secondaryText }]}>
                            PASSWORD (OPTIONAL)
                          </Text>
                          <View style={styles.passwordRow}>
                            <TextInput
                              ref={passwordInputRef}
                              value={form.password}
                              onChangeText={(text) =>
                                setForm((prev) => ({ ...prev, password: text }))
                              }
                              onFocus={() => onFieldFocus('password')}
                              onSubmitEditing={() => {
                                passwordInputRef.current?.blur();
                                dismissKeyboard();
                              }}
                              returnKeyType="done"
                              maxLength={24}
                              placeholder="Optional password"
                              placeholderTextColor={tokens.muted}
                              secureTextEntry={!showPassword}
                              style={[styles.textInput, { flex: 1, color: tokens.ink }]}
                            />
                            <Pressable
                              onPress={() => setShowPassword((prev) => !prev)}
                              accessibilityRole="button"
                              accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                              hitSlop={8}
                              style={styles.eyeBtn}
                            >
                              {showPassword ? (
                                <EyeOff size={18} color={tokens.secondaryText} />
                              ) : (
                                <Eye size={18} color={tokens.secondaryText} />
                              )}
                            </Pressable>
                          </View>
                        </View>
                      </View>

                      {/* Inline Validation Error Row */}
                      {step1Error && (
                        <View
                          accessibilityRole="alert"
                          style={[
                            styles.errorRow,
                            { backgroundColor: tokens.dangerBg },
                          ]}
                        >
                          <AlertCircle size={15} color={tokens.danger} />
                          <Text style={[styles.errorText, { color: tokens.danger }]}>
                            {step1Error}
                          </Text>
                        </View>
                      )}

                      {/* Card 2: Three Interactive Selector Rows */}
                      <View
                        style={[
                          styles.card,
                          { backgroundColor: tokens.cardBg, borderColor: tokens.border },
                        ]}
                      >
                        {/* Row 1: Category */}
                        <Pressable
                          onPress={() => openSubPicker('category')}
                          accessibilityRole="button"
                          accessibilityLabel="Select Category"
                          style={({ pressed }) => [
                            styles.selectorRow,
                            { opacity: pressed ? 0.72 : 1 },
                          ]}
                        >
                          <View
                            style={[
                              styles.selectorIconBadge,
                              { backgroundColor: isDark ? 'rgba(43, 110, 99, 0.22)' : '#E8F3F1' },
                            ]}
                          >
                            <Tag size={16} color={tokens.tealText} />
                          </View>
                          <Text style={[styles.selectorLabel, { color: tokens.ink }]}>
                            Category
                          </Text>
                          <View style={styles.selectorRight}>
                            {form.category ? (
                              <Text
                                numberOfLines={1}
                                style={[styles.selectorValueText, { color: tokens.ink }]}
                              >
                                {form.category}
                              </Text>
                            ) : (
                              <Text style={[styles.selectorPlaceholder, { color: tokens.muted }]}>
                                Select
                              </Text>
                            )}
                            <ChevronRight size={17} color={tokens.muted} />
                          </View>
                        </Pressable>

                        <View style={[styles.hairline, { backgroundColor: tokens.divider }]} />

                        {/* Row 2: Daily goal time */}
                        <Pressable
                          onPress={() => openSubPicker('goal')}
                          accessibilityRole="button"
                          accessibilityLabel="Select Daily goal time"
                          style={({ pressed }) => [
                            styles.selectorRow,
                            { opacity: pressed ? 0.72 : 1 },
                          ]}
                        >
                          <View
                            style={[
                              styles.selectorIconBadge,
                              { backgroundColor: isDark ? 'rgba(37, 99, 235, 0.22)' : '#EFF6FF' },
                            ]}
                          >
                            <Clock size={16} color={isDark ? '#60A5FA' : '#2563EB'} />
                          </View>
                          <Text style={[styles.selectorLabel, { color: tokens.ink }]}>
                            Daily goal time
                          </Text>
                          <View style={styles.selectorRight}>
                            {form.dailyGoal !== null ? (
                              <View style={[styles.valuePill, { backgroundColor: tokens.tealLight }]}>
                                <Text style={[styles.valuePillText, { color: tokens.tealText }]}>
                                  {form.dailyGoal}h
                                </Text>
                              </View>
                            ) : (
                              <Text style={[styles.selectorPlaceholder, { color: tokens.muted }]}>
                                Select
                              </Text>
                            )}
                            <ChevronRight size={17} color={tokens.muted} />
                          </View>
                        </Pressable>

                        <View style={[styles.hairline, { backgroundColor: tokens.divider }]} />

                        {/* Row 3: Capacity */}
                        <Pressable
                          onPress={() => openSubPicker('capacity')}
                          accessibilityRole="button"
                          accessibilityLabel="Select Capacity"
                          style={({ pressed }) => [
                            styles.selectorRow,
                            { opacity: pressed ? 0.72 : 1 },
                          ]}
                        >
                          <View
                            style={[
                              styles.selectorIconBadge,
                              { backgroundColor: isDark ? 'rgba(99, 102, 241, 0.22)' : '#EEF2FF' },
                            ]}
                          >
                            <Users size={16} color={isDark ? '#A5B4FC' : '#4F46E5'} />
                          </View>
                          <Text style={[styles.selectorLabel, { color: tokens.ink }]}>
                            Capacity
                          </Text>
                          <View style={styles.selectorRight}>
                            {form.capacity !== null ? (
                              <View style={[styles.valuePill, { backgroundColor: tokens.tealLight }]}>
                                <Text style={[styles.valuePillText, { color: tokens.tealText }]}>
                                  {form.capacity} people
                                </Text>
                              </View>
                            ) : (
                              <Text style={[styles.selectorPlaceholder, { color: tokens.muted }]}>
                                Select
                              </Text>
                            )}
                            <ChevronRight size={17} color={tokens.muted} />
                          </View>
                        </Pressable>
                      </View>

                      {/* Card 3: Group Introduction */}
                      <View
                        ref={(el) => {
                          fieldRefs.current.intro = el;
                        }}
                        collapsable={false}
                        style={[
                          styles.card,
                          { backgroundColor: tokens.cardBg, borderColor: tokens.border, padding: 16 },
                        ]}
                      >
                        <View style={styles.introHeaderRow}>
                          <Text style={[styles.fieldLabel, { color: tokens.secondaryText }]}>
                            GROUP INTRODUCTION
                          </Text>
                          <Text style={[styles.charCount, { color: tokens.muted }]}>
                            {form.intro.length}/200
                          </Text>
                        </View>
                        <TextInput
                          value={form.intro}
                          onChangeText={(text) => setForm((prev) => ({ ...prev, intro: text }))}
                          onFocus={() => onFieldFocus('intro')}
                          onContentSizeChange={() => {
                            if (focusedKeyRef.current === 'intro') {
                              scrollFieldIntoView('intro');
                            }
                          }}
                          multiline
                          numberOfLines={3}
                          maxLength={200}
                          textAlignVertical="top"
                          placeholder="Write a short introduction for your group..."
                          placeholderTextColor={tokens.muted}
                          style={[styles.introInput, { color: tokens.ink }]}
                        />
                      </View>
                    </View>
                  )}

                {form.step === 2 && (
                  <View style={styles.stepStack}>
                    <View style={styles.step2Header}>
                      <Text style={[styles.step2Title, { color: tokens.ink }]}>
                        Select a join method.
                      </Text>
                      <Text style={[styles.step2Subtitle, { color: tokens.muted }]}>
                        Control how learners can enter your Study Sakha group.
                      </Text>
                    </View>

                    {(
                      [
                        {
                          id: 'instant' as const,
                          title: 'Join now',
                          description: 'Anyone can join.',
                          Icon: Zap,
                        },
                        {
                          id: 'approval' as const,
                          title: 'Join after approval',
                          description: 'You need approval from the group leader to join.',
                          Icon: ShieldCheck,
                        },
                      ] as const
                    ).map((option) => {
                      const active = form.joinMethod === option.id;
                      return (
                        <Pressable
                          key={option.id}
                          onPress={() => handleSelectJoinMethod(option.id)}
                          accessibilityRole="radio"
                          accessibilityState={{ selected: active }}
                          accessibilityLabel={option.title}
                          style={({ pressed }) => [
                            styles.radioCard,
                            {
                              borderColor: active ? tokens.teal : tokens.border,
                              backgroundColor: active ? tokens.activeCardBg : tokens.cardBg,
                              opacity: pressed ? 0.9 : 1,
                            },
                          ]}
                        >
                          <View
                            style={[
                              styles.radioIconBox,
                              {
                                backgroundColor: active ? tokens.teal : tokens.iconBoxIdleBg,
                              },
                            ]}
                          >
                            <option.Icon
                              size={20}
                              color={active ? '#FFFFFF' : tokens.secondaryText}
                            />
                          </View>

                          <View style={styles.radioTextCol}>
                            <Text style={[styles.radioTitle, { color: tokens.ink }]}>
                              {option.title}
                            </Text>
                            <Text style={[styles.radioDesc, { color: tokens.muted }]}>
                              {option.description}
                            </Text>
                          </View>

                          <View
                            style={[
                              styles.radioCircle,
                              {
                                borderColor: active ? tokens.teal : tokens.border,
                                backgroundColor: active ? tokens.teal : 'transparent',
                              },
                            ]}
                          >
                            {active && (
                              <Animated.View
                                style={[
                                  styles.radioInnerDot,
                                  { transform: [{ scale: radioDotScale }] },
                                ]}
                              />
                            )}
                          </View>
                        </Pressable>
                      );
                    })}
                  </View>
                )}

                {form.step === 3 && (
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
                          {form.iconType === 'image' && form.imageUri ? (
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
                                source={{ uri: form.imageUri }}
                                style={styles.previewImage}
                                resizeMode="cover"
                              />
                            </View>
                          ) : form.iconType === 'bitmoji' && form.bitmojiId ? (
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
                                id={form.bitmojiId}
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
                          {form.name.trim() || 'Study Group'}
                        </Text>
                        <Text
                          numberOfLines={1}
                          style={[styles.previewMeta, { color: tokens.muted }]}
                        >
                          {form.dailyGoal ?? 0}h/day • {form.capacity ?? 0} people •{' '}
                          {form.joinMethod === 'approval' ? 'Approval' : 'Instant'}
                        </Text>
                        <Text
                          numberOfLines={2}
                          style={[styles.previewReaction, { color: tokens.tealText }]}
                        >
                          {previewReactionText}
                        </Text>
                      </View>

                      <View
                        pointerEvents={form.iconType === 'bitmoji' ? 'auto' : 'none'}
                        style={[
                          styles.auraCol,
                          { opacity: form.iconType === 'bitmoji' ? 1 : 0.35 },
                        ]}
                      >
                        <Text style={[styles.auraHeading, { color: tokens.secondaryText }]}>
                          BACKDROP
                        </Text>
                        <View style={styles.auraGrid}>
                          {BITMOJI_AURAS.map((aura, index) => {
                            const active = form.auraIndex === index;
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
                          form.iconType === 'image' ? 'Change photo' : 'Upload image'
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
                          {form.iconType === 'image' ? 'Change photo' : 'Upload image'}
                        </Text>
                      </Pressable>

                      {form.iconType === 'image' && form.imageUri && (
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
                      ref={(el) => {
                        fieldRefs.current.bitmojiSearch = el;
                      }}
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
                        onFocus={() => onFieldFocus('bitmojiSearch')}
                        onSubmitEditing={dismissKeyboard}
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
                        const active = form.bitmojiFilter === cat;
                        return (
                          <Pressable
                            key={cat}
                            onPress={() =>
                              setForm((prev) => ({ ...prev, bitmojiFilter: cat }))
                            }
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
                                { color: active ? '#FFFFFF' : tokens.secondaryText },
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
                            setForm((prev) => ({ ...prev, bitmojiFilter: 'All' }));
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
                            selected={form.iconType === 'bitmoji' && form.bitmojiId === item.id}
                            auraIndex={form.auraIndex}
                            isDark={isDark}
                            tokens={tokens}
                            onSelect={handleSelectBitmoji}
                          />
                        ))}
                      </View>
                    )}
                  </View>
                )}
              </Animated.View>

              {/* Inline Scrollable CTA directly below active step content */}
              <View style={styles.inlineCtaWrap}>
                {form.step === 1 && (
                  <Pressable
                    onPress={handleStep1Next}
                    accessibilityRole="button"
                    accessibilityLabel="Next 1/3"
                    style={({ pressed }) => [
                      styles.footerCta,
                      {
                        backgroundColor: pressed ? tokens.tealDark : tokens.teal,
                      },
                    ]}
                  >
                    <Text style={styles.footerCtaText}>Next 1/3</Text>
                    <ArrowRight size={18} color="#FFFFFF" strokeWidth={2.3} />
                  </Pressable>
                )}

                {form.step === 2 && (
                  <Pressable
                    disabled={step2Disabled}
                    onPress={() => {
                      dismissKeyboard();
                      setForm((prev) => ({ ...prev, step: 3 }));
                    }}
                    accessibilityRole="button"
                    accessibilityLabel="Next 2/3"
                    accessibilityState={{ disabled: step2Disabled }}
                    style={({ pressed }) => [
                      styles.footerCta,
                      {
                        backgroundColor: step2Disabled
                          ? tokens.disabledBg
                          : pressed
                          ? tokens.tealDark
                          : tokens.teal,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.footerCtaText,
                        step2Disabled && { color: tokens.disabledText },
                      ]}
                    >
                      Next 2/3
                    </Text>
                    {!step2Disabled && (
                      <ArrowRight size={18} color="#FFFFFF" strokeWidth={2.3} />
                    )}
                  </Pressable>
                )}

                {form.step === 3 && (
                  <Pressable
                    disabled={step3Disabled}
                    onPress={() => {
                      dismissKeyboard();
                      void handleCreateSubmit();
                    }}
                    accessibilityRole="button"
                    accessibilityLabel="Create Study Group 3/3"
                    accessibilityState={{ disabled: step3Disabled, busy: submitting }}
                    style={({ pressed }) => [
                      styles.footerCta,
                      {
                        backgroundColor: step3Disabled
                          ? tokens.disabledBg
                          : isDark
                          ? pressed
                            ? tokens.tealDark
                            : tokens.teal
                          : '#182026',
                        opacity: pressed && !step3Disabled ? 0.92 : 1,
                      },
                    ]}
                  >
                    {submitting && <ActivityIndicator size="small" color="#FFFFFF" />}
                    <Text
                      style={[
                        styles.footerCtaText,
                        step3Disabled && { color: tokens.disabledText },
                      ]}
                    >
                      {submitting ? 'Creating...' : 'Create Study Group 3/3'}
                    </Text>
                  </Pressable>
                )}
              </View>
            </Pressable>
          </View>
        </ScrollView>

            {/* Nested Sub-Picker Overlay (Category / Daily Goal / Capacity) */}
            {activeSubPicker !== null && (
              <View style={styles.subPickerOverlay}>
                <Pressable
                  style={[styles.subPickerBackdrop, { backgroundColor: tokens.backdrop }]}
                  onPress={() => setActiveSubPicker(null)}
                />
                <View
                  style={[
                    styles.subPickerSheet,
                    {
                      backgroundColor: tokens.cardBg,
                      paddingBottom: Math.max(insets.bottom, 18),
                    },
                  ]}
                >
                  <View style={[styles.subPickerHeader, { borderBottomColor: tokens.divider }]}>
                    <Text style={[styles.subPickerTitle, { color: tokens.ink }]}>
                      {activeSubPicker === 'category'
                        ? 'Category'
                        : activeSubPicker === 'goal'
                        ? 'Daily goal time'
                        : 'Capacity'}
                    </Text>
                    <Pressable
                      onPress={() => setActiveSubPicker(null)}
                      accessibilityRole="button"
                      accessibilityLabel="Done"
                      style={[styles.donePillBtn, { backgroundColor: tokens.tealLight }]}
                    >
                      <Text style={[styles.donePillText, { color: tokens.tealText }]}>Done</Text>
                    </Pressable>
                  </View>

                  {activeSubPicker === 'category' && (
                    <ScrollView
                      style={styles.categoryScroll}
                      showsVerticalScrollIndicator={false}
                      keyboardShouldPersistTaps="handled"
                    >
                      {STUDY_CATEGORIES.map((category, idx) => {
                        const selected = form.category === category;
                        return (
                          <Pressable
                            key={category}
                            onPress={() => {
                              setForm((prev) => ({ ...prev, category }));
                              if (step1Error === 'Please select a category to continue.') {
                                setStep1Error(null);
                              }
                              setActiveSubPicker(null);
                            }}
                            accessibilityRole="button"
                            accessibilityState={{ selected }}
                            style={({ pressed }) => [
                              styles.categoryOptionRow,
                              {
                                backgroundColor: selected
                                  ? tokens.tealLight
                                  : pressed
                                  ? tokens.sheetBg
                                  : 'transparent',
                                borderBottomColor: tokens.divider,
                                borderBottomWidth: idx < STUDY_CATEGORIES.length - 1 ? 1 : 0,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.categoryOptionText,
                                {
                                  color: selected ? tokens.tealText : tokens.ink,
                                  fontWeight: selected ? '700' : '500',
                                },
                              ]}
                            >
                              {category}
                            </Text>
                            {selected && <Check size={18} color={tokens.teal} strokeWidth={2.5} />}
                          </Pressable>
                        );
                      })}
                    </ScrollView>
                  )}

                  {activeSubPicker === 'goal' && (
                    <View style={styles.pickerBody}>
                      <View style={styles.readoutCenter}>
                        <Text
                          style={[
                            styles.goalReadout,
                            { color: form.dailyGoal === null ? tokens.muted : tokens.teal },
                          ]}
                        >
                          {form.dailyGoal === null ? '--' : `${form.dailyGoal}h`}
                        </Text>
                        <Text style={[styles.pickerSubtext, { color: tokens.secondaryText }]}>
                          Minimum daily focus target per member
                        </Text>
                      </View>

                      <View style={styles.sliderSection}>
                        <RangeSlider
                          value={form.dailyGoal}
                          min={1}
                          max={16}
                          step={1}
                          trackBg={tokens.inactiveSegment}
                          activeColor={tokens.teal}
                          accessibilityLabel="Daily goal hours slider"
                          onChange={(val) => {
                            setForm((prev) => ({ ...prev, dailyGoal: val }));
                            if (step1Error === 'Please select a daily goal time to continue.') {
                              setStep1Error(null);
                            }
                          }}
                        />
                        <View style={styles.sliderTickRow}>
                          <Text style={[styles.sliderTick, { color: tokens.muted }]}>1h</Text>
                          <Text style={[styles.sliderTick, { color: tokens.muted }]}>8h</Text>
                          <Text style={[styles.sliderTick, { color: tokens.muted }]}>16h</Text>
                        </View>
                      </View>

                      <View style={styles.presetsWrap}>
                        {GOAL_PRESETS.map((preset) => {
                          const active = form.dailyGoal === preset;
                          return (
                            <Pressable
                              key={preset}
                              onPress={() => {
                                setForm((prev) => ({ ...prev, dailyGoal: preset }));
                                if (step1Error === 'Please select a daily goal time to continue.') {
                                  setStep1Error(null);
                                }
                              }}
                              accessibilityRole="button"
                              accessibilityState={{ selected: active }}
                              style={[
                                styles.presetChip,
                                {
                                  backgroundColor: active ? tokens.teal : tokens.sheetBg,
                                  borderColor: active ? tokens.teal : tokens.border,
                                },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.presetChipText,
                                  { color: active ? '#FFFFFF' : tokens.ink },
                                ]}
                              >
                                {preset}h
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>
                  )}

                  {activeSubPicker === 'capacity' && (
                    <View style={styles.pickerBody}>
                      <View style={styles.stepperRow}>
                        <Pressable
                          onPress={() => {
                            setForm((prev) => ({
                              ...prev,
                              capacity:
                                prev.capacity === null ? 2 : Math.max(2, prev.capacity - 1),
                            }));
                            if (step1Error === 'Please select group capacity to continue.') {
                              setStep1Error(null);
                            }
                          }}
                          accessibilityRole="button"
                          accessibilityLabel="Decrease capacity"
                          style={[
                            styles.stepperBtn,
                            { backgroundColor: tokens.sheetBg, borderColor: tokens.border },
                          ]}
                        >
                          <Text style={[styles.stepperBtnText, { color: tokens.ink }]}>−</Text>
                        </Pressable>

                        <View style={styles.stepperReadoutBox}>
                          <Text
                            style={[
                              styles.goalReadout,
                              { color: form.capacity === null ? tokens.muted : tokens.teal },
                            ]}
                          >
                            {form.capacity === null ? '--' : `${form.capacity}`}
                          </Text>
                          {form.capacity !== null && (
                            <Text style={[styles.stepperUnit, { color: tokens.secondaryText }]}>
                              people
                            </Text>
                          )}
                        </View>

                        <Pressable
                          onPress={() => {
                            setForm((prev) => ({
                              ...prev,
                              capacity:
                                prev.capacity === null ? 2 : Math.min(50, prev.capacity + 1),
                            }));
                            if (step1Error === 'Please select group capacity to continue.') {
                              setStep1Error(null);
                            }
                          }}
                          accessibilityRole="button"
                          accessibilityLabel="Increase capacity"
                          style={[
                            styles.stepperBtn,
                            { backgroundColor: tokens.sheetBg, borderColor: tokens.border },
                          ]}
                        >
                          <Text style={[styles.stepperBtnText, { color: tokens.ink }]}>+</Text>
                        </Pressable>
                      </View>

                      <View style={styles.sliderSection}>
                        <RangeSlider
                          value={form.capacity}
                          min={2}
                          max={50}
                          step={1}
                          trackBg={tokens.inactiveSegment}
                          activeColor={tokens.teal}
                          accessibilityLabel="Group capacity slider"
                          onChange={(val) => {
                            setForm((prev) => ({ ...prev, capacity: val }));
                            if (step1Error === 'Please select group capacity to continue.') {
                              setStep1Error(null);
                            }
                          }}
                        />
                        <View style={styles.sliderTickRow}>
                          <Text style={[styles.sliderTick, { color: tokens.muted }]}>2</Text>
                          <Text style={[styles.sliderTick, { color: tokens.muted }]}>25</Text>
                          <Text style={[styles.sliderTick, { color: tokens.muted }]}>50</Text>
                        </View>
                      </View>

                      <View style={styles.presetsWrap}>
                        {CAPACITY_PRESETS.map((preset) => {
                          const active = form.capacity === preset;
                          return (
                            <Pressable
                              key={preset}
                              onPress={() => {
                                setForm((prev) => ({ ...prev, capacity: preset }));
                                if (step1Error === 'Please select group capacity to continue.') {
                                  setStep1Error(null);
                                }
                              }}
                              accessibilityRole="button"
                              accessibilityState={{ selected: active }}
                              style={[
                                styles.presetChip,
                                {
                                  backgroundColor: active ? tokens.teal : tokens.sheetBg,
                                  borderColor: active ? tokens.teal : tokens.border,
                                },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.presetChipText,
                                  { color: active ? '#FFFFFF' : tokens.ink },
                                ]}
                              >
                                {preset}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>
                  )}
                </View>
              </View>
            )}
          </Animated.View>
      </View>
    </Modal>
  );
};

const FONT_SANS = Platform.OS === 'web' ? "'Inter', system-ui, -apple-system, sans-serif" : undefined;

const styles = StyleSheet.create({
  modalRoot: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  sheetContainer: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    overflow: 'hidden',
  },
  headerSurface: {
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 14,
    borderBottomWidth: 1,
  },
  dragHandleRow: {
    alignItems: 'center',
    marginBottom: 12,
  },
  dragHandle: {
    width: 44,
    height: 6,
    borderRadius: 3,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  headerLeftBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
  },
  headerTitle: {
    fontFamily: FONT_SANS,
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  headerSubtitle: {
    fontFamily: FONT_SANS,
    fontSize: 11,
    fontWeight: '500',
    marginTop: 2,
  },
  stepBadgePill: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  stepBadgeText: {
    fontFamily: FONT_SANS,
    fontSize: 12,
    fontWeight: '700',
  },
  progressRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 14,
  },
  progressSegment: {
    flex: 1,
    height: 6,
    borderRadius: 999,
  },
  bodyScroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
  inlineCtaWrap: {
    marginTop: 20,
  },
  stepStack: {
    gap: 14,
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  fieldBlock: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 6,
  },
  fieldLabel: {
    fontFamily: FONT_SANS,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  textInput: {
    fontFamily: FONT_SANS,
    fontSize: 15,
    fontWeight: '600',
    paddingVertical: 2,
  },
  passwordRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  eyeBtn: {
    padding: 4,
  },
  hairline: {
    height: 1,
    width: '100%',
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
  },
  errorText: {
    fontFamily: FONT_SANS,
    fontSize: 12,
    fontWeight: '500',
    flex: 1,
  },
  selectorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 13,
    gap: 12,
  },
  selectorIconBadge: {
    width: 32,
    height: 32,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectorLabel: {
    fontFamily: FONT_SANS,
    fontSize: 14.5,
    fontWeight: '600',
  },
  selectorRight: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 6,
    minWidth: 0,
  },
  selectorPlaceholder: {
    fontFamily: FONT_SANS,
    fontSize: 13.5,
    fontWeight: '500',
  },
  selectorValueText: {
    fontFamily: FONT_SANS,
    fontSize: 13.5,
    fontWeight: '600',
    flexShrink: 1,
    textAlign: 'right',
  },
  valuePill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  valuePillText: {
    fontFamily: FONT_SANS,
    fontSize: 12.5,
    fontWeight: '700',
  },
  introHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  charCount: {
    fontFamily: FONT_SANS,
    fontSize: 11,
    fontWeight: '500',
  },
  introInput: {
    fontFamily: FONT_SANS,
    fontSize: 14,
    fontWeight: '400',
    minHeight: 74,
    lineHeight: 20,
  },
  step2Header: {
    gap: 4,
    paddingHorizontal: 2,
    marginBottom: 2,
  },
  step2Title: {
    fontFamily: FONT_SANS,
    fontSize: 21,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  step2Subtitle: {
    fontFamily: FONT_SANS,
    fontSize: 12,
    fontWeight: '400',
  },
  radioCard: {
    borderRadius: 16,
    borderWidth: 2,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  radioIconBox: {
    width: 44,
    height: 44,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioTextCol: {
    flex: 1,
    gap: 3,
  },
  radioTitle: {
    fontFamily: FONT_SANS,
    fontSize: 15.5,
    fontWeight: '700',
  },
  radioDesc: {
    fontFamily: FONT_SANS,
    fontSize: 12,
    fontWeight: '400',
    lineHeight: 17,
  },
  radioCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioInnerDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#FFFFFF',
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
  footerCta: {
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  footerCtaText: {
    fontFamily: FONT_SANS,
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  subPickerOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    justifyContent: 'flex-end',
    zIndex: 50,
  },
  subPickerBackdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  subPickerSheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    maxHeight: '78%',
    overflow: 'hidden',
  },
  subPickerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  subPickerTitle: {
    fontFamily: FONT_SANS,
    fontSize: 16,
    fontWeight: '700',
  },
  donePillBtn: {
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  donePillText: {
    fontFamily: FONT_SANS,
    fontSize: 13,
    fontWeight: '700',
  },
  categoryScroll: {
    maxHeight: 380,
  },
  categoryOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    gap: 12,
  },
  categoryOptionText: {
    fontFamily: FONT_SANS,
    fontSize: 14,
    flex: 1,
  },
  pickerBody: {
    padding: 20,
    gap: 18,
  },
  readoutCenter: {
    alignItems: 'center',
    gap: 4,
  },
  goalReadout: {
    fontFamily: FONT_SANS,
    fontSize: 36,
    fontWeight: '800',
  },
  pickerSubtext: {
    fontFamily: FONT_SANS,
    fontSize: 12.5,
    fontWeight: '500',
  },
  sliderSection: {
    gap: 4,
  },
  sliderTickRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  sliderTick: {
    fontFamily: FONT_SANS,
    fontSize: 11,
    fontWeight: '600',
  },
  presetsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
  },
  presetChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  presetChipText: {
    fontFamily: FONT_SANS,
    fontSize: 13,
    fontWeight: '700',
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 20,
  },
  stepperBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperBtnText: {
    fontFamily: FONT_SANS,
    fontSize: 20,
    fontWeight: '700',
  },
  stepperReadoutBox: {
    minWidth: 100,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
  },
  stepperUnit: {
    fontFamily: FONT_SANS,
    fontSize: 15,
    fontWeight: '600',
    marginTop: 8,
  },
});

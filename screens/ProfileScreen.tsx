/* eslint-disable react-hooks/refs, react-hooks/set-state-in-effect -- Preserves stable React Native Animated values and the sheet close animation lifecycle. */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  Easing,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import { File, Paths } from 'expo-file-system';
import { useNavigation } from '@react-navigation/native';
import type { AppNavigation } from '../lib/navigation';
import { Shell, useLayout } from '../components/Shell';
import { ResponsiveContainer, SplitView } from '../components/layout';
import { useResponsiveLayout } from '../study-sakha-design-system-native/src/theme/tokens/dimensions';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  getExamCardWidth,
  getProfileContentMaxWidth,
} from '../lib/profileLayout';
import { dayKey, getDisplayName, useStore } from '../lib/store';
import {
  SSDSAvatar,
  SSDSBadge,
  SSDSButton,
  SSDSCard,
  SSDSDivider,
  SSDSIcon,
  SSDSIconButton,
  SSDSProgressBar,
  SSDSRow,
  SSDSSegmentedControl,
  SSDSStack,
  SSDSSurface,
  SSDSSwitch,
  SSDSText,
  SSDSTextInput,
  SSDSToast,
  useSSDSTheme,
} from '../lib/ssds';
import { EXAM_ID_BY_FOCUS } from '../lib/examCatalog';
import Svg, { Circle } from 'react-native-svg';
import {
  ArrowRight,
  ArrowUpRight,
  Award,
  BadgeCheck,
  BookOpen,
  Cake,
  Camera,
  ChartNoAxesCombined,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Contrast,
  FileText,
  Flame,
  GraduationCap,
  HelpCircle,
  LogOut,
  Mail,
  MapPin,
  Medal,
  Pencil,
  Phone,
  Plus,
  Repeat,
  ShieldCheck,
  Sparkles,
  Sunrise,
  Target,
  TrendingUp,
  Trophy,
  UserCheck,
  UserRound,
  X,
  Zap,
  type LucideIcon,
} from 'lucide-react-native';

// ============================================================================
// TYPES & INTERFACES
// ============================================================================

type TabKey = 'overview' | 'stats' | 'account';
type SheetKey = 'edit' | 'focus' | 'badges' | null;

interface ExamOption {
  id: string;
  label: string;
  desc: string;
}

interface ProfileState {
  name: string;
  email: string;
  birthday: string;
  phone: string;
  city: string;
  focus: string;
  studyMins: number;
  dailyGoal: number;
  photoUri?: string;
}

interface AnimatedBottomSheetProps {
  visible: boolean;
  onClose: () => void;
  maxHeightRatio?: number;
  children: React.ReactNode;
}

// ============================================================================
// CONSTANTS & HELPERS
// ============================================================================

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const HERO_RING_CIRCUMFERENCE = 194.77; // 2 * Math.PI * 31

const EXAM_OPTIONS: ExamOption[] = [
  { id: 'UPSC', label: 'UPSC CSE', desc: 'Civil Services & IAS' },
  { id: 'RAS', label: 'RAS', desc: 'Rajasthan Admin Services' },
  { id: 'RPSC/RSSB', label: 'RPSC / RSSB', desc: 'State Govt. Exams' },
  { id: 'SSC', label: 'SSC', desc: 'CGL, CHSL & GD' },
  { id: 'Banking', label: 'Banking', desc: 'IBPS, SBI & RBI' },
  { id: 'NEET', label: 'NEET', desc: 'Medical Entrance' },
];

const BADGE_ICON_MAP: Record<string, LucideIcon> = {
  b1: Sunrise,
  b2: Zap,
  b3: BookOpen,
  b4: Target,
  b5: Trophy,
  b6: FileText,
};

function getBadgeIcon(badgeId?: string): LucideIcon {
  return (badgeId && BADGE_ICON_MAP[badgeId]) || Medal;
}

function formatDisplayDate(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const [y, m, d] = trimmed.split('-');
    return `${d}/${m}/${y}`;
  }
  return trimmed;
}

function getInitials(name: string): string {
  return (
    name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((word) => word[0].toUpperCase())
      .join('') || 'U'
  );
}

// ============================================================================
// REUSABLE ANIMATED BOTTOM SHEET COMPONENT
// ============================================================================

const AnimatedBottomSheet: React.FC<AnimatedBottomSheetProps> = ({
  visible,
  onClose,
  maxHeightRatio = 0.9,
  children,
}) => {
  const { height: screenHeight } = useWindowDimensions();
  const { isTabletOrLarger, isShortViewport } = useResponsiveLayout();
  const screenHeightRef = useRef(screenHeight);
  screenHeightRef.current = screenHeight;
  const [mounted, setMounted] = useState(visible);
  const backdropOpacity = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(screenHeight)).current;
  const { tokens } = useSSDSTheme();

  useEffect(() => {
    if (visible) {
      setMounted(true);
      Animated.parallel([
        Animated.timing(backdropOpacity, {
          toValue: 1,
          duration: tokens.motion.reducedMotion ? 0 : 250,
          useNativeDriver: true,
        }),
        Animated.timing(translateY, {
          toValue: 0,
          duration: tokens.motion.reducedMotion ? 0 : 320,
          easing: Easing.bezier(0.22, 1, 0.36, 1),
          useNativeDriver: true,
        }),
      ]).start();
    } else if (mounted) {
      Animated.parallel([
        Animated.timing(backdropOpacity, {
          toValue: 0,
          duration: tokens.motion.reducedMotion ? 0 : 220,
          useNativeDriver: true,
        }),
        Animated.timing(translateY, {
          toValue: screenHeightRef.current,
          duration: tokens.motion.reducedMotion ? 0 : 260,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start(() => {
        setMounted(false);
      });
    }
  }, [visible, mounted, backdropOpacity, translateY, tokens.motion.reducedMotion]);

  if (!mounted) return null;

  return (
    <Modal
      transparent
      visible={mounted}
      animationType="none"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View
        style={[
          styles.sheetOverlayRoot,
          isTabletOrLarger ? { justifyContent: 'center', paddingHorizontal: 24 } : undefined,
        ]}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose}>
          <Animated.View
            style={[styles.sheetBackdrop, { opacity: backdropOpacity }]}
          />
        </Pressable>

        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : Platform.OS === 'android' ? 'height' : undefined}
          style={[
            styles.sheetKeyboardWrapper,
            isTabletOrLarger ? { justifyContent: 'center' } : undefined,
          ]}
          pointerEvents="box-none"
        >
          <Animated.View
            style={[
              styles.sheetPanel,
              {
                backgroundColor: tokens.colors.surfaceElevated,
                borderTopColor: tokens.colors.border,
                borderTopLeftRadius: tokens.radius['2xl'],
                borderTopRightRadius: tokens.radius['2xl'],
                maxHeight: Math.round(screenHeight * (isShortViewport ? 0.92 : maxHeightRatio)),
                ...(isTabletOrLarger
                  ? {
                      maxWidth: 520,
                      width: '100%',
                      alignSelf: 'center',
                      borderRadius: tokens.radius['2xl'],
                    }
                  : {}),
                transform: [{ translateY }],
              },
            ]}
          >
            {!isTabletOrLarger ? (
              <View
                style={[
                  styles.sheetHandle,
                  { backgroundColor: tokens.colors.borderStrong },
                ]}
              />
            ) : null}
            {children}
          </Animated.View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
};

// ============================================================================
// MAIN SCREEN COMPONENT
// ============================================================================

export default function StudySakhaProfileScreen() {
  const nav = useNavigation<AppNavigation>();
  const {
    width: profileViewportWidth,
    height: profileViewportHeight,
  } = useWindowDimensions();
  const profileContentMaxWidth = getProfileContentMaxWidth(profileViewportWidth);
  const isCompactPhone = profileViewportWidth < 380;
  const { isMobile, isTabletOrLarger, isExpandedOrLarger, gutter } = useLayout();
  const resolvedProfileMaxWidth = isExpandedOrLarger
    ? 1120
    : isTabletOrLarger
      ? 760
      : profileContentMaxWidth;
  const insets = useSafeAreaInsets();
  // Switch Exam Focus sheet grid: two columns on narrow mobile screens, three
  // columns only when the viewport is wide enough for every card to keep a
  // comfortable minimum width. Card width accounts for sheet padding and
  // safe-area insets so cards never crush exam names/descriptions.
  const examCardWidth = getExamCardWidth(profileViewportWidth, {
    paddingLeft: Math.max(20, insets.left),
    paddingRight: Math.max(20, insets.right),
  });
  const focusSheetBodyStyle = useMemo(
    () => ({
      paddingLeft: Math.max(20, insets.left),
      paddingRight: Math.max(20, insets.right),
      paddingTop: 16,
      paddingBottom: Math.max(Platform.OS === 'ios' ? 32 : 24, insets.bottom),
    }),
    [insets],
  );
  const { state, badges, todayMinutes, streak, dispatch, saveProfile, signOut } = useStore();
  const { tokens } = useSSDSTheme();
  const isDark = tokens.isDark;

  const profile = useMemo<ProfileState>(() => ({
    name: getDisplayName(state.user),
    email: state.user?.email ?? '',
    birthday: state.user?.birthday ?? '',
    phone: state.user?.phoneNumber ?? '',
    city: state.user?.currentCity ?? '',
    focus: state.user?.examFocus?.trim() || state.user?.exam.toUpperCase() || 'UPSC',
    studyMins: Math.round(todayMinutes),
    dailyGoal: Math.max(1, state.settings.dailyGoalMin),
    photoUri: state.user?.photoUri,
  }), [state.settings.dailyGoalMin, state.user, todayMinutes]);

  const [activeTab, setActiveTab] = useState<TabKey>('overview');
  const [activeSheet, setActiveSheet] = useState<SheetKey>(null);

  // Edit Profile form draft state
  const [draftName, setDraftName] = useState<string>('');
  const [draftEmail, setDraftEmail] = useState<string>('');
  const [draftBirthday, setDraftBirthday] = useState<string>('');
  const [draftPhone, setDraftPhone] = useState<string>('');
  const [draftCity, setDraftCity] = useState<string>('');
  const [draftFocus, setDraftFocus] = useState<string>('UPSC');
  const [draftPhotoUri, setDraftPhotoUri] = useState<string | undefined>();
  const [savingProfile, setSavingProfile] = useState(false);

  // Toast state
  const [toastMessage, setToastMessage] = useState<string>('Saved!');
  const toastOpacity = useRef(new Animated.Value(0)).current;
  const toastTranslateY = useRef(new Animated.Value(8)).current;
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Animations (ring, pulse dot, today bar)
  const heroRingOffsetAnim = useRef(new Animated.Value(HERO_RING_CIRCUMFERENCE * 0.5)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const todayBarAnim = useRef(new Animated.Value(36)).current;

  const initials = useMemo(() => getInitials(profile.name), [profile.name]);
  const earnedBadges = badges.filter((badge) => badge.earned).length;
  const previewBadges = badges.filter((badge) => badge.id !== 'b3').slice(0, 3);
  const totalStudyMins = useMemo(
    () => Math.round(Object.values(state.studyLog).reduce((total, minutes) => total + minutes, 0)),
    [state.studyLog],
  );
  const highestTestPercentile = state.results.reduce(
    (highest, result) => Math.max(highest, result.percentile),
    0,
  );
  const completedTasksCount = useMemo(
    () => (state.plannerTasks ?? []).filter((task) => task.completedOn === task.targetDate).length,
    [state.plannerTasks],
  );

  const weeklyData = useMemo(() => {
    const now = new Date();
    const startOfWeek = new Date(now);
    startOfWeek.setDate(now.getDate() - ((now.getDay() + 6) % 7));
    return Array.from({ length: 7 }, (_, index) => {
      const date = new Date(startOfWeek);
      date.setDate(startOfWeek.getDate() + index);
      const key = dayKey(date);
      const minutes = Math.round(state.studyLog[key] ?? 0);
      return {
        key: `${key}-${index}`,
        label: key === dayKey(now) ? 'Today' : ['S', 'M', 'T', 'W', 'T', 'F', 'S'][date.getDay()],
        today: key === dayKey(now),
        minutes,
        height: Math.max(10, Math.min(100, Math.round((minutes / profile.dailyGoal) * 100))),
      };
    });
  }, [profile.dailyGoal, state.studyLog]);

  const completionData = useMemo(() => {
    const fields = [
      profile.name,
      profile.email,
      profile.focus,
      profile.birthday,
      profile.phone,
      profile.city,
    ];
    const filled = fields.filter(Boolean).length;
    const pct = Math.round((filled / fields.length) * 100);
    const missing: string[] = [];
    if (!profile.city) missing.push('city');
    if (!profile.phone) missing.push('phone');
    if (!profile.birthday) missing.push('birthday');
    return { pct, missing };
  }, [profile]);

  useEffect(() => {
    if (tokens.motion.reducedMotion) {
      pulseAnim.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 0.45,
          duration: 1000,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1000,
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulseAnim, tokens.motion.reducedMotion]);

  useEffect(() => {
    const targetOffset =
      HERO_RING_CIRCUMFERENCE - (HERO_RING_CIRCUMFERENCE * completionData.pct) / 100;

    Animated.timing(heroRingOffsetAnim, {
      toValue: targetOffset,
      duration: tokens.motion.reducedMotion ? 0 : 450,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
      useNativeDriver: false,
    }).start();
  }, [completionData.pct, heroRingOffsetAnim, tokens.motion.reducedMotion]);

  useEffect(() => {
    const today = weeklyData.find((day) => day.today);
    Animated.timing(todayBarAnim, {
      toValue: today?.height ?? 10,
      duration: tokens.motion.reducedMotion ? 0 : 450,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
      useNativeDriver: false,
    }).start();
  }, [todayBarAnim, tokens.motion.reducedMotion, weeklyData]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // ============================================================================
  // INTERACTION HANDLERS
  // ============================================================================

  const showToast = (msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }

    Animated.parallel([
      Animated.timing(toastOpacity, {
        toValue: 1,
        duration: 200,
        useNativeDriver: true,
      }),
      Animated.timing(toastTranslateY, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }),
    ]).start();

    toastTimerRef.current = setTimeout(() => {
      Animated.parallel([
        Animated.timing(toastOpacity, {
          toValue: 0,
          duration: 200,
          useNativeDriver: true,
        }),
        Animated.timing(toastTranslateY, {
          toValue: 8,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
    }, 2200);
  };

  const handleSwitchTab = (tab: TabKey) => {
    if (tab === activeTab) return;
    setActiveTab(tab);
  };

  const handleToggleDarkMode = () => {
    const next = !isDark;
    dispatch({ type: 'settings', patch: { themeMode: next ? 'dark' : 'light' } });
    showToast(next ? 'Dark mode enabled' : 'Light mode enabled');
  };

  const handleOpenSheet = (sheet: Exclude<SheetKey, null>) => {
    if (sheet === 'edit') {
      setDraftName(profile.name);
      setDraftEmail(profile.email);
      setDraftBirthday(profile.birthday);
      setDraftPhone(profile.phone);
      setDraftCity(profile.city);
      setDraftFocus(profile.focus);
      setDraftPhotoUri(profile.photoUri);
    }
    setActiveSheet(sheet);
  };

  const handleCloseSheet = () => {
    setActiveSheet(null);
  };

  const handleSetFocus = async (examId: string) => {
    if (savingProfile) return;
    setSavingProfile(true);
    try {
      const exam = EXAM_ID_BY_FOCUS[examId];
      const result = await saveProfile({
        examFocus: examId,
        ...(exam ? { exam } : {}),
      });
      if (!result.ok) {
        Alert.alert('Unable to update exam focus', result.error);
        return;
      }
      setDraftFocus(examId);
      setActiveSheet(null);
      showToast(`Exam focus switched to ${examId}`);
    } catch (error) {
      Alert.alert(
        'Unable to update exam focus',
        error instanceof Error ? error.message : 'Please try again.',
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSaveProfile = async () => {
    if (savingProfile) return;
    const trimmedName = draftName.trim();
    const trimmedEmail = draftEmail.trim() || profile.email;
    if (trimmedName.length < 2) {
      Alert.alert('Name required', 'Please enter at least two characters for your name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      Alert.alert('Email required', 'Enter a valid email address.');
      return;
    }

    setSavingProfile(true);
    try {
      const exam = EXAM_ID_BY_FOCUS[draftFocus];
      const result = await saveProfile({
        name: trimmedName,
        email: trimmedEmail,
        birthday: draftBirthday.trim(),
        phoneNumber: draftPhone.trim(),
        currentCity: draftCity.trim(),
        examFocus: draftFocus,
        photoUri: draftPhotoUri,
        ...(exam ? { exam } : {}),
      });
      if (!result.ok) {
        Alert.alert('Profile not saved', result.error);
        return;
      }
      setActiveSheet(null);
      showToast('Profile updated successfully');
      if (result.emailChangePending) {
        Alert.alert(
          'Check your email',
          'A confirmation link was sent before the new email address can be used.',
        );
      }
    } catch (error) {
      Alert.alert(
        'Profile not saved',
        error instanceof Error ? error.message : 'Unable to save profile changes.',
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChoosePhoto = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.75,
        base64: Platform.OS === 'web',
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      if (!asset) throw new Error('The image picker returned no selected photo.');
      if (Platform.OS === 'web') {
        if (!asset.base64) throw new Error('The selected photo could not be read by the browser.');
        setDraftPhotoUri(`data:${asset.mimeType ?? 'image/jpeg'};base64,${asset.base64}`);
      } else {
        const extension = asset.fileName?.split('.').pop()?.toLowerCase();
        const safeExtension =
          extension && ['jpg', 'jpeg', 'png', 'webp', 'heic'].includes(extension)
            ? extension
            : 'jpg';
        const destination = new File(
          Paths.document,
          `study-sakha-profile-${Date.now()}.${safeExtension}`,
        );
        await new File(asset.uri).copy(destination);
        setDraftPhotoUri(destination.uri);
      }
    } catch (error) {
      Alert.alert(
        'Unable to select profile photo',
        error instanceof Error ? error.message : 'Please try another image.',
      );
    }
  };

  const handleSignOut = () => {
    Alert.alert('Sign out?', 'You can sign back in at any time.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out',
        style: 'destructive',
        onPress: async () => {
          try {
            const result = await signOut();
            if (!result.ok) Alert.alert('Unable to sign out', result.error ?? 'Please try again.');
          } catch (error) {
            Alert.alert(
              'Unable to sign out',
              error instanceof Error ? error.message : 'Please try again.',
            );
          }
        },
      },
    ]);
  };

  const animatedTodayBarHeight = todayBarAnim.interpolate({
    inputRange: [0, 100],
    outputRange: ['0%', '100%'],
  });

  // Banner palette tokens (Blue-Teal-Amber restrained academic header)
  const bannerGradientColors: [string, string, string] = isDark
    ? [tokens.colors.surfaceElevated, tokens.colors.primaryLight, tokens.colors.secondaryLight]
    : [tokens.colors.primaryDark, tokens.colors.primary, tokens.colors.secondary];

  const bannerFg = isDark ? tokens.colors.textPrimary : '#FFFFFF';
  const bannerSubFg = isDark ? tokens.colors.textSecondary : 'rgba(255, 255, 255, 0.82)';
  const bannerGlassBg = isDark ? 'rgba(255, 255, 255, 0.06)' : 'rgba(255, 255, 255, 0.14)';
  const bannerGlassBorder = isDark ? tokens.colors.border : 'rgba(255, 255, 255, 0.22)';
  const bannerDividerColor = isDark ? tokens.colors.divider : 'rgba(255, 255, 255, 0.16)';
  const bannerRingTrack = isDark ? tokens.colors.borderStrong : 'rgba(255, 255, 255, 0.24)';
  const bannerRingStroke = isDark ? tokens.colors.secondary : '#73C7C0';

  // ============================================================================
  // RENDER
  // ============================================================================

  return (
    <Shell
      active="Profile"
      title=""
      scroll={false}
      contentPadding={0}
      preferCollapsedSidebar={isExpandedOrLarger}
    >
      <View style={[styles.safeArea, { backgroundColor: tokens.colors.background }]}>
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingHorizontal: isCompactPhone ? 12 : 16 },
          ]}
          showsVerticalScrollIndicator={false}
        >
          <ResponsiveContainer
            variant="wide"
            maxWidth={resolvedProfileMaxWidth}
            padded={false}
          >
            <SplitView
              testID="profile-split-view"
              splitAt="expanded"
              leftRatio={0.4}
              showDivider={false}
              gap={gutter}
              stackOnCompact
              leftPane={
                <View style={{ gap: 16 }}>
          {/* 1. SSDS HERO PROFILE BANNER */}
          <View
            testID="profile-hero-banner"
            style={[
              styles.heroCard,
              tokens.shadows.elevation2,
              {
                width: '100%',
                alignSelf: 'center',
                padding: isCompactPhone ? 14 : 20,
                borderRadius: tokens.radius['2xl'],
                borderWidth: 1,
                borderColor: isDark ? tokens.colors.border : tokens.colors.primaryDark,
                backgroundColor: isDark ? tokens.colors.surface : tokens.colors.primary,
              },
            ]}
          >
            <LinearGradient
              colors={bannerGradientColors}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={StyleSheet.absoluteFill}
              pointerEvents="none"
            />

            {/* Top Row: Avatar + Identity + Quick Edit */}
            <View style={styles.heroTopRow}>
              <View style={[styles.heroIdentityGroup, { gap: isCompactPhone ? 12 : 14 }]}>
                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={() => handleOpenSheet('edit')}
                  accessibilityRole="button"
                  accessibilityLabel="Change profile photo"
                  style={styles.heroAvatarWrapper}
                >
                  <Svg width={68} height={68} viewBox="0 0 68 68">
                    <Circle
                      cx={34}
                      cy={34}
                      r={31}
                      fill="none"
                      stroke={bannerRingTrack}
                      strokeWidth={3}
                    />
                    <AnimatedCircle
                      cx={34}
                      cy={34}
                      r={31}
                      fill="none"
                      stroke={bannerRingStroke}
                      strokeWidth={3}
                      strokeLinecap="round"
                      strokeDasharray={HERO_RING_CIRCUMFERENCE}
                      strokeDashoffset={heroRingOffsetAnim}
                      rotation={-90}
                      origin="34, 34"
                    />
                  </Svg>

                  <SSDSAvatar
                    name={profile.name || initials}
                    source={profile.photoUri ? { uri: profile.photoUri } : undefined}
                    size={58}
                    style={styles.heroAvatarInner}
                  />

                  <View
                    style={[
                      styles.heroCameraBadge,
                      {
                        backgroundColor: tokens.colors.surface,
                        borderColor: tokens.colors.border,
                      },
                    ]}
                  >
                    <SSDSIcon icon={Camera} size={12} color="primary" />
                  </View>
                </TouchableOpacity>

                <View style={styles.heroTextCol}>
                  <View style={styles.heroNameRow}>
                    <SSDSText
                      variant="SectionTitle"
                      color={bannerFg}
                      maxLines={2}
                      style={styles.heroName}
                    >
                      {profile.name}
                    </SSDSText>
                    <View
                      style={[
                        styles.rolePill,
                        {
                          backgroundColor: bannerGlassBg,
                          borderColor: bannerGlassBorder,
                        },
                      ]}
                    >
                      <SSDSText
                        variant="Overline"
                        color={isDark ? tokens.colors.primary : '#FFFFFF'}
                        style={styles.rolePillText}
                      >
                        {state.user?.role === 'admin' ? 'ADMIN' : 'LEARNER'}
                      </SSDSText>
                    </View>
                  </View>

                  {!!profile.email && (
                    <SSDSText
                      variant="Caption"
                      color={bannerSubFg}
                      maxLines={2}
                      style={styles.heroEmail}
                    >
                      {profile.email}
                    </SSDSText>
                  )}

                  {/* Interactive Exam Focus Selector */}
                  <TouchableOpacity
                    activeOpacity={0.8}
                    onPress={() => handleOpenSheet('focus')}
                    accessibilityRole="button"
                    accessibilityLabel={`Focus: ${profile.focus}. Tap to switch exam`}
                    style={[
                      styles.heroFocusPill,
                      {
                        backgroundColor: bannerGlassBg,
                        borderColor: bannerGlassBorder,
                      },
                    ]}
                  >
                    <Animated.View
                      style={[
                        styles.focusPulseDot,
                        {
                          backgroundColor: tokens.colors.secondary,
                          opacity: pulseAnim,
                        },
                      ]}
                    />
                    <SSDSText
                      variant="Caption"
                      color={bannerFg}
                      maxLines={1}
                      style={styles.heroFocusText}
                    >
                      Focus:{' '}
                      <SSDSText
                        variant="Caption"
                        color={bannerFg}
                        style={styles.heroFocusBold}
                      >
                        {profile.focus}
                      </SSDSText>
                    </SSDSText>
                    <SSDSIcon
                      icon={ChevronDown}
                      size={14}
                      color={isDark ? tokens.colors.textSecondary : '#FFFFFF'}
                    />
                  </TouchableOpacity>
                </View>
              </View>

              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => handleOpenSheet('edit')}
                accessibilityRole="button"
                accessibilityLabel="Edit Profile"
                hitSlop={8}
                style={[
                  styles.heroQuickEditBtn,
                  {
                    backgroundColor: bannerGlassBg,
                    borderColor: bannerGlassBorder,
                  },
                ]}
              >
                <SSDSIcon
                  icon={Pencil}
                  size={16}
                  color={isDark ? tokens.colors.textPrimary : '#FFFFFF'}
                />
              </TouchableOpacity>
            </View>

            {/* Glanceable Micro-Metrics Strip */}
            <View
              style={[
                styles.heroMetricsStrip,
                {
                  borderTopColor: bannerDividerColor,
                  gap: isCompactPhone ? 6 : 8,
                },
              ]}
            >
              <TouchableOpacity
                activeOpacity={0.75}
                onPress={() => handleSwitchTab('stats')}
                style={[
                  styles.heroMetricItem,
                  {
                    backgroundColor: bannerGlassBg,
                    borderColor: bannerGlassBorder,
                    paddingHorizontal: isCompactPhone ? 4 : 8,
                  },
                ]}
              >
                <View style={styles.heroMetricValueRow}>
                  <SSDSIcon
                    icon={Flame}
                    size={14}
                    color={isDark ? tokens.colors.accent : '#FDE68A'}
                  />
                  <SSDSText
                    variant="CardTitle"
                    color={bannerFg}
                    truncate
                    style={styles.heroMetricValue}
                  >
                    {streak} {streak === 1 ? 'day' : 'days'}
                  </SSDSText>
                </View>
                <SSDSText
                  variant="Caption"
                  color={bannerSubFg}
                  truncate
                  style={styles.heroMetricLabel}
                >
                  Study Streak
                </SSDSText>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.75}
                onPress={() => handleSwitchTab('stats')}
                style={[
                  styles.heroMetricItem,
                  {
                    backgroundColor: bannerGlassBg,
                    borderColor: bannerGlassBorder,
                    paddingHorizontal: isCompactPhone ? 4 : 8,
                  },
                ]}
              >
                <View style={styles.heroMetricValueRow}>
                  <SSDSIcon
                    icon={Clock}
                    size={14}
                    color={isDark ? tokens.colors.secondary : '#99F6E4'}
                  />
                  <SSDSText
                    variant="CardTitle"
                    color={bannerFg}
                    truncate
                    style={styles.heroMetricValue}
                  >
                    {profile.studyMins} min
                  </SSDSText>
                </View>
                <SSDSText
                  variant="Caption"
                  color={bannerSubFg}
                  truncate
                  style={styles.heroMetricLabel}
                >
                  Today&apos;s Study
                </SSDSText>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.75}
                onPress={() => handleOpenSheet('badges')}
                style={[
                  styles.heroMetricItem,
                  {
                    backgroundColor: bannerGlassBg,
                    borderColor: bannerGlassBorder,
                    paddingHorizontal: isCompactPhone ? 4 : 8,
                  },
                ]}
              >
                <View style={styles.heroMetricValueRow}>
                  <SSDSIcon
                    icon={Award}
                    size={14}
                    color={isDark ? tokens.colors.primary : '#DBEAFE'}
                  />
                  <SSDSText
                    variant="CardTitle"
                    color={bannerFg}
                    truncate
                    style={styles.heroMetricValue}
                  >
                    {earnedBadges} / {badges.length}
                  </SSDSText>
                </View>
                <SSDSText
                  variant="Caption"
                  color={bannerSubFg}
                  truncate
                  style={styles.heroMetricLabel}
                >
                  Badges
                </SSDSText>
              </TouchableOpacity>
            </View>
          </View>

          {/* 2. PROFILE COMPLETION CARD (Auto-hides at 100%) */}
          {completionData.pct < 100 && (
            <SSDSCard
              testID="profile-completion-card"
              variant="outlined"
              compact
              style={{
                width: '100%',
                alignSelf: 'center',
              }}
            >
              <View style={styles.nudgeRow}>
                <View style={styles.nudgeLeft}>
                  <View
                    style={[
                      styles.nudgeIconBox,
                      { backgroundColor: tokens.colors.primaryLight },
                    ]}
                  >
                    <SSDSIcon icon={UserCheck} size={20} color="primary" />
                  </View>

                  <View style={styles.nudgeTextWrap}>
                    <SSDSText variant="CardTitle" style={styles.nudgeTitle}>
                      Profile {completionData.pct}% complete
                    </SSDSText>
                    <SSDSText variant="Caption" color="textSecondary" style={styles.nudgeSubtitle}>
                      Add {completionData.missing.join(', ')} for localized exam alerts
                    </SSDSText>
                    <SSDSProgressBar
                      value={completionData.pct}
                      color="secondary"
                      height={6}
                      showLabel={false}
                      style={styles.nudgeProgressBar}
                    />
                  </View>
                </View>

                <SSDSButton
                  variant="primary"
                  size="small"
                  onPress={() => handleOpenSheet('edit')}
                  accessibilityLabel="Finish profile"
                >
                  Finish
                </SSDSButton>
              </View>
            </SSDSCard>
          )}
                </View>
              }
              rightPane={
                <View style={{ gap: 16 }}>
          {/* 3. SSDS SEGMENTED TAB BAR */}
          <View
            style={{
              width: '100%',
              alignSelf: 'center',
            }}
          >
            <SSDSSegmentedControl<TabKey>
              fullWidth
              value={activeTab}
              onChange={handleSwitchTab}
              options={[
                { value: 'overview', label: 'Overview' },
                { value: 'stats', label: 'Statistics' },
                { value: 'account', label: 'Account' },
              ]}
            />
          </View>

          {/* ==================== TAB CONTENT (KEPT MOUNTED TO PREVENT FLICKER) ==================== */}
          <View
            style={{
              width: '100%',
              alignSelf: 'center',
            }}
          >
            {/* ==================== TAB 1: OVERVIEW ==================== */}
            <View
              testID="profile-tab-panel-overview"
              collapsable={false}
              style={[styles.tabStack, activeTab !== 'overview' && styles.hiddenTab]}
            >
              {/* Your Badges Preview Card */}
              <SSDSCard variant="outlined">
                <View style={styles.cardHeaderRow}>
                  <View style={styles.cardHeaderLeft}>
                    <View
                      style={[
                        styles.smallIconBadge,
                        { backgroundColor: tokens.colors.accentSoft },
                      ]}
                    >
                      <SSDSIcon icon={Trophy} size={16} color="accent" />
                    </View>
                    <SSDSText variant="CardTitle">Your Badges</SSDSText>
                  </View>

                  <SSDSButton
                    variant="text"
                    size="small"
                    trailingIcon={ChevronRight}
                    onPress={() => handleOpenSheet('badges')}
                  >
                    View all
                  </SSDSButton>
                </View>

                <View style={styles.badgeGrid3}>
                  {previewBadges.map((badge, index) => {
                    const BadgeIcon = getBadgeIcon(badge.id);
                    const isEarned = badge.earned;
                    const tintBg = !isEarned
                      ? tokens.colors.surfaceSecondary
                      : index === 0
                        ? tokens.colors.accentSoft
                        : index === 1
                          ? tokens.colors.primaryLight
                          : tokens.colors.secondaryLight;
                    const tintBorder = !isEarned
                      ? tokens.colors.border
                      : index === 0
                        ? tokens.colors.accent
                        : index === 1
                          ? tokens.colors.primary
                          : tokens.colors.secondary;
                    const iconColor = !isEarned
                      ? 'textTertiary'
                      : index === 0
                        ? 'accent'
                        : index === 1
                          ? 'primary'
                          : 'secondary';

                    return (
                      <TouchableOpacity
                        key={badge.id}
                        activeOpacity={0.8}
                        onPress={() => handleOpenSheet('badges')}
                        accessibilityRole="button"
                        accessibilityLabel={`${badge.name} badge, ${isEarned ? 'Earned' : 'Locked'}`}
                        style={[
                          styles.badgeMiniCard,
                          !isEarned && styles.badgeMiniLocked,
                          {
                            backgroundColor: tintBg,
                            borderColor: tintBorder,
                            borderRadius: tokens.radius.lg,
                          },
                        ]}
                      >
                        <View
                          style={[
                            styles.badgeIconCircle,
                            {
                              backgroundColor: isEarned
                                ? tokens.colors.surface
                                : tokens.colors.surfaceTertiary,
                            },
                          ]}
                        >
                          <SSDSIcon icon={BadgeIcon} size={18} color={iconColor} />
                        </View>
                        <SSDSText
                          variant="Caption"
                          color={isEarned ? 'textPrimary' : 'textSecondary'}
                          align="center"
                          maxLines={2}
                          style={styles.badgeMiniTitle}
                        >
                          {badge.name}
                        </SSDSText>
                        <SSDSText
                          variant="Caption"
                          color={isEarned ? iconColor : 'textTertiary'}
                          align="center"
                          maxLines={2}
                          style={styles.badgeMiniStatus}
                        >
                          {isEarned
                            ? 'Earned'
                            : badge.id === 'b4'
                              ? `${streak} / 30 streak days`
                              : 'Locked'}
                        </SSDSText>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </SSDSCard>

              {/* Quick Actions Bento */}
              <View style={styles.bentoGrid2}>
                <SSDSCard
                  variant="outlined"
                  interactive
                  onPress={() => handleOpenSheet('focus')}
                  accessibilityLabel="Switch Focus"
                  style={styles.bentoFlexCard}
                >
                  <View
                    style={[
                      styles.bentoIconBox,
                      { backgroundColor: tokens.colors.secondaryLight },
                    ]}
                  >
                    <SSDSIcon icon={Repeat} size={16} color="secondary" />
                  </View>
                  <SSDSText variant="CardTitle" style={styles.bentoActionTitle}>
                    Switch Focus
                  </SSDSText>
                  <SSDSText variant="Caption" color="textSecondary">
                    UPSC, RAS, SSC...
                  </SSDSText>
                </SSDSCard>

                <SSDSCard
                  variant="outlined"
                  interactive
                  onPress={() => nav.navigate('StudyPlanner')}
                  accessibilityLabel="AI Study Plan"
                  style={styles.bentoFlexCard}
                >
                  <View
                    style={[
                      styles.bentoIconBox,
                      { backgroundColor: tokens.colors.primaryLight },
                    ]}
                  >
                    <SSDSIcon icon={Sparkles} size={16} color="primary" />
                  </View>
                  <SSDSText variant="CardTitle" style={styles.bentoActionTitle}>
                    AI Study Plan
                  </SSDSText>
                  <SSDSText variant="Caption" color="textSecondary">
                    Tailored to {profile.focus}
                  </SSDSText>
                </SSDSCard>
              </View>
            </View>

            {/* ==================== TAB 2: STATISTICS ==================== */}
            <View
              testID="profile-tab-panel-stats"
              collapsable={false}
              style={[styles.tabStack, activeTab !== 'stats' && styles.hiddenTab]}
            >
              {/* Weekly Study Activity Bar Chart */}
              <SSDSCard variant="outlined">
                <View style={styles.weeklyHeader}>
                  <View style={styles.weeklyTitleBlock}>
                    <SSDSText variant="CardTitle">Weekly Study Activity</SSDSText>
                    <SSDSText variant="Caption" color="textSecondary">
                      Mon – Sun focus minutes
                    </SSDSText>
                  </View>
                  <SSDSBadge variant="success" size="md">
                    {weeklyData.filter((day) => day.minutes > 0).length}d Active
                  </SSDSBadge>
                </View>

                <View style={styles.barChartRow}>
                  {weeklyData.map((day, idx) => (
                    <View key={day.key} style={styles.barCol}>
                      <View style={styles.barTrack}>
                        {day.today ? (
                          <Animated.View
                            style={[
                              styles.todayBarWrap,
                              { height: animatedTodayBarHeight },
                            ]}
                          >
                            <LinearGradient
                              colors={[tokens.colors.secondary, tokens.colors.primary]}
                              start={{ x: 0.5, y: 0 }}
                              end={{ x: 0.5, y: 1 }}
                              style={styles.todayBarGradient}
                            />
                          </Animated.View>
                        ) : (
                          <View
                            style={[
                              styles.barFill,
                              {
                                height: `${day.height}%` as `${number}%`,
                                backgroundColor:
                                  day.minutes > 0
                                    ? idx >= 5
                                      ? tokens.colors.secondaryLight
                                      : tokens.colors.primaryLight
                                    : tokens.colors.surfaceTertiary,
                                borderColor:
                                  day.minutes > 0 ? tokens.colors.border : 'transparent',
                                borderWidth: day.minutes > 0 ? 1 : 0,
                              },
                            ]}
                          />
                        )}
                      </View>
                      <SSDSText
                        variant="Caption"
                        color={day.today ? 'primary' : 'textSecondary'}
                        style={{ fontWeight: day.today ? '700' : '500' }}
                      >
                        {day.label}
                      </SSDSText>
                    </View>
                  ))}
                </View>
              </SSDSCard>

              {/* 2x2 Bento KPI Grid */}
              <View testID="profile-stats-kpi-grid" style={styles.kpiGrid}>
                <View testID="profile-stats-kpi-row-1" style={styles.kpiRow}>
                  <View testID="profile-stats-kpi-card-streak" style={styles.kpiCardSlot}>
                    <SSDSCard variant="outlined" style={styles.kpiCard}>
                      <View style={styles.kpiTopRow}>
                        <View
                          style={[
                            styles.bentoIconBoxNoMargin,
                            { backgroundColor: tokens.colors.accentSoft },
                          ]}
                        >
                          <SSDSIcon icon={Flame} size={18} color="accent" />
                        </View>
                        <SSDSBadge variant="premium" size="sm">
                          Active
                        </SSDSBadge>
                      </View>
                      <SSDSText variant="SectionTitle" style={styles.kpiValue}>
                        {streak}{' '}
                        <SSDSText variant="BodySecondary" color="textTertiary">
                          days
                        </SSDSText>
                      </SSDSText>
                      <SSDSText variant="Caption" color="textSecondary">
                        Study streak
                      </SSDSText>
                    </SSDSCard>
                  </View>

                  <View testID="profile-stats-kpi-card-study-time" style={styles.kpiCardSlot}>
                    <SSDSCard variant="outlined" style={styles.kpiCard}>
                      <View style={styles.kpiTopRow}>
                        <View
                          style={[
                            styles.bentoIconBoxNoMargin,
                            { backgroundColor: tokens.colors.primaryLight },
                          ]}
                        >
                          <SSDSIcon icon={Clock} size={18} color="primary" />
                        </View>
                        <SSDSBadge variant="primary" size="sm">
                          All time
                        </SSDSBadge>
                      </View>
                      <SSDSText variant="SectionTitle" style={styles.kpiValue}>
                        {totalStudyMins}{' '}
                        <SSDSText variant="BodySecondary" color="textTertiary">
                          min
                        </SSDSText>
                      </SSDSText>
                      <SSDSText variant="Caption" color="textSecondary">
                        Total study time
                      </SSDSText>
                    </SSDSCard>
                  </View>
                </View>

                <View testID="profile-stats-kpi-row-2" style={styles.kpiRow}>
                  <View testID="profile-stats-kpi-card-tasks" style={styles.kpiCardSlot}>
                    <SSDSCard
                      variant="outlined"
                      interactive
                      onPress={() => nav.navigate('StudyPlanner')}
                      accessibilityLabel="Tasks completed"
                      style={styles.kpiCard}
                    >
                      <View style={styles.kpiTopRow}>
                        <View
                          style={[
                            styles.bentoIconBoxNoMargin,
                            { backgroundColor: tokens.colors.successBackground },
                          ]}
                        >
                          <SSDSIcon icon={CheckCircle2} size={18} color="success" />
                        </View>
                        <SSDSIcon icon={Plus} size={16} color="textTertiary" />
                      </View>
                      <SSDSText variant="SectionTitle" style={styles.kpiValue}>
                        {completedTasksCount}
                      </SSDSText>
                      <SSDSText variant="Caption" color="textSecondary">
                        Tasks completed
                      </SSDSText>
                    </SSDSCard>
                  </View>

                  <View testID="profile-stats-kpi-card-tests" style={styles.kpiCardSlot}>
                    <SSDSCard
                      variant="outlined"
                      interactive
                      onPress={() => nav.navigate('Tests')}
                      accessibilityLabel="Tests taken"
                      style={styles.kpiCard}
                    >
                      <View style={styles.kpiTopRow}>
                        <View
                          style={[
                            styles.bentoIconBoxNoMargin,
                            { backgroundColor: tokens.colors.secondaryLight },
                          ]}
                        >
                          <SSDSIcon icon={ChartNoAxesCombined} size={18} color="secondary" />
                        </View>
                        <SSDSIcon icon={ArrowUpRight} size={16} color="textTertiary" />
                      </View>
                      <SSDSText variant="SectionTitle" style={styles.kpiValue}>
                        {state.results.length}
                      </SSDSText>
                      <SSDSText variant="Caption" color="textSecondary">
                        Tests taken
                      </SSDSText>
                    </SSDSCard>
                  </View>
                </View>
              </View>

              {/* Full-Width Analytics CTA */}
              <SSDSButton
                variant="primary"
                size="large"
                fullWidth
                leadingIcon={TrendingUp}
                trailingIcon={ArrowRight}
                onPress={() => nav.navigate('Statistics')}
              >
                Open Full Statistics
              </SSDSButton>
            </View>

            {/* ==================== TAB 3: ACCOUNT ==================== */}
            <View
              testID="profile-tab-panel-account"
              collapsable={false}
              style={[styles.tabStack, activeTab !== 'account' && styles.hiddenTab]}
            >
              {/* Personal Details Card */}
              <SSDSSurface
                variant="outlined"
                radius="lg"
                padding={0}
                style={styles.groupedSurface}
              >
                <View style={styles.groupedCardHeader}>
                  <SSDSText variant="CardTitle">Personal Information</SSDSText>
                  <SSDSButton
                    variant="text"
                    size="small"
                    trailingIcon={Pencil}
                    onPress={() => handleOpenSheet('edit')}
                  >
                    Edit
                  </SSDSButton>
                </View>

                <SSDSDivider />

                {/* Name Row */}
                <View style={styles.infoRow}>
                  <View style={styles.infoRowLeft}>
                    <SSDSIcon icon={UserRound} size={16} color="textTertiary" />
                    <SSDSText variant="Caption" color="textSecondary">
                      Name
                    </SSDSText>
                  </View>
                  <SSDSText
                    variant="Caption"
                    color="textPrimary"
                    maxLines={2}
                    style={styles.infoValue}
                  >
                    {profile.name}
                  </SSDSText>
                </View>

                <SSDSDivider inset />

                {/* Email Row */}
                <View style={styles.infoRow}>
                  <View style={styles.infoRowLeft}>
                    <SSDSIcon icon={Mail} size={16} color="textTertiary" />
                    <SSDSText variant="Caption" color="textSecondary">
                      Email
                    </SSDSText>
                  </View>
                  <View style={styles.emailValueWrap}>
                    <SSDSText
                      variant="Caption"
                      color="textPrimary"
                      maxLines={1}
                      style={styles.infoValue}
                    >
                      {profile.email}
                    </SSDSText>
                    <SSDSIcon icon={BadgeCheck} size={14} color="primary" />
                  </View>
                </View>

                <SSDSDivider inset />

                {/* Birthday Row */}
                <View style={styles.infoRow}>
                  <View style={styles.infoRowLeft}>
                    <SSDSIcon icon={Cake} size={16} color="textTertiary" />
                    <SSDSText variant="Caption" color="textSecondary">
                      Birthday
                    </SSDSText>
                  </View>
                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={() => handleOpenSheet('edit')}
                    hitSlop={8}
                  >
                    <SSDSText
                      variant="Caption"
                      color={profile.birthday ? 'textPrimary' : 'primary'}
                      style={styles.infoValue}
                    >
                      {profile.birthday ? formatDisplayDate(profile.birthday) : '+ Add'}
                    </SSDSText>
                  </TouchableOpacity>
                </View>

                <SSDSDivider inset />

                {/* Phone Row */}
                <View style={styles.infoRow}>
                  <View style={styles.infoRowLeft}>
                    <SSDSIcon icon={Phone} size={16} color="textTertiary" />
                    <SSDSText variant="Caption" color="textSecondary">
                      Phone
                    </SSDSText>
                  </View>
                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={() => handleOpenSheet('edit')}
                    hitSlop={8}
                  >
                    <SSDSText
                      variant="Caption"
                      color={profile.phone ? 'textPrimary' : 'primary'}
                      style={styles.infoValue}
                    >
                      {profile.phone || '+ Add'}
                    </SSDSText>
                  </TouchableOpacity>
                </View>

                <SSDSDivider inset />

                {/* City Row */}
                <View style={styles.infoRow}>
                  <View style={styles.infoRowLeft}>
                    <SSDSIcon icon={MapPin} size={16} color="textTertiary" />
                    <SSDSText variant="Caption" color="textSecondary">
                      Current City
                    </SSDSText>
                  </View>
                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={() => handleOpenSheet('edit')}
                    hitSlop={8}
                  >
                    <SSDSText
                      variant="Caption"
                      color={profile.city ? 'textPrimary' : 'primary'}
                      style={styles.infoValue}
                    >
                      {profile.city || '+ Add'}
                    </SSDSText>
                  </TouchableOpacity>
                </View>

                <SSDSDivider inset />

                {/* Exam Focus Row */}
                <View style={styles.infoRow}>
                  <View style={styles.infoRowLeft}>
                    <SSDSIcon icon={GraduationCap} size={16} color="textTertiary" />
                    <SSDSText variant="Caption" color="textSecondary">
                      Exam Focus
                    </SSDSText>
                  </View>
                  <TouchableOpacity
                    activeOpacity={0.75}
                    onPress={() => handleOpenSheet('focus')}
                    accessibilityRole="button"
                    accessibilityLabel={`Exam Focus ${profile.focus}`}
                  >
                    <SSDSBadge variant="secondary" size="md">
                      {profile.focus}
                    </SSDSBadge>
                  </TouchableOpacity>
                </View>
              </SSDSSurface>

              {/* Workspace & Settings Card */}
              <SSDSSurface
                variant="outlined"
                radius="lg"
                padding={0}
                style={styles.groupedSurface}
              >
                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={() => nav.navigate('Admin')}
                  accessibilityRole="button"
                  style={styles.settingRow}
                >
                  <View style={styles.settingRowLeft}>
                    <View
                      style={[
                        styles.bentoIconBoxNoMargin,
                        { backgroundColor: tokens.colors.primaryLight },
                      ]}
                    >
                      <SSDSIcon icon={ShieldCheck} size={16} color="primary" />
                    </View>
                    <View style={styles.settingTextCol}>
                      <SSDSText variant="CardTitle" style={styles.settingTitle}>
                        Admin Portal
                      </SSDSText>
                      <SSDSText variant="Caption" color="textSecondary">
                        Manage content, tests & users
                      </SSDSText>
                    </View>
                  </View>
                  <SSDSIcon icon={ChevronRight} size={16} color="textTertiary" />
                </TouchableOpacity>

                <SSDSDivider inset />

                <View style={styles.settingRow}>
                  <View style={styles.settingRowLeft}>
                    <View
                      style={[
                        styles.bentoIconBoxNoMargin,
                        { backgroundColor: tokens.colors.surfaceTertiary },
                      ]}
                    >
                      <SSDSIcon icon={Contrast} size={16} color="textSecondary" />
                    </View>
                    <View style={styles.settingTextCol}>
                      <SSDSText variant="CardTitle" style={styles.settingTitle}>
                        Dark Appearance
                      </SSDSText>
                      <SSDSText variant="Caption" color="textSecondary">
                        Easier on eyes for night study
                      </SSDSText>
                    </View>
                  </View>

                  <SSDSSwitch
                    checked={isDark}
                    onChange={handleToggleDarkMode}
                    style={styles.switchCompact}
                  />
                </View>

                <SSDSDivider inset />

                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={() => nav.navigate('AppGuide')}
                  accessibilityRole="button"
                  style={styles.settingRow}
                >
                  <View style={styles.settingRowLeft}>
                    <View
                      style={[
                        styles.bentoIconBoxNoMargin,
                        { backgroundColor: tokens.colors.surfaceTertiary },
                      ]}
                    >
                      <SSDSIcon icon={HelpCircle} size={16} color="textSecondary" />
                    </View>
                    <View style={styles.settingTextCol}>
                      <SSDSText variant="CardTitle" style={styles.settingTitle}>
                        Help & Support
                      </SSDSText>
                      <SSDSText variant="Caption" color="textSecondary">
                        FAQs, contact & report issue
                      </SSDSText>
                    </View>
                  </View>
                  <SSDSIcon icon={ChevronRight} size={16} color="textTertiary" />
                </TouchableOpacity>
              </SSDSSurface>

              {/* Sign Out Button */}
              <SSDSButton
                variant="outline"
                size="large"
                fullWidth
                leadingIcon={LogOut}
                onPress={handleSignOut}
                style={{
                  backgroundColor: tokens.colors.dangerBackground,
                  borderColor: tokens.colors.danger,
                }}
                textStyle={{ color: tokens.colors.danger }}
              >
                Sign Out
              </SSDSButton>
            </View>
          </View>
                </View>
              }
            />
          </ResponsiveContainer>
        </ScrollView>

        {/* ==================== FLOATING TOAST NOTIFICATION ==================== */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.toastWrap,
            {
              opacity: toastOpacity,
              bottom: isMobile ? 16 : 24,
              transform: [{ translateY: toastTranslateY }],
            },
          ]}
        >
          <SSDSToast type="success" title={toastMessage} />
        </Animated.View>
      </View>

      {/* ==================== EDIT PROFILE SHEET ==================== */}
      <AnimatedBottomSheet
        visible={activeSheet === 'edit'}
        onClose={handleCloseSheet}
        maxHeightRatio={0.9}
      >
        <View
          style={[
            styles.editHeader,
            { borderBottomColor: tokens.colors.divider },
          ]}
        >
          <SSDSButton variant="text" size="small" onPress={handleCloseSheet}>
            Cancel
          </SSDSButton>
          <SSDSText variant="CardTitle">Edit Profile</SSDSText>
          <SSDSButton
            variant="text"
            size="small"
            loading={savingProfile}
            onPress={handleSaveProfile}
          >
            Save
          </SSDSButton>
        </View>

        <ScrollView
          style={styles.editScroll}
          contentContainerStyle={styles.editScrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Centered Avatar Uploader */}
          <View style={styles.editAvatarSection}>
            <View style={styles.editAvatarRelative}>
              <SSDSAvatar
                name={draftName || profile.name || initials}
                source={draftPhotoUri ? { uri: draftPhotoUri } : undefined}
                size={80}
                variant="primary"
              />
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={handleChoosePhoto}
                accessibilityRole="button"
                accessibilityLabel="Select profile photo"
                style={[
                  styles.editCameraBtn,
                  {
                    backgroundColor: tokens.colors.primary,
                    borderColor: tokens.colors.surfaceElevated,
                  },
                ]}
              >
                <SSDSIcon icon={Camera} size={14} color="textInverse" />
              </TouchableOpacity>
            </View>
            <SSDSButton
              variant="text"
              size="small"
              onPress={handleChoosePhoto}
              style={styles.changePhotoBtn}
            >
              Change profile photo
            </SSDSButton>
          </View>

          <SSDSStack gap={14}>
            <SSDSTextInput
              label="Full Name"
              value={draftName}
              onChangeText={setDraftName}
              placeholder="Your full name"
              leadingIcon={UserRound}
            />

            <SSDSTextInput
              label="Email Address"
              type="email"
              value={draftEmail}
              onChangeText={setDraftEmail}
              placeholder="you@example.com"
              leadingIcon={Mail}
            />

            <SSDSRow gap={12}>
              <View style={styles.halfCol}>
                <SSDSTextInput
                  label="Birthday"
                  value={draftBirthday}
                  onChangeText={setDraftBirthday}
                  placeholder="DD/MM/YYYY"
                />
              </View>
              <View style={styles.halfCol}>
                <SSDSTextInput
                  label="Current City"
                  value={draftCity}
                  onChangeText={setDraftCity}
                  placeholder="e.g. Jodhpur"
                />
              </View>
            </SSDSRow>

            <SSDSTextInput
              label="Phone Number"
              value={draftPhone}
              onChangeText={setDraftPhone}
              keyboardType="phone-pad"
              placeholder="+91 98765 43210"
              leadingIcon={Phone}
            />

            <View>
              <SSDSText variant="InputLabel" style={styles.chipsLabelGap}>
                Primary Exam Focus
              </SSDSText>
              <View style={styles.focusChipsWrap}>
                {EXAM_OPTIONS.map((exam) => {
                  const active = draftFocus === exam.id;
                  return (
                    <SSDSButton
                      key={exam.id}
                      variant={active ? 'primary' : 'outline'}
                      size="small"
                      onPress={() => setDraftFocus(exam.id)}
                    >
                      {exam.label}
                    </SSDSButton>
                  );
                })}
              </View>
            </View>
          </SSDSStack>
        </ScrollView>

        <View
          style={[
            styles.editFooter,
            {
              backgroundColor: tokens.colors.surfaceElevated,
              borderTopColor: tokens.colors.divider,
            },
          ]}
        >
          <SSDSButton
            variant="primary"
            size="large"
            fullWidth
            loading={savingProfile}
            onPress={handleSaveProfile}
          >
            Save Changes
          </SSDSButton>
        </View>
      </AnimatedBottomSheet>

      {/* ==================== SWITCH EXAM FOCUS SHEET ==================== */}
      <AnimatedBottomSheet
        visible={activeSheet === 'focus'}
        onClose={handleCloseSheet}
        maxHeightRatio={0.8}
      >
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[styles.sheetPaddedBody, focusSheetBodyStyle]}
          style={[styles.focusSheetScroll, { maxHeight: profileViewportHeight * 0.8 }]}
        >
          <View style={styles.sheetTitleRow}>
            <View style={styles.sheetTitleCol}>
              <SSDSText variant="SectionTitle">Switch Exam Focus</SSDSText>
              <SSDSText variant="Caption" color="textSecondary">
                Personalizes your library, mocks & Sakha AI
              </SSDSText>
            </View>
            <SSDSIconButton
              icon={X}
              size="small"
              variant="ghost"
              label="Close exam switcher"
              onPress={handleCloseSheet}
            />
          </View>

          <View style={styles.focusGrid}>
            {EXAM_OPTIONS.map((exam) => {
              const active = profile.focus === exam.id;
              return (
                <SSDSCard
                  key={exam.id}
                  selected={active}
                  interactive
                  compact
                  onPress={() => handleSetFocus(exam.id)}
                  accessibilityLabel={`${exam.label}: ${exam.desc}`}
                  style={[styles.focusCard, { width: examCardWidth }]}
                >
                  <View style={styles.focusCardTop}>
                    <SSDSText
                      variant="CardTitle"
                      color={active ? 'primary' : 'textPrimary'}
                      style={styles.focusCardLabel}
                    >
                      {exam.label}
                    </SSDSText>
                    {active && (
                      <View
                        style={[
                          styles.focusCheckCircle,
                          { backgroundColor: tokens.colors.primary },
                        ]}
                      >
                        <SSDSIcon icon={Check} size={11} color="textInverse" strokeWidth={2.5} />
                      </View>
                    )}
                  </View>
                  <SSDSText variant="Caption" color="textSecondary" style={styles.focusCardDesc}>
                    {exam.desc}
                  </SSDSText>
                </SSDSCard>
              );
            })}
          </View>
        </ScrollView>
      </AnimatedBottomSheet>

      {/* ==================== BADGES SHOWCASE SHEET ==================== */}
      <AnimatedBottomSheet
        visible={activeSheet === 'badges'}
        onClose={handleCloseSheet}
        maxHeightRatio={0.8}
      >
        <View style={styles.sheetPaddedBody}>
          <View style={styles.sheetTitleRow}>
            <View style={styles.sheetTitleCol}>
              <SSDSText variant="SectionTitle">Badges & Milestones</SSDSText>
              <SSDSText variant="Caption" color="textSecondary">
                {earnedBadges} of {badges.length} earned • Keep studying to unlock more
              </SSDSText>
            </View>
            <SSDSIconButton
              icon={X}
              size="small"
              variant="ghost"
              label="Close badges sheet"
              onPress={handleCloseSheet}
            />
          </View>

          <ScrollView showsVerticalScrollIndicator={false}>
            <View style={styles.badgesSheetGrid}>
              {badges.map((badge, index) => {
                const progress =
                  badge.id === 'b4'
                    ? Math.min(100, Math.round((streak / 30) * 100))
                    : badge.id === 'b5'
                      ? Math.min(100, Math.round((highestTestPercentile / 90) * 100))
                      : badge.id === 'b6'
                        ? Math.min(100, Math.round((state.notes.length / 25) * 100))
                        : 0;
                const BadgeIcon = getBadgeIcon(badge.id);
                const useAccent = index % 2 === 0;
                const cardBg = badge.earned
                  ? useAccent
                    ? tokens.colors.accentSoft
                    : tokens.colors.primaryLight
                  : tokens.colors.surfaceSecondary;
                const cardBorder = badge.earned
                  ? useAccent
                    ? tokens.colors.accent
                    : tokens.colors.primary
                  : tokens.colors.border;

                return (
                  <View
                    key={badge.id}
                    style={[
                      styles.badgeDetailCard,
                      !badge.earned && styles.badgeDetailLocked,
                      {
                        backgroundColor: cardBg,
                        borderColor: cardBorder,
                        borderRadius: tokens.radius.lg,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.badgeDetailIconBox,
                        {
                          backgroundColor: badge.earned
                            ? tokens.colors.surface
                            : tokens.colors.surfaceTertiary,
                        },
                      ]}
                    >
                      <SSDSIcon
                        icon={BadgeIcon}
                        size={20}
                        color={
                          !badge.earned
                            ? 'textTertiary'
                            : useAccent
                              ? 'accent'
                              : 'primary'
                        }
                      />
                    </View>
                    <SSDSText
                      variant="CardTitle"
                      color={badge.earned ? 'textPrimary' : 'textSecondary'}
                      style={styles.badgeDetailTitle}
                    >
                      {badge.name}
                    </SSDSText>
                    <SSDSText variant="Caption" color="textSecondary" style={styles.badgeDetailDesc}>
                      {badge.desc}
                    </SSDSText>
                    {badge.earned ? (
                      <SSDSBadge variant="success" size="sm" style={styles.badgeUnlockedBadge}>
                        Unlocked
                      </SSDSBadge>
                    ) : (
                      <SSDSProgressBar
                        value={progress}
                        color="primary"
                        height={6}
                        showLabel={false}
                        style={styles.badgeProgressBar}
                      />
                    )}
                  </View>
                );
              })}
            </View>
          </ScrollView>
        </View>
      </AnimatedBottomSheet>
    </Shell>
  );
}

// ============================================================================
// STYLESHEET
// ============================================================================

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 24,
    gap: 12,
  },

  // Hero Banner
  heroCard: {
    overflow: 'hidden',
    position: 'relative',
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
    width: '100%',
  },
  heroIdentityGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    flex: 1,
    minWidth: 0,
  },
  heroAvatarWrapper: {
    width: 68,
    height: 68,
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  heroAvatarInner: {
    position: 'absolute',
    top: 5,
    left: 5,
  },
  heroCameraBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 2,
  },
  heroTextCol: {
    flex: 1,
    minWidth: 0,
  },
  heroNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  heroName: {
    flexShrink: 1,
  },
  rolePill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    flexShrink: 0,
  },
  rolePillText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  heroEmail: {
    marginTop: 2,
  },
  heroFocusPill: {
    marginTop: 10,
    alignSelf: 'flex-start',
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingLeft: 10,
    paddingRight: 8,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  focusPulseDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    flexShrink: 0,
  },
  heroFocusText: {
    fontWeight: '500',
    flexShrink: 1,
  },
  heroFocusBold: {
    fontWeight: '700',
  },
  heroQuickEditBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  heroMetricsStrip: {
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: 1,
    flexDirection: 'row',
    alignItems: 'stretch',
    width: '100%',
    gap: 8,
  },
  heroMetricItem: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: 12,
    borderWidth: 1,
  },
  heroMetricValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    maxWidth: '100%',
  },
  heroMetricValue: {
    fontSize: 14,
    flexShrink: 1,
  },
  heroMetricLabel: {
    fontSize: 10,
    marginTop: 2,
    textAlign: 'center',
  },

  // Profile Completion Card
  nudgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  nudgeLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
    minWidth: 0,
  },
  nudgeIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  nudgeTextWrap: {
    flex: 1,
    minWidth: 0,
  },
  nudgeTitle: {
    fontSize: 13,
  },
  nudgeSubtitle: {
    marginTop: 2,
  },
  nudgeProgressBar: {
    marginTop: 8,
  },

  // Shared Tab Containers
  tabStack: {
    gap: 12,
  },
  hiddenTab: {
    display: 'none',
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  cardHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  smallIconBadge: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Badges Preview
  badgeGrid3: {
    flexDirection: 'row',
    gap: 10,
  },
  badgeMiniCard: {
    flex: 1,
    minWidth: 0,
    padding: 12,
    borderWidth: 1,
    alignItems: 'center',
  },
  badgeMiniLocked: {
    borderStyle: 'dashed',
    opacity: 0.8,
  },
  badgeIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  badgeMiniTitle: {
    fontWeight: '700',
  },
  badgeMiniStatus: {
    fontSize: 10,
    fontWeight: '600',
    marginTop: 2,
  },

  // Quick Actions Bento
  bentoGrid2: {
    flexDirection: 'row',
    gap: 12,
  },
  bentoFlexCard: {
    flex: 1,
  },
  bentoIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  bentoIconBoxNoMargin: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  bentoActionTitle: {
    marginBottom: 2,
  },

  // Statistics Tab
  weeklyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
    gap: 8,
  },
  weeklyTitleBlock: {
    flex: 1,
    minWidth: 0,
  },
  barChartRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: 112,
    paddingTop: 8,
    gap: 8,
  },
  barCol: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 6,
  },
  barTrack: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  barFill: {
    width: '100%',
    maxWidth: 26,
    borderRadius: 8,
  },
  todayBarWrap: {
    width: '100%',
    maxWidth: 26,
    borderRadius: 8,
    overflow: 'hidden',
  },
  todayBarGradient: {
    flex: 1,
  },
  kpiGrid: {
    width: '100%',
    minWidth: 0,
    flexDirection: 'column',
    gap: 12,
  },
  kpiRow: {
    width: '100%',
    minWidth: 0,
    flexDirection: 'row',
    gap: 12,
  },
  kpiCardSlot: {
    flex: 1,
    flexShrink: 1,
    minWidth: 0,
  },
  kpiCard: {
    width: '100%',
    flexShrink: 1,
    minWidth: 0,
  },
  kpiTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  kpiValue: {
    marginBottom: 2,
  },

  // Account Tab
  groupedSurface: {
    overflow: 'hidden',
  },
  groupedCardHeader: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  infoRow: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    minHeight: 46,
  },
  infoRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexShrink: 0,
  },
  infoValue: {
    fontWeight: '600',
    flexShrink: 1,
    textAlign: 'right',
  },
  emailValueWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
    minWidth: 0,
  },
  settingRow: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    minHeight: 56,
  },
  settingRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
    minWidth: 0,
  },
  settingTextCol: {
    flex: 1,
    minWidth: 0,
  },
  settingTitle: {
    fontSize: 13,
  },
  switchCompact: {
    minHeight: 32,
  },

  // Toast
  toastWrap: {
    position: 'absolute',
    bottom: 80,
    left: 16,
    right: 16,
    alignItems: 'center',
    zIndex: 60,
  },

  // Bottom Sheets Base
  sheetOverlayRoot: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.52)',
  },
  sheetKeyboardWrapper: {
    justifyContent: 'flex-end',
  },
  sheetPanel: {
    borderTopWidth: 1,
    overflow: 'hidden',
    elevation: 20,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginTop: 10,
  },
  sheetPaddedBody: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: Platform.OS === 'ios' ? 32 : 24,
  },
  sheetTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
    gap: 12,
  },
  sheetTitleCol: {
    flex: 1,
    minWidth: 0,
  },

  // Edit Profile Sheet
  editHeader: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
  },
  editScroll: {
    maxHeight: '65%',
  },
  editScrollContent: {
    paddingHorizontal: 20,
    paddingVertical: 20,
    gap: 16,
  },
  editAvatarSection: {
    alignItems: 'center',
  },
  editAvatarRelative: {
    position: 'relative',
  },
  editCameraBtn: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  changePhotoBtn: {
    marginTop: 6,
  },
  halfCol: {
    flex: 1,
    minWidth: 0,
  },
  chipsLabelGap: {
    marginBottom: 8,
  },
  focusChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  editFooter: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: Platform.OS === 'ios' ? 28 : 16,
    borderTopWidth: 1,
  },

  // Focus Switcher Sheet
  focusGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  // Focus card width is applied dynamically via getExamCardWidth() so every
  // card keeps an adequate minimum width; the grid renders 2 columns on narrow
  // mobile screens and 3 columns when sufficient width is available.
  focusCard: {
    flexShrink: 0,
  },
  focusSheetScroll: {
    width: '100%',
  },
  focusCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  focusCardLabel: {
    fontSize: 13,
    flexShrink: 1,
  },
  focusCheckCircle: {
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  focusCardDesc: {
    fontSize: 11,
    marginTop: 4,
  },

  // Badges Sheet
  badgesSheetGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  badgeDetailCard: {
    width: '48%',
    flexGrow: 1,
    padding: 14,
    borderWidth: 1,
  },
  badgeDetailLocked: {
    opacity: 0.85,
  },
  badgeDetailIconBox: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeDetailTitle: {
    fontSize: 13,
    marginTop: 10,
  },
  badgeDetailDesc: {
    fontSize: 11,
    marginTop: 2,
  },
  badgeUnlockedBadge: {
    marginTop: 10,
  },
  badgeProgressBar: {
    marginTop: 10,
  },
});

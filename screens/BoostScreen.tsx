/**
 * ============================================================================
 * STUDY SAKHA – BOOST CENTRE
 * Standalone React Native + TypeScript Wellness Module
 * ============================================================================
 * Converted 1:1 from the Study Sakha Boost Centre HTML/CSS/JS Prototype.
 * Independent module: Does not modify App.tsx, global navigation, or stores.
 *
 * Dependencies:
 *  - react
 *  - react-native
 *  - react-native-svg
 *  - Optional persistence: pass an AsyncStorage-compatible adapter via
 *    `storageAdapter` prop (defaults gracefully to in-memory storage).
 * ============================================================================
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useStore } from '../lib/store';
import { useNavigation } from '@react-navigation/native';
import type { AppNavigation } from '../lib/navigation';
import { useTheme } from '../lib/theme';
import {
  AccessibilityInfo,
  Animated,
  BackHandler,
  Easing,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Shell } from '../components/Shell';
import { ResponsiveContainer } from '../components/layout';
import { useResponsiveLayout } from '../study-sakha-design-system-native/src/theme/tokens/dimensions';
import Svg, {
  Circle,
  Ellipse,
  G,
  Line,
  Path,
  Polygon,
  Polyline,
  Rect,
  Text as SvgText,
} from 'react-native-svg';

/* ============================================================================
   1. TYPES & INTERFACES
   ============================================================================ */

export type ThemeMode = 'light' | 'dark';
export type HydrationUnit = 'ml' | 'L';
export type SleepQuality = 'Excellent' | 'Good' | 'Average' | 'Poor';
export type MovementCategory = 'morning' | 'study';
export type MeditationCategory = 'morning' | 'study';
export type ToastType = 'success' | 'info' | 'warning' | 'danger';

export type BoostRoute =
  | 'home'
  | 'hydration'
  | 'movement-landing'
  | 'movement-morning'
  | 'movement-study'
  | 'meditation-landing'
  | 'meditation-morning'
  | 'meditation-study'
  | 'eyecare'
  | 'sleep';

export interface HydrationEntry {
  id: string;
  amountMl: number;
  time: string;
}

export interface CompletedSessionEntry {
  id: string;
  title: string;
  category?: string;
  time: string;
}

export interface SleepRecord {
  id: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:MM
  wakeTime: string; // HH:MM
  durationMins: number;
  quality: SleepQuality;
  notes: string;
  isSample?: boolean;
}

export interface BoostCentreState {
  theme: ThemeMode;
  sampleDataActive: boolean;
  hydration: {
    goalMl: number;
    unit: HydrationUnit;
    remindersEnabled: boolean;
    reminderIntervalMins: number;
    selectedDate: string;
    logsByDate: Record<string, HydrationEntry[]>;
  };
  movement: {
    completedToday: CompletedSessionEntry[];
  };
  meditation: {
    completedToday: CompletedSessionEntry[];
  };
  eyecare: {
    remindersEnabled: boolean;
    intervalMins: number;
    startHour: string;
    endHour: string;
    completedToday: CompletedSessionEntry[];
  };
  sleep: {
    targetMinutes: number;
    logs: SleepRecord[];
  };
}

export interface MovementStep {
  name: string;
  durationSec: number;
  pose: string;
  instruction: string;
}

export interface MovementActivity {
  id: string;
  title: string;
  description: string;
  durationMin: number;
  difficulty: string;
  poseType: string;
  steps: MovementStep[];
}

export interface MeditationSession {
  id: string;
  title: string;
  description: string;
  durationMin: number;
  focus: string;
  breathPattern: { inhale: number; hold: number; exhale: number };
  prompts: string[];
}

export interface EyeCareActivity {
  id: string;
  title: string;
  description?: string;
  durationSec: number;
  durationLabel?: string;
  visualType: string;
  instructions: string;
}

export interface BoostStorageAdapter {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
}

export interface BoostCentreModuleProps {
  /** Optional AsyncStorage-compatible adapter for persistent state */
  storageAdapter?: BoostStorageAdapter;
  /** Optional initial theme override */
  initialTheme?: ThemeMode;
  onExit?: () => void;
}

interface ActiveMovementPlayer {
  type: 'movement';
  category: MovementCategory;
  activity: MovementActivity;
  stepIndex: number;
  stepRemainingSec: number;
  paused: boolean;
  completed: boolean;
}

interface ActiveMeditationPlayer {
  type: 'meditation';
  category: MeditationCategory;
  session: MeditationSession;
  totalSec: number;
  remainingSec: number;
  elapsedSec: number;
  paused: boolean;
  completed: boolean;
}

interface ActiveEyeCarePlayer {
  type: 'eyecare';
  activity: EyeCareActivity;
  totalSec: number;
  remainingSec: number;
  paused: boolean;
  completed: boolean;
}

type ActivePlayerState =
  | ActiveMovementPlayer
  | ActiveMeditationPlayer
  | ActiveEyeCarePlayer
  | null;

interface ConfirmDialogConfig {
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
}

/* ============================================================================
   2. DESIGN TOKENS & THEME PALETTES (EXACT BRAND IDENTITY)
   ============================================================================ */

interface ThemeColors {
  isDark: boolean;
  bgApp: string;
  bgSurface: string;
  bgSubtle: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  border: string;
  brandPrimary: string;
  brandPrimaryLight: string;
  brandSecondary: string;
  brandAccent: string;
  success: string;
  warning: string;
  danger: string;
  // Module accents & tints
  skyAccent: string;
  skyBg: string;
  skyBorder: string;
  skyText: string;
  emeraldAccent: string;
  emeraldBg: string;
  emeraldBorder: string;
  emeraldText: string;
  amberAccent: string;
  amberBg: string;
  amberBorder: string;
  amberText: string;
  orangeBg: string;
  orangeBorder: string;
  orangeText: string;
  violetAccent: string;
  violetBg: string;
  violetBorder: string;
  violetText: string;
  cyanAccent: string;
  cyanBg: string;
  cyanBorder: string;
  cyanText: string;
  indigoAccent: string;
  indigoBg: string;
  indigoBorder: string;
  indigoText: string;
  heroBg: string;
}

const LIGHT_THEME: ThemeColors = {
  isDark: false,
  bgApp: '#F7F8FA',
  bgSurface: '#FFFFFF',
  bgSubtle: '#F1F5F9',
  textPrimary: '#111827',
  textSecondary: '#4B5563',
  textMuted: '#6B7280',
  border: '#E2E7EF',
  brandPrimary: '#2B4C7E',
  brandPrimaryLight: '#EBF1FA',
  brandSecondary: '#2E6F6B',
  brandAccent: '#B87314',
  success: '#1E7E4E',
  warning: '#B4690E',
  danger: '#C63636',
  skyAccent: '#0284C7',
  skyBg: '#F0F9FF',
  skyBorder: '#BAE6FD',
  skyText: '#0369A1',
  emeraldAccent: '#1E7E4E',
  emeraldBg: '#ECFDF5',
  emeraldBorder: '#A7F3D0',
  emeraldText: '#065F46',
  amberAccent: '#B87314',
  amberBg: '#FFFBEB',
  amberBorder: '#FDE68A',
  amberText: '#92400E',
  orangeBg: '#FFF7ED',
  orangeBorder: '#FED7AA',
  orangeText: '#9A3412',
  violetAccent: '#7C3AED',
  violetBg: '#F5F3FF',
  violetBorder: '#DDD6FE',
  violetText: '#5B21B6',
  cyanAccent: '#0E7490',
  cyanBg: '#ECFEFF',
  cyanBorder: '#A5F3FC',
  cyanText: '#155E75',
  indigoAccent: '#4F46E5',
  indigoBg: '#EEF2FF',
  indigoBorder: '#C7D2FE',
  indigoText: '#3730A3',
  heroBg: '#F4F8FF',
};

const DARK_THEME: ThemeColors = {
  isDark: true,
  bgApp: '#0E1420',
  bgSurface: '#161F30',
  bgSubtle: '#1E293B',
  textPrimary: '#F8FAFC',
  textSecondary: '#CBD5E1',
  textMuted: '#94A3B8',
  border: '#273549',
  brandPrimary: '#5B89D6',
  brandPrimaryLight: '#1B2A44',
  brandSecondary: '#48A6A0',
  brandAccent: '#E29B38',
  success: '#22C55E',
  warning: '#F59E0B',
  danger: '#EF4444',
  skyAccent: '#38BDF8',
  skyBg: '#0C2438',
  skyBorder: '#075985',
  skyText: '#7DD3FC',
  emeraldAccent: '#10B981',
  emeraldBg: '#0F261E',
  emeraldBorder: '#065F46',
  emeraldText: '#6EE7B7',
  amberAccent: '#D97706',
  amberBg: '#261D12',
  amberBorder: '#78350F',
  amberText: '#FCD34D',
  orangeBg: '#291B12',
  orangeBorder: '#7C2D12',
  orangeText: '#FDBA74',
  violetAccent: '#8B5CF6',
  violetBg: '#1E1730',
  violetBorder: '#4C1D95',
  violetText: '#C4B5FD',
  cyanAccent: '#06B6D4',
  cyanBg: '#0F2430',
  cyanBorder: '#155E75',
  cyanText: '#67E8F9',
  indigoAccent: '#6366F1',
  indigoBg: '#1B1F3B',
  indigoBorder: '#3730A3',
  indigoText: '#A5B4FC',
  heroBg: '#192438',
};

/* ============================================================================
   3. CONTENT LIBRARIES (EXACT DATA FROM HTML PROTOTYPE)
   ============================================================================ */

const STORAGE_KEY = 'study_sakha_boost_centre_v1';

const MOVEMENT_DATA: Record<MovementCategory, MovementActivity[]> = {
  morning: [
    {
      id: 'm-fullbody',
      title: 'Full Body Morning Stretch',
      description: 'Gentle full-body lengthening to wake up muscles and circulation.',
      durationMin: 5,
      difficulty: 'Gentle',
      poseType: 'overhead-stretch',
      steps: [
        {
          name: 'Overhead Reach',
          durationSec: 60,
          pose: 'overhead-stretch',
          instruction:
            'Stand tall with feet hip-width apart. Inhale and reach both arms gently overhead, lengthening your spine.',
        },
        {
          name: 'Side Body Lengthening',
          durationSec: 75,
          pose: 'side-stretch',
          instruction:
            'Interlace fingers above your head and lean gently to the right, then slowly to the left. Keep breathing smoothly.',
        },
        {
          name: 'Gentle Forward Fold',
          durationSec: 85,
          pose: 'forward-fold',
          instruction:
            'Soften your knees and hinge forward at the hips, letting your arms and neck hang comfortably.',
        },
        {
          name: 'Open Chest & Reset',
          durationSec: 80,
          pose: 'chest-open',
          instruction:
            'Roll up slowly vertebra by vertebra. Clasp hands behind your back and open your chest with three deep breaths.',
        },
      ],
    },
    {
      id: 'm-neck-shoulder',
      title: 'Neck and Shoulder Mobility',
      description: 'Ease overnight tension with slow neck tilts and smooth shoulder rolls.',
      durationMin: 3,
      difficulty: 'Gentle',
      poseType: 'neck-tilt',
      steps: [
        {
          name: 'Gentle Neck Tilts',
          durationSec: 60,
          pose: 'neck-tilt',
          instruction:
            'Lower your right ear gently toward your right shoulder. Hold lightly, return to center, and switch sides.',
        },
        {
          name: 'Slow Shoulder Rolls',
          durationSec: 60,
          pose: 'shoulder-roll',
          instruction:
            'Lift your shoulders softly up toward your ears, roll them back and down in smooth circles.',
        },
        {
          name: 'Upper Back Release',
          durationSec: 60,
          pose: 'chest-open',
          instruction:
            'Reach arms forward to gently round your upper back, then open them wide to lift your posture.',
        },
      ],
    },
    {
      id: 'm-back',
      title: 'Back Mobility',
      description: 'Gentle standing spinal mobility and back stretches for daily posture.',
      durationMin: 5,
      difficulty: 'Gentle',
      poseType: 'spinal-twist',
      steps: [
        {
          name: 'Standing Cat-Cow',
          durationSec: 90,
          pose: 'back-extension',
          instruction:
            'Place hands on thighs with knees slightly bent. Gently arch your back on inhale, then softly round on exhale.',
        },
        {
          name: 'Gentle Standing Twist',
          durationSec: 105,
          pose: 'spinal-twist',
          instruction:
            'With relaxed arms, rotate your torso gently from side to side, keeping your hips steady and breath easy.',
        },
        {
          name: 'Supported Back Extension',
          durationSec: 105,
          pose: 'chest-open',
          instruction:
            'Place palms on your lower back, gently draw elbows together, and lengthen upward through your chest.',
        },
      ],
    },
    {
      id: 'm-yoga',
      title: 'Morning Yoga',
      description: 'Beginner-friendly standing and grounded yoga poses to awaken clarity.',
      durationMin: 7,
      difficulty: 'Beginner',
      poseType: 'yoga-tree',
      steps: [
        {
          name: 'Mountain Pose & Breath',
          durationSec: 90,
          pose: 'overhead-stretch',
          instruction:
            'Stand grounded through both feet. Lift your arms on the inhale and lower them calmly on the exhale.',
        },
        {
          name: 'Gentle Balance Pose',
          durationSec: 110,
          pose: 'yoga-tree',
          instruction:
            'Shift weight onto one foot and rest the opposite heel lightly against your ankle. Switch sides halfway.',
        },
        {
          name: 'Standing Side Stretch',
          durationSec: 110,
          pose: 'side-stretch',
          instruction:
            'Reach one arm overhead and glide smoothly into a comfortable side bend, keeping shoulders relaxed.',
        },
        {
          name: 'Grounded Closing',
          durationSec: 110,
          pose: 'chest-open',
          instruction:
            'Bring palms together at heart center, soften your gaze, and take four calm, unhurried breaths.',
        },
      ],
    },
    {
      id: 'm-joints',
      title: 'Morning Mobility',
      description: 'Lubricate joints with smooth arm circles, hip mobility, and ankle rolls.',
      durationMin: 5,
      difficulty: 'Gentle',
      poseType: 'arm-circles',
      steps: [
        {
          name: 'Smooth Arm Circles',
          durationSec: 90,
          pose: 'arm-circles',
          instruction:
            'Extend arms out to the sides and draw small, controlled circles forward, then reverse direction.',
        },
        {
          name: 'Gentle Hip Circles',
          durationSec: 105,
          pose: 'hip-circles',
          instruction:
            'Place hands on your hips with feet wide. Draw slow, comfortable circles clockwise and counter-clockwise.',
        },
        {
          name: 'Ankle & Foot Mobility',
          durationSec: 105,
          pose: 'marching',
          instruction:
            'Lift one heel at a time and gently roll through each ankle. Hold a wall or chair for balance if helpful.',
        },
      ],
    },
    {
      id: 'm-light-ex',
      title: 'Light Exercise',
      description: 'Marching in place and easy bodyweight movements to boost morning energy.',
      durationMin: 6,
      difficulty: 'Light Active',
      poseType: 'marching',
      steps: [
        {
          name: 'Easy March in Place',
          durationSec: 120,
          pose: 'marching',
          instruction:
            'March comfortably in place, swinging your arms naturally at an easy, conversational pace.',
        },
        {
          name: 'Gentle Step Touches',
          durationSec: 120,
          pose: 'arm-circles',
          instruction:
            'Step side to side with light feet while gently lifting and lowering your arms.',
        },
        {
          name: 'Cool-Down Stretch',
          durationSec: 120,
          pose: 'overhead-stretch',
          instruction:
            'Slow your pace, inhale deeply as you reach upward, and exhale as you relax your shoulders.',
        },
      ],
    },
  ],
  study: [
    {
      id: 's-neck',
      title: 'Neck Relaxation',
      description: 'Release desk-posture neck tightness with gentle guided movements.',
      durationMin: 2,
      difficulty: 'Desk-Friendly',
      poseType: 'neck-tilt',
      steps: [
        {
          name: 'Chin Tuck Reset',
          durationSec: 40,
          pose: 'neck-tilt',
          instruction:
            'Sit or stand tall. Gently glide your chin straight back to align your head over your shoulders.',
        },
        {
          name: 'Side Neck Release',
          durationSec: 40,
          pose: 'neck-tilt',
          instruction:
            'Tilt your head softly to the right for 20 seconds, then gently to the left without forcing.',
        },
        {
          name: 'Slow Half-Circles',
          durationSec: 40,
          pose: 'shoulder-roll',
          instruction:
            'Lower chin softly toward chest and roll gently from one shoulder to the other.',
        },
      ],
    },
    {
      id: 's-shoulder',
      title: 'Shoulder Release',
      description: 'Shoulder rolls and shoulder blade squeezes to undo hunched sitting.',
      durationMin: 2,
      difficulty: 'Desk-Friendly',
      poseType: 'shoulder-roll',
      steps: [
        {
          name: 'Backward Shoulder Rolls',
          durationSec: 45,
          pose: 'shoulder-roll',
          instruction:
            'Roll both shoulders slowly up, back, and down. Let go of tension with every exhale.',
        },
        {
          name: 'Shoulder Blade Squeeze',
          durationSec: 45,
          pose: 'chest-open',
          instruction:
            'Draw your shoulder blades gently together behind you for 5 seconds, then release smoothly.',
        },
        {
          name: 'Cross-Body Arm Release',
          durationSec: 30,
          pose: 'arm-circles',
          instruction:
            'Bring one arm gently across your chest and support it lightly with the other hand. Switch sides.',
        },
      ],
    },
    {
      id: 's-wrist',
      title: 'Wrist and Hand Stretch',
      description: 'Gentle wrist flexion, extension, and finger relaxation for writing & typing.',
      durationMin: 2,
      difficulty: 'Desk-Friendly',
      poseType: 'wrist-stretch',
      steps: [
        {
          name: 'Wrist Extension Stretch',
          durationSec: 40,
          pose: 'wrist-stretch',
          instruction:
            'Extend one arm forward with palm facing out. Use your other hand to gently guide fingers back. Switch sides.',
        },
        {
          name: 'Wrist Flexion & Circles',
          durationSec: 40,
          pose: 'wrist-stretch',
          instruction:
            'Point fingers softly downward for a gentle forearm stretch, then draw slow circles with both wrists.',
        },
        {
          name: 'Finger Fan & Relax',
          durationSec: 40,
          pose: 'wrist-stretch',
          instruction:
            'Spread your fingers wide for 3 seconds, then softly relax your hands and shake them gently.',
        },
      ],
    },
    {
      id: 's-back',
      title: 'Back Relaxation',
      description: 'Standing back extension and gentle spinal movement after long sitting.',
      durationMin: 3,
      difficulty: 'Standing',
      poseType: 'back-extension',
      steps: [
        {
          name: 'Standing Back Extension',
          durationSec: 60,
          pose: 'back-extension',
          instruction:
            'Stand up, place hands on your lower back, and gently lean back slightly while lifting your chest.',
        },
        {
          name: 'Torso Unwind',
          durationSec: 60,
          pose: 'spinal-twist',
          instruction:
            'Keep feet planted and rotate gently left and right, letting your arms swing lightly.',
        },
        {
          name: 'Tall Spine Reset',
          durationSec: 60,
          pose: 'overhead-stretch',
          instruction:
            'Reach overhead, stretch gently through your fingertips, and relax your shoulders down.',
        },
      ],
    },
    {
      id: 's-standing',
      title: 'Standing Stretch',
      description: 'Full-body standing stretch with gentle leg and arm movement.',
      durationMin: 3,
      difficulty: 'Standing',
      poseType: 'overhead-stretch',
      steps: [
        {
          name: 'Full-Body Reach',
          durationSec: 60,
          pose: 'overhead-stretch',
          instruction:
            'Step away from your desk and reach both arms skyward, rising softly onto your toes if comfortable.',
        },
        {
          name: 'Gentle Side Stretch',
          durationSec: 60,
          pose: 'side-stretch',
          instruction:
            'Stretch cleanly through your left and right sides to open up your ribcage.',
        },
        {
          name: 'Calf & Leg Shakeout',
          durationSec: 60,
          pose: 'marching',
          instruction:
            'Perform gentle heel raises and relax each leg to refresh lower-body circulation.',
        },
      ],
    },
    {
      id: 's-walk',
      title: 'Quick Walking',
      description: 'A refreshing 5-minute indoor or hallway walk to clear physical stiffness.',
      durationMin: 5,
      difficulty: 'Light Active',
      poseType: 'walking',
      steps: [
        {
          name: 'Easy Stroll',
          durationSec: 100,
          pose: 'walking',
          instruction:
            'Walk comfortably around your room, hallway, or terrace with relaxed shoulders and steady posture.',
        },
        {
          name: 'Natural Rhythm',
          durationSec: 120,
          pose: 'walking',
          instruction:
            'Keep a light, natural stride. Notice the movement of your feet and let your arms swing easily.',
        },
        {
          name: 'Calm Return',
          durationSec: 80,
          pose: 'overhead-stretch',
          instruction:
            'Slow your steps as you return to your study space, taking two deep, refreshing breaths.',
        },
      ],
    },
  ],
};

const MEDITATION_DATA: Record<MeditationCategory, MeditationSession[]> = {
  morning: [
    {
      id: 'med-m-mindful',
      title: 'Morning Mindfulness',
      description: 'Awareness of the present moment, calm attention, and gentle mental preparation.',
      durationMin: 5,
      focus: 'Present Awareness',
      breathPattern: { inhale: 4, hold: 2, exhale: 5 },
      prompts: [
        'Sit comfortably with a gentle, upright posture and relax your shoulders.',
        'Notice the quiet stillness of the morning around you.',
        'Allow your attention to rest naturally on the rhythm of your breath.',
        'If thoughts of the day arise, acknowledge them kindly and return to your breath.',
        'Carry this calm, steady awareness into your morning.',
      ],
    },
    {
      id: 'med-m-visual',
      title: 'Positive Visualization',
      description:
        'Visualize personal study goals, positive intentions, confidence, and mental clarity.',
      durationMin: 5,
      focus: 'Clarity & Intent',
      breathPattern: { inhale: 4, hold: 2, exhale: 6 },
      prompts: [
        'Take a smooth breath in and picture yourself approaching today with calm confidence.',
        'Visualize one meaningful goal you want to make steady progress on today.',
        'Imagine moving through your tasks with patience, curiosity, and ease.',
        'Feel a quiet sense of readiness and clarity settling in your mind.',
      ],
    },
    {
      id: 'med-m-breath',
      title: 'Breathing Awareness',
      description: 'Gentle natural breathing with soft awareness of each inhalation and exhalation.',
      durationMin: 3,
      focus: 'Natural Breath',
      breathPattern: { inhale: 4, hold: 1, exhale: 4 },
      prompts: [
        'Simply observe the cool air entering as you inhale.',
        'Notice the gentle warmth and release as you exhale.',
        'There is nothing to force—just follow the natural wave of your breathing.',
      ],
    },
    {
      id: 'med-m-gratitude',
      title: 'Gratitude Meditation',
      description:
        'Recognize positive aspects of life and begin your day with warm appreciation.',
      durationMin: 5,
      focus: 'Gratitude',
      breathPattern: { inhale: 4, hold: 2, exhale: 5 },
      prompts: [
        'Bring to mind one simple thing you are grateful for this morning.',
        'Think of someone who supports your learning or brings warmth to your day.',
        'Appreciate your own effort and willingness to keep growing.',
        'Let a quiet feeling of gratitude accompany your breath.',
      ],
    },
    {
      id: 'med-m-prep',
      title: 'Mind Preparation',
      description: 'Prepare mentally for the day ahead with calm attention and clear intention.',
      durationMin: 3,
      focus: 'Intention Setting',
      breathPattern: { inhale: 4, hold: 2, exhale: 4 },
      prompts: [
        'Choose one guiding word for today—such as Steady, Curious, or Calm.',
        'Release any rush before the day begins.',
        'Feel grounded, clear, and ready to begin.',
      ],
    },
  ],
  study: [
    {
      id: 'med-s-reset',
      title: 'Quick Mind Reset',
      description: 'A brief 2-minute pause to clear mental clutter between study blocks.',
      durationMin: 2,
      focus: 'Mental Refresh',
      breathPattern: { inhale: 4, hold: 1, exhale: 5 },
      prompts: [
        'Step back from your notes and soften your jaw and forehead.',
        'Let each exhale clear away mental fatigue from the previous session.',
        'Notice your mind feeling lighter and refreshed.',
      ],
    },
    {
      id: 'med-s-deep',
      title: 'Deep Breathing',
      description:
        'Slow, rhythmic deep breathing to settle your nervous system and restore focus.',
      durationMin: 3,
      focus: 'Rhythmic Calm',
      breathPattern: { inhale: 4, hold: 3, exhale: 6 },
      prompts: [
        'Inhale slowly and deeply, allowing your belly to expand gently.',
        'Pause softly at the top of the breath without strain.',
        'Exhale smoothly and completely, releasing tension from your shoulders.',
      ],
    },
    {
      id: 'med-s-stress',
      title: 'Stress Release',
      description: 'Ease academic pressure and soften tension when studying feels heavy.',
      durationMin: 5,
      focus: 'Tension Relief',
      breathPattern: { inhale: 4, hold: 2, exhale: 6 },
      prompts: [
        'Remind yourself that learning happens one step at a time.',
        'Scan from your forehead down to your hands, letting muscles soften.',
        'With every long exhale, let go of pressure and hurry.',
        'Rest in this brief moment of quiet ease.',
      ],
    },
    {
      id: 'med-s-calm',
      title: 'Calm Mind Session',
      description: 'Quiet a busy mind and return to your desk feeling balanced and centered.',
      durationMin: 3,
      focus: 'Mental Balance',
      breathPattern: { inhale: 4, hold: 2, exhale: 5 },
      prompts: [
        'Let your gaze rest softly on the gentle movement of the breathing circle.',
        'Allow scattered thoughts to drift by like clouds in a clear sky.',
        'Return gently to a state of calm balance.',
      ],
    },
    {
      id: 'med-s-relax',
      title: 'Relaxation Meditation',
      description: 'A soothing 5-minute recharge for deep mental rest during long study days.',
      durationMin: 5,
      focus: 'Deep Recharge',
      breathPattern: { inhale: 4, hold: 2, exhale: 6 },
      prompts: [
        'Give yourself permission to fully rest for the next few minutes.',
        'Relax your eyes, unclench your jaw, and let your hands rest comfortably.',
        'Follow the calm rhythm of your breath as your energy replenishes.',
        'Slowly bring gentle awareness back when you feel ready.',
      ],
    },
  ],
};

const EYECARE_ACTIVITIES: EyeCareActivity[] = [
  {
    id: 'eye-blink',
    title: 'Gentle Blinking',
    description: 'Refresh eye comfort with slow, natural blinking after concentrated reading.',
    durationSec: 60,
    durationLabel: '1 min',
    visualType: 'blink',
    instructions:
      'Close your eyes softly for a moment, then blink slowly and naturally every few seconds without squeezing.',
  },
  {
    id: 'eye-distance',
    title: 'Looking into the Distance',
    description: 'Shift your gaze away from near screens toward a calm, distant point.',
    durationSec: 60,
    durationLabel: '1 min',
    visualType: 'distance',
    instructions:
      'Look out a window or across the room at a distant object. Let your gaze stay soft and relaxed.',
  },
  {
    id: 'eye-nearfar',
    title: 'Near-Far Focus Awareness',
    description: 'Gently alternate attention between a nearby point and a distant view.',
    durationSec: 90,
    durationLabel: '1.5 min',
    visualType: 'nearfar',
    instructions:
      'Notice an object at arm’s length for 10 seconds, then gently shift your gaze to a distant point for 10 seconds.',
  },
  {
    id: 'eye-rest',
    title: 'Eye Rest',
    description: 'Close your eyes in a comfortable posture to give visual muscles a quiet break.',
    durationSec: 120,
    durationLabel: '2 min',
    visualType: 'rest',
    instructions:
      'Rest your eyes closed gently. Keep your face and brow relaxed while taking slow, calm breaths.',
  },
  {
    id: 'eye-screen',
    title: 'Screen Distance Awareness',
    description: 'Quick posture and viewing-distance check for comfortable study ergonomics.',
    durationSec: 45,
    durationLabel: '45 sec',
    visualType: 'distance-check',
    instructions:
      'Check that your screen is roughly an arm’s length away and positioned slightly below eye level with minimal glare.',
  },
];

const EYECARE_TIPS = [
  {
    title: 'Comfortable Screen Distance',
    text: 'Keep your screen roughly an arm’s length away and slightly below eye level.',
  },
  {
    title: 'Balanced Brightness',
    text: 'Match your screen brightness to the lighting of your study room so it feels comfortable.',
  },
  {
    title: 'Reduce Excessive Glare',
    text: 'Position lamps or windows to the side of your screen to avoid harsh reflections.',
  },
  {
    title: 'Blink Naturally',
    text: 'People blink less while reading screens—remember to blink regularly to stay comfortable.',
  },
  {
    title: 'Take Regular Visual Breaks',
    text: 'Follow the 20-20-20 guide during extended study or lecture sessions.',
  },
  {
    title: 'Suitable Ambient Lighting',
    text: 'Avoid studying in a completely dark room with a bright screen; keep gentle room light on.',
  },
];

const SLEEP_HYGIENE_TIPS = [
  {
    title: 'Consistent Sleep Schedule',
    text: 'Going to bed and waking up around the same time helps your body maintain a steady rhythm.',
  },
  {
    title: 'Comfortable Environment',
    text: 'Keep your sleeping area cool, quiet, and softly darkened for uninterrupted rest.',
  },
  {
    title: 'Dim Screens Before Bed',
    text: 'Reduce unnecessary bright screen exposure 30–60 minutes before you plan to sleep.',
  },
  {
    title: 'Avoid Late Stimulation',
    text: 'Limit heavy caffeine or intense late-night cramming right before bedtime.',
  },
  {
    title: 'Relaxing Pre-Sleep Routine',
    text: 'Wind down with light reading, gentle stretching, or calm breathing before turning in.',
  },
];

/* ============================================================================
   4. UTILITY & CALCULATION HELPERS
   ============================================================================ */

function getTodayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function isValidDateISO(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

function getPastDateISO(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function formatShortDate(iso: string): string {
  if (iso === getTodayISO()) return 'Today';
  if (iso === getPastDateISO(1)) return 'Yesterday';
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

function formatDayLabel(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString('en-US', { weekday: 'short' });
}

function getCurrentTimeLabel(): string {
  return new Date().toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
}

function getTimeGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good Morning';
  if (h < 17) return 'Good Afternoon';
  return 'Good Evening';
}

function formatWater(ml: number, unit: HydrationUnit): string {
  if (unit === 'L') {
    return `${(ml / 1000).toFixed(2).replace(/\.?0+$/, '')} L`;
  }
  return `${ml} ml`;
}

function calculateSleepMinutes(startStr: string, wakeStr: string): number {
  const startMatch = /^(\d{1,2}):(\d{2})$/.exec(startStr.trim());
  const wakeMatch = /^(\d{1,2}):(\d{2})$/.exec(wakeStr.trim());
  if (!startMatch || !wakeMatch) return 0;
  const sh = Number(startMatch[1]);
  const sm = Number(startMatch[2]);
  const wh = Number(wakeMatch[1]);
  const wm = Number(wakeMatch[2]);
  if (sh > 23 || sm > 59 || wh > 23 || wm > 59) return 0;

  const startTotal = sh * 60 + sm;
  let wakeTotal = wh * 60 + wm;
  if (wakeTotal <= startTotal) {
    wakeTotal += 24 * 60; // Correctly handle overnight sleep across midnight
  }
  return wakeTotal - startTotal;
}

function formatDurationMins(mins: number | null | undefined): string {
  if (mins === null || mins === undefined || Number.isNaN(mins)) return '--';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

function formatTimer(sec: number): string {
  const safeSec = Math.max(0, sec);
  const m = Math.floor(safeSec / 60);
  const s = safeSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function getBreathingPhase(
  elapsedSec: number,
  pattern: { inhale: number; hold: number; exhale: number }
): { label: string; scale: number; sub: string } {
  const cycle = pattern.inhale + pattern.hold + pattern.exhale;
  const pos = elapsedSec % cycle;
  if (pos < pattern.inhale) {
    return { label: 'Inhale Slowly', scale: 1.24, sub: 'Expand gently' };
  }
  if (pos < pattern.inhale + pattern.hold) {
    return { label: 'Hold Gently', scale: 1.24, sub: 'Rest in stillness' };
  }
  return { label: 'Exhale Softly', scale: 0.84, sub: 'Release tension' };
}

function isBoostCentreState(value: unknown): value is BoostCentreState {
  if (!value || typeof value !== 'object') return false;
  const state = value as Partial<BoostCentreState>;
  return (
    (state.theme === 'light' || state.theme === 'dark') &&
    !!state.hydration && typeof state.hydration.goalMl === 'number' &&
    !!state.hydration.logsByDate && typeof state.hydration.logsByDate === 'object' &&
    !!state.movement && Array.isArray(state.movement.completedToday) &&
    !!state.meditation && Array.isArray(state.meditation.completedToday) &&
    !!state.eyecare && Array.isArray(state.eyecare.completedToday) &&
    !!state.sleep && Array.isArray(state.sleep.logs)
  );
}

function createInitialState(initialTheme: ThemeMode = 'light'): BoostCentreState {
  const today = getTodayISO();
  return {
    theme: initialTheme,
    sampleDataActive: true,
    hydration: {
      goalMl: 2500,
      unit: 'ml',
      remindersEnabled: true,
      reminderIntervalMins: 60,
      selectedDate: today,
      logsByDate: {
        [today]: [
          { id: 'h1', amountMl: 250, time: '08:15 AM' },
          { id: 'h2', amountMl: 250, time: '10:30 AM' },
          { id: 'h3', amountMl: 250, time: '01:10 PM' },
        ],
        [getPastDateISO(1)]: [{ id: 'hp1', amountMl: 2250, time: 'Day Total' }],
        [getPastDateISO(2)]: [{ id: 'hp2', amountMl: 2500, time: 'Day Total' }],
        [getPastDateISO(3)]: [{ id: 'hp3', amountMl: 1900, time: 'Day Total' }],
        [getPastDateISO(4)]: [{ id: 'hp4', amountMl: 2400, time: 'Day Total' }],
        [getPastDateISO(5)]: [{ id: 'hp5', amountMl: 2100, time: 'Day Total' }],
        [getPastDateISO(6)]: [{ id: 'hp6', amountMl: 2600, time: 'Day Total' }],
      },
    },
    movement: { completedToday: [] },
    meditation: { completedToday: [] },
    eyecare: {
      remindersEnabled: true,
      intervalMins: 20,
      startHour: '09:00',
      endHour: '21:00',
      completedToday: [],
    },
    sleep: {
      targetMinutes: 480,
      logs: [
        {
          id: 's1',
          date: today,
          startTime: '23:15',
          wakeTime: '06:35',
          durationMins: 440,
          quality: 'Good',
          notes: 'Felt rested after a calm evening.',
          isSample: true,
        },
        {
          id: 's2',
          date: getPastDateISO(1),
          startTime: '23:30',
          wakeTime: '06:30',
          durationMins: 420,
          quality: 'Good',
          notes: 'Steady night.',
          isSample: true,
        },
        {
          id: 's3',
          date: getPastDateISO(2),
          startTime: '23:00',
          wakeTime: '06:30',
          durationMins: 450,
          quality: 'Excellent',
          notes: 'No phone before bed.',
          isSample: true,
        },
        {
          id: 's4',
          date: getPastDateISO(3),
          startTime: '00:10',
          wakeTime: '06:40',
          durationMins: 390,
          quality: 'Average',
          notes: 'Stayed up revising.',
          isSample: true,
        },
        {
          id: 's5',
          date: getPastDateISO(4),
          startTime: '23:20',
          wakeTime: '06:35',
          durationMins: 435,
          quality: 'Good',
          notes: '',
          isSample: true,
        },
        {
          id: 's6',
          date: getPastDateISO(5),
          startTime: '23:45',
          wakeTime: '06:45',
          durationMins: 420,
          quality: 'Average',
          notes: '',
          isSample: true,
        },
        {
          id: 's7',
          date: getPastDateISO(6),
          startTime: '23:10',
          wakeTime: '06:30',
          durationMins: 440,
          quality: 'Good',
          notes: '',
          isSample: true,
        },
      ],
    },
  };
}

/* ============================================================================
   5. SVG ARTWORK & VECTOR ICONS (EXACT RECREATION WITH react-native-svg)
   ============================================================================ */

const OwlLogoSVG: React.FC<{ size?: number }> = ({ size = 36 }) => (
  <Svg width={size} height={size} viewBox="0 0 64 64" fill="none">
    <Rect width="64" height="64" rx="18" fill="#2B4C7E" />
    <Path d="M18 22L24 26L20 31L18 22Z" fill="#EBF1FA" opacity={0.9} />
    <Path d="M46 22L40 26L44 31L46 22Z" fill="#EBF1FA" opacity={0.9} />
    <Ellipse cx="32" cy="36" rx="16" ry="17" fill="#EBF1FA" />
    <Path
      d="M22 44C25 48 39 48 42 44"
      stroke="#2B4C7E"
      strokeWidth={2}
      strokeLinecap="round"
      opacity={0.25}
    />
    <Circle cx="25.5" cy="32" r="6" fill="#FFFFFF" stroke="#2B4C7E" strokeWidth={2} />
    <Circle cx="38.5" cy="32" r="6" fill="#FFFFFF" stroke="#2B4C7E" strokeWidth={2} />
    <Circle cx="26.5" cy="32" r="2.6" fill="#111827" />
    <Circle cx="39.5" cy="32" r="2.6" fill="#111827" />
    <Circle cx="27.3" cy="31" r="0.9" fill="#FFFFFF" />
    <Circle cx="40.3" cy="31" r="0.9" fill="#FFFFFF" />
    <Path d="M32 36L29.2 40H34.8L32 36Z" fill="#B87314" />
    <Path d="M19 18L32 12L45 18L32 23L19 18Z" fill="#B87314" />
  </Svg>
);

const HeroOwlSVG: React.FC<{ isDark: boolean; reduceMotion: boolean }> = ({
  isDark,
  reduceMotion,
}) => {
  const [floatAnim] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (reduceMotion) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(floatAnim, {
          toValue: -5,
          duration: 2100,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(floatAnim, {
          toValue: 0,
          duration: 2100,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [floatAnim, reduceMotion]);

  return (
    <Animated.View style={{ transform: [{ translateY: floatAnim }] }}>
      <Svg width={98} height={98} viewBox="0 0 130 130" fill="none">
        <Circle cx="65" cy="68" r="52" fill={isDark ? '#1E293B' : '#EBF1FA'} />
        <Circle
          cx="65"
          cy="68"
          r="42"
          fill={isDark ? '#334155' : '#FFFFFF'}
          opacity={isDark ? 0.45 : 0.65}
        />
        <Path
          d="M104 34C112 28 117 34 113 42C109 49 100 47 104 34Z"
          fill="#2E6F6B"
          opacity={0.85}
        />
        <Path
          d="M18 48C13 43 18 36 24 39C29 42 25 51 18 48Z"
          fill="#B87314"
          opacity={0.7}
        />
        <Path d="M36 42L47 47L41 58L36 42Z" fill="#2B4C7E" />
        <Path d="M94 42L83 47L89 58L94 42Z" fill="#2B4C7E" />
        <Ellipse cx="65" cy="74" rx="31" ry="34" fill="#2B4C7E" />
        <Ellipse cx="65" cy="81" rx="21" ry="23" fill="#EBF1FA" />
        <Path
          d="M56 83C58 86 61 86 63 83M67 83C69 86 72 86 74 83M61 91C63 94 67 94 69 91"
          stroke="#2B4C7E"
          strokeWidth={2}
          strokeLinecap="round"
          opacity={0.35}
        />
        <Path d="M34 72C29 82 32 95 40 96C38 87 38 78 40 70L34 72Z" fill="#1F3A63" />
        <Path d="M96 72C101 82 98 95 90 96C92 87 92 78 90 70L96 72Z" fill="#1F3A63" />
        <Circle cx="53" cy="62" r="11" fill="#FFFFFF" stroke="#2B4C7E" strokeWidth={2.5} />
        <Circle cx="77" cy="62" r="11" fill="#FFFFFF" stroke="#2B4C7E" strokeWidth={2.5} />
        <Circle cx="54.5" cy="62" r="4.8" fill="#111827" />
        <Circle cx="78.5" cy="62" r="4.8" fill="#111827" />
        <Circle cx="56.2" cy="60" r="1.7" fill="#FFFFFF" />
        <Circle cx="80.2" cy="60" r="1.7" fill="#FFFFFF" />
        <Path d="M65 68L60.5 74.5H69.5L65 68Z" fill="#D98A1E" />
        <Path d="M44 43L65 33L86 43L65 51L44 43Z" fill="#B87314" />
        <Path d="M84 44V53" stroke="#B87314" strokeWidth={2} strokeLinecap="round" />
        <Circle cx="84" cy="54.5" r="2.2" fill="#E29B38" />
        <Path
          d="M55 107L53 111M58 107V111M72 107V111M75 107L77 111"
          stroke="#B87314"
          strokeWidth={2.5}
          strokeLinecap="round"
        />
      </Svg>
    </Animated.View>
  );
};

type IconName =
  | 'droplet'
  | 'activity'
  | 'wind'
  | 'eye'
  | 'moon'
  | 'sun'
  | 'back'
  | 'chevronRight'
  | 'plus'
  | 'settings'
  | 'trash'
  | 'edit'
  | 'undo'
  | 'play'
  | 'pause'
  | 'check'
  | 'bell'
  | 'user'
  | 'close'
  | 'shield';

const Icon: React.FC<{ name: IconName; size?: number; color: string }> = ({
  name,
  size = 20,
  color,
}) => {
  switch (name) {
    case 'droplet':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"
            stroke={color}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );
    case 'activity':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Polyline
            points="22 12 18 12 15 21 9 3 6 12 2 12"
            stroke={color}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );
    case 'wind':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M9.59 4.59A2 2 0 1 1 11 8H2m10.59 11.41A2 2 0 1 0 14 16H2m15.73-8.27A2.5 2.5 0 1 1 19.5 12H2"
            stroke={color}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );
    case 'eye':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"
            stroke={color}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Circle cx="12" cy="12" r="3" stroke={color} strokeWidth={2} />
        </Svg>
      );
    case 'moon':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"
            stroke={color}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );
    case 'sun':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Circle cx="12" cy="12" r="5" stroke={color} strokeWidth={2} />
          <Line x1="12" y1="1" x2="12" y2="3" stroke={color} strokeWidth={2} strokeLinecap="round" />
          <Line x1="12" y1="21" x2="12" y2="23" stroke={color} strokeWidth={2} strokeLinecap="round" />
          <Line x1="4.22" y1="4.22" x2="5.64" y2="5.64" stroke={color} strokeWidth={2} strokeLinecap="round" />
          <Line x1="18.36" y1="18.36" x2="19.78" y2="19.78" stroke={color} strokeWidth={2} strokeLinecap="round" />
          <Line x1="1" y1="12" x2="3" y2="12" stroke={color} strokeWidth={2} strokeLinecap="round" />
          <Line x1="21" y1="12" x2="23" y2="12" stroke={color} strokeWidth={2} strokeLinecap="round" />
          <Line x1="4.22" y1="19.78" x2="5.64" y2="18.36" stroke={color} strokeWidth={2} strokeLinecap="round" />
          <Line x1="18.36" y1="5.64" x2="19.78" y2="4.22" stroke={color} strokeWidth={2} strokeLinecap="round" />
        </Svg>
      );
    case 'back':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path d="M19 12H5" stroke={color} strokeWidth={2.2} strokeLinecap="round" />
          <Polyline
            points="12 19 5 12 12 5"
            stroke={color}
            strokeWidth={2.2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );
    case 'chevronRight':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Polyline
            points="9 18 15 12 9 6"
            stroke={color}
            strokeWidth={2.2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );
    case 'plus':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Line x1="12" y1="5" x2="12" y2="19" stroke={color} strokeWidth={2.4} strokeLinecap="round" />
          <Line x1="5" y1="12" x2="19" y2="12" stroke={color} strokeWidth={2.4} strokeLinecap="round" />
        </Svg>
      );
    case 'settings':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Circle cx="12" cy="12" r="3" stroke={color} strokeWidth={2} />
          <Path
            d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"
            stroke={color}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );
    case 'trash':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Polyline points="3 6 5 6 21 6" stroke={color} strokeWidth={2} strokeLinecap="round" />
          <Path
            d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"
            stroke={color}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Line x1="10" y1="11" x2="10" y2="17" stroke={color} strokeWidth={2} strokeLinecap="round" />
          <Line x1="14" y1="11" x2="14" y2="17" stroke={color} strokeWidth={2} strokeLinecap="round" />
          <Path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" stroke={color} strokeWidth={2} />
        </Svg>
      );
    case 'edit':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"
            stroke={color}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Path
            d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"
            stroke={color}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );
    case 'undo':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path d="M3 7v6h6" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
          <Path
            d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"
            stroke={color}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );
    case 'play':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill={color}>
          <Polygon points="6 4 20 12 6 20 6 4" />
        </Svg>
      );
    case 'pause':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill={color}>
          <Rect x="6" y="4" width="4" height="16" rx="1" />
          <Rect x="14" y="4" width="4" height="16" rx="1" />
        </Svg>
      );
    case 'check':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Polyline
            points="20 6 9 17 4 12"
            stroke={color}
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );
    case 'bell':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"
            stroke={color}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Path d="M13.73 21a2 2 0 0 1-3.46 0" stroke={color} strokeWidth={2} strokeLinecap="round" />
        </Svg>
      );
    case 'user':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"
            stroke={color}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Circle cx="12" cy="7" r="4" stroke={color} strokeWidth={2} />
        </Svg>
      );
    case 'close':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Line x1="18" y1="6" x2="6" y2="18" stroke={color} strokeWidth={2.2} strokeLinecap="round" />
          <Line x1="6" y1="6" x2="18" y2="18" stroke={color} strokeWidth={2.2} strokeLinecap="round" />
        </Svg>
      );
    case 'shield':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"
            stroke={color}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );
  }
};

const PoseIllustrationSVG: React.FC<{
  poseType: string;
  accentColor: string;
  isDark: boolean;
  large?: boolean;
  reduceMotion?: boolean;
}> = ({ poseType, accentColor, isDark, large = false, reduceMotion = false }) => {
  const size = large ? 176 : 56;
  const isAmber = accentColor === '#B87314';
  const bgFill = isAmber
    ? isDark
      ? '#3D2912'
      : '#FEF3C7'
    : isDark
    ? '#0F3224'
    : '#DCFCE7';

  const [swayAnim] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!large || reduceMotion) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(swayAnim, {
          toValue: 1,
          duration: 1800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(swayAnim, {
          toValue: 0,
          duration: 1800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [large, reduceMotion, swayAnim]);

  const rotate = swayAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['-2deg', '2deg'],
  });
  const translateY = swayAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -3],
  });

  const renderFigure = () => {
    switch (poseType) {
      case 'overhead-stretch':
        return (
          <>
            <Circle cx="50" cy="28" r="7.5" fill={accentColor} />
            <Path d="M50 38V63" stroke={accentColor} strokeWidth={6.5} strokeLinecap="round" />
            <Path d="M50 43L37 22M50 43L63 22" stroke={accentColor} strokeWidth={5} strokeLinecap="round" />
            <Path d="M50 63L42 87M50 63L58 87" stroke={accentColor} strokeWidth={5.5} strokeLinecap="round" />
          </>
        );
      case 'side-stretch':
        return (
          <>
            <Circle cx="54" cy="29" r="7.5" fill={accentColor} />
            <Path d="M52 38C48 49 48 56 50 64" stroke={accentColor} strokeWidth={6.5} strokeLinecap="round" />
            <Path d="M51 42C41 33 44 21 57 18" stroke={accentColor} strokeWidth={5} strokeLinecap="round" />
            <Path d="M51 44L63 55" stroke={accentColor} strokeWidth={5} strokeLinecap="round" />
            <Path d="M50 64L42 87M50 64L59 87" stroke={accentColor} strokeWidth={5.5} strokeLinecap="round" />
          </>
        );
      case 'forward-fold':
        return (
          <>
            <Circle cx="38" cy="59" r="7" fill={accentColor} />
            <Path d="M54 55C48 48 42 50 41 54" stroke={accentColor} strokeWidth={6.5} strokeLinecap="round" />
            <Path d="M43 53L37 78" stroke={accentColor} strokeWidth={4.5} strokeLinecap="round" />
            <Path d="M54 55L52 87M54 55L61 87" stroke={accentColor} strokeWidth={5.5} strokeLinecap="round" />
          </>
        );
      case 'neck-tilt':
        return (
          <>
            <Circle cx="55" cy="31" r="8" fill={accentColor} />
            <Path d="M50 42V66" stroke={accentColor} strokeWidth={7} strokeLinecap="round" />
            <Path d="M50 46L37 59M50 46L63 59" stroke={accentColor} strokeWidth={5} strokeLinecap="round" />
            <Path d="M50 66L43 87M50 66L57 87" stroke={accentColor} strokeWidth={5.5} strokeLinecap="round" />
            <Path d="M67 24C71 28 71 34 67 38" stroke={accentColor} strokeWidth={2.5} strokeLinecap="round" strokeDasharray="3 3" />
          </>
        );
      case 'shoulder-roll':
        return (
          <>
            <Circle cx="50" cy="29" r="7.5" fill={accentColor} />
            <Path d="M50 39V65" stroke={accentColor} strokeWidth={7} strokeLinecap="round" />
            <Path d="M50 44L35 50L38 62M50 44L65 50L62 62" stroke={accentColor} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
            <Path d="M50 65L43 87M50 65L57 87" stroke={accentColor} strokeWidth={5.5} strokeLinecap="round" />
            <Circle cx="34" cy="43" r="5" stroke={accentColor} strokeWidth={2} strokeDasharray="3 2" />
            <Circle cx="66" cy="43" r="5" stroke={accentColor} strokeWidth={2} strokeDasharray="3 2" />
          </>
        );
      case 'wrist-stretch':
        return (
          <>
            <Circle cx="42" cy="30" r="7.5" fill={accentColor} />
            <Path d="M42 40V66" stroke={accentColor} strokeWidth={7} strokeLinecap="round" />
            <Path d="M42 46L68 46L73 39" stroke={accentColor} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
            <Path d="M42 52L62 52L69 44" stroke={accentColor} strokeWidth={4.5} strokeLinecap="round" strokeLinejoin="round" />
            <Path d="M42 66L36 87M42 66L49 87" stroke={accentColor} strokeWidth={5.5} strokeLinecap="round" />
          </>
        );
      case 'yoga-tree':
        return (
          <>
            <Circle cx="50" cy="26" r="7.5" fill={accentColor} />
            <Path d="M50 36V62" stroke={accentColor} strokeWidth={6.5} strokeLinecap="round" />
            <Path d="M50 43L40 34L50 22M50 43L60 34L50 22" stroke={accentColor} strokeWidth={4.5} strokeLinecap="round" strokeLinejoin="round" />
            <Path d="M50 62V88" stroke={accentColor} strokeWidth={5.5} strokeLinecap="round" />
            <Path d="M50 62L63 69L52 75" stroke={accentColor} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
          </>
        );
      case 'walking':
      case 'marching':
        return (
          <>
            <Circle cx="51" cy="27" r="7.5" fill={accentColor} />
            <Path d="M50 37L48 61" stroke={accentColor} strokeWidth={6.5} strokeLinecap="round" />
            <Path d="M49 43L63 52M49 43L37 54" stroke={accentColor} strokeWidth={5} strokeLinecap="round" />
            <Path d="M48 61L61 74L58 87M48 61L37 86" stroke={accentColor} strokeWidth={5.5} strokeLinecap="round" strokeLinejoin="round" />
          </>
        );
      case 'arm-circles':
        return (
          <>
            <Circle cx="50" cy="28" r="7.5" fill={accentColor} />
            <Path d="M50 38V64" stroke={accentColor} strokeWidth={6.5} strokeLinecap="round" />
            <Path d="M24 44H76" stroke={accentColor} strokeWidth={5} strokeLinecap="round" />
            <Path d="M50 64L42 87M50 64L58 87" stroke={accentColor} strokeWidth={5.5} strokeLinecap="round" />
            <Circle cx="24" cy="44" r="6" stroke={accentColor} strokeWidth={2} strokeDasharray="3 2" />
            <Circle cx="76" cy="44" r="6" stroke={accentColor} strokeWidth={2} strokeDasharray="3 2" />
          </>
        );
      default:
        return (
          <>
            <Circle cx="50" cy="28" r="7.5" fill={accentColor} />
            <Path d="M50 38V64" stroke={accentColor} strokeWidth={6.5} strokeLinecap="round" />
            <Path d="M50 43L33 52M50 43L67 52" stroke={accentColor} strokeWidth={5} strokeLinecap="round" />
            <Path d="M50 64L41 87M50 64L59 87" stroke={accentColor} strokeWidth={5.5} strokeLinecap="round" />
          </>
        );
    }
  };

  const svgNode = (
    <Svg width={size} height={size} viewBox="0 0 100 100" fill="none">
      <Rect width="100" height="100" rx="22" fill={bgFill} />
      {renderFigure()}
    </Svg>
  );

  if (large) {
    return (
      <Animated.View style={{ transform: [{ rotate }, { translateY }] }}>
        {svgNode}
      </Animated.View>
    );
  }
  return svgNode;
};

const EyeVisualSVG: React.FC<{ type: string; isDark: boolean; large?: boolean }> = ({
  type,
  isDark,
  large = false,
}) => {
  const size = large ? 156 : 48;
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" fill="none">
      <Rect width="100" height="100" rx="22" fill={isDark ? '#0C2D42' : '#E0F2FE'} />
      {type === 'distance' || type === '20-20-20' ? (
        <>
          <Circle cx="50" cy="50" r="34" stroke="#0284C7" strokeWidth={2} strokeDasharray="4 4" opacity={0.5} />
          <Path d="M22 65L42 42L56 56L68 44L82 65H22Z" fill="#0284C7" opacity={0.25} />
          <Circle cx="67" cy="33" r="6" fill="#0284C7" opacity={0.65} />
          <Path
            d="M28 50C35 38 65 38 72 50C65 62 35 62 28 50Z"
            stroke="#0369A1"
            strokeWidth={3}
            fill={isDark ? '#1E293B' : '#FFFFFF'}
          />
          <Circle cx="50" cy="50" r="6" fill="#0284C7" />
        </>
      ) : type === 'blink' || type === 'rest' ? (
        <>
          <Path d="M24 52C34 64 66 64 76 52" stroke="#0369A1" strokeWidth={4} strokeLinecap="round" />
          <Path d="M34 59L31 66M50 62V69M66 59L69 66" stroke="#0284C7" strokeWidth={2.5} strokeLinecap="round" />
          <Circle cx="50" cy="36" r="10" fill="#0284C7" opacity={0.18} />
        </>
      ) : (
        <>
          <Circle cx="50" cy="50" r="24" stroke="#0284C7" strokeWidth={2.5} opacity={0.35} />
          <Circle cx="50" cy="50" r="13" stroke="#0284C7" strokeWidth={2.5} opacity={0.65} />
          <Circle cx="50" cy="50" r="5" fill="#0369A1" />
        </>
      )}
    </Svg>
  );
};

/* ============================================================================
   6. REUSABLE UI CONTROLS (TOGGLE SWITCH, PROGRESS RING, TOAST, MODALS)
   ============================================================================ */

const ToggleSwitch: React.FC<{
  value: boolean;
  onToggle: () => void;
  activeColor: string;
  isDark: boolean;
}> = ({ value, onToggle, activeColor, isDark }) => (
  <TouchableOpacity
    onPress={onToggle}
    activeOpacity={0.85}
    accessibilityRole="switch"
    accessibilityState={{ checked: value }}
    style={[
      styles.switchTrack,
      { backgroundColor: value ? activeColor : isDark ? '#475569' : '#CBD5E1' },
    ]}
  >
    <View
      style={[
        styles.switchThumb,
        { transform: [{ translateX: value ? 20 : 0 }] },
      ]}
    />
  </TouchableOpacity>
);

const CircularProgressRing: React.FC<{
  size: number;
  strokeWidth: number;
  progressPct: number;
  trackColor: string;
  progressColor: string;
  children?: React.ReactNode;
}> = ({ size, strokeWidth, progressPct, trackColor, progressColor, children }) => {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, progressPct));
  const strokeDashoffset = circumference - (clamped / 100) * circumference;

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <G rotation="-90" origin={`${size / 2}, ${size / 2}`}>
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={trackColor}
            strokeWidth={strokeWidth}
            fill="none"
          />
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={progressColor}
            strokeWidth={strokeWidth}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={`${circumference}`}
            strokeDashoffset={strokeDashoffset}
          />
        </G>
      </Svg>
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          {children}
        </View>
      </View>
    </View>
  );
};

/* ============================================================================
   7. MAIN STANDALONE BOOST CENTRE MODULE
   ============================================================================ */

export const BoostCentreModule: React.FC<BoostCentreModuleProps> = ({
  storageAdapter,
  initialTheme = 'light',
  onExit,
}) => {
  const { isTabletOrLarger: isTablet } = useResponsiveLayout();

  const [state, setState] = useState<BoostCentreState>(() =>
    createInitialState(initialTheme)
  );
  const [route, setRoute] = useState<BoostRoute>('home');
  const [routeHistory, setRouteHistory] = useState<BoostRoute[]>([]);
  const [reduceMotion, setReduceMotion] = useState(false);

  // Toast State
  const [toast, setToast] = useState<{ message: string; type: ToastType } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Modals State
  const [profileModalVisible, setProfileModalVisible] = useState(false);
  const [hydrationSettingsVisible, setHydrationSettingsVisible] = useState(false);
  const [sleepLogModalVisible, setSleepLogModalVisible] = useState(false);
  const [editingSleepId, setEditingSleepId] = useState<string | null>(null);
  const [sleepGoalModalVisible, setSleepGoalModalVisible] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogConfig | null>(null);

  // Form states
  const [customWaterText, setCustomWaterText] = useState('');
  const [editingHydrationId, setEditingHydrationId] = useState<string | null>(null);
  const [editingHydrationAmount, setEditingHydrationAmount] = useState('');
  const [tempWaterGoal, setTempWaterGoal] = useState('2500');
  const [tempWaterUnit, setTempWaterUnit] = useState<HydrationUnit>('ml');
  const [tempWaterInterval, setTempWaterInterval] = useState(60);

  const [sleepFormDate, setSleepFormDate] = useState(getTodayISO());
  const [sleepFormStart, setSleepFormStart] = useState('23:00');
  const [sleepFormWake, setSleepFormWake] = useState('06:30');
  const [sleepFormQuality, setSleepFormQuality] = useState<SleepQuality>('Good');
  const [sleepFormNotes, setSleepFormNotes] = useState('');
  const [tempSleepTarget, setTempSleepTarget] = useState(480);

  // Guided Player State
  const [player, setPlayer] = useState<ActivePlayerState>(null);
  const playerRef = useRef<ActivePlayerState>(null);

  // Animations
  const [waterPopScale] = useState(() => new Animated.Value(1));
  const [breathScale] = useState(() => new Animated.Value(1));

  const theme = state.theme === 'dark' ? DARK_THEME : LIGHT_THEME;

  // Check system Reduce Motion preference
  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (mounted) setReduceMotion(enabled);
      })
      .catch((error: unknown) => {
        console.warn('Could not read the system reduce-motion setting:', error);
      });
    return () => {
      mounted = false;
    };
  }, []);

  // Load persisted state if storageAdapter is provided
  useEffect(() => {
    if (!storageAdapter) return;
    let active = true;
    storageAdapter
      .getItem(STORAGE_KEY)
      .then((raw) => {
        if (!active || !raw) return;
        const parsed: unknown = JSON.parse(raw);
        if (isBoostCentreState(parsed)) setState(parsed);
      })
      .catch((error: unknown) => {
        console.warn('Could not load Boost Centre data:', error);
      });
    return () => {
      active = false;
    };
  }, [storageAdapter]);

  // Persist state changes
  const persistState = useCallback(
    (next: BoostCentreState) => {
      if (!storageAdapter) return;
      storageAdapter.setItem(STORAGE_KEY, JSON.stringify(next)).catch((error: unknown) => {
        console.warn('Could not save Boost Centre data:', error);
      });
    },
    [storageAdapter]
  );

  const updateState = useCallback(
    (updater: (prev: BoostCentreState) => BoostCentreState) => {
      setState((prev) => {
        const next = updater(prev);
        persistState(next);
        return next;
      });
    },
    [persistState]
  );

  // Toast helper
  useEffect(() => () => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
  }, []);

  const showToast = useCallback((message: string, type: ToastType = 'info') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ message, type });
    toastTimerRef.current = setTimeout(() => setToast(null), 2400);
  }, []);

  // Navigation helpers
  const navigateTo = useCallback(
    (nextRoute: BoostRoute) => {
      if (nextRoute !== route) {
        setRouteHistory((prev) => [...prev, route]);
        setRoute(nextRoute);
      }
    },
    [route]
  );

  const navigateBack = useCallback(() => {
    if (routeHistory.length > 0) {
      const prev = routeHistory[routeHistory.length - 1];
      setRouteHistory((h) => h.slice(0, -1));
      setRoute(prev);
    } else if (route === 'movement-morning' || route === 'movement-study') {
      setRoute('movement-landing');
    } else if (route === 'meditation-morning' || route === 'meditation-study') {
      setRoute('meditation-landing');
    } else {
      setRoute('home');
    }
  }, [route, routeHistory]);

  // Android Hardware Back Button handling
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (confirmDialog) {
        setConfirmDialog(null);
        return true;
      }
      if (player) {
        if (player.completed) {
          setPlayer(null);
        } else {
          setPlayer((p) => (p ? { ...p, paused: true } : null));
          setConfirmDialog({
            title: 'Exit Guided Session?',
            message: 'Your current session progress will not be saved.',
            confirmLabel: 'Exit Session',
            onConfirm: () => setPlayer(null),
          });
        }
        return true;
      }
      if (route !== 'home') {
        navigateBack();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [confirmDialog, navigateBack, player, route]);

  // Guided Player Countdown Engine
  const completeActivePlayer = useCallback(
    (current: ActivePlayerState) => {
      if (!current) return;
      const nowTime = getCurrentTimeLabel();
      if (current.type === 'movement') {
        updateState((prev) => ({
          ...prev,
          movement: {
            completedToday: [
              {
                id: current.activity.id,
                title: current.activity.title,
                category: current.category,
                time: nowTime,
              },
              ...prev.movement.completedToday,
            ],
          },
        }));
      } else if (current.type === 'meditation') {
        updateState((prev) => ({
          ...prev,
          meditation: {
            completedToday: [
              {
                id: current.session.id,
                title: current.session.title,
                category: current.category,
                time: nowTime,
              },
              ...prev.meditation.completedToday,
            ],
          },
        }));
      } else if (current.type === 'eyecare') {
        updateState((prev) => ({
          ...prev,
          eyecare: {
            ...prev.eyecare,
            completedToday: [
              {
                id: current.activity.id,
                title: current.activity.title,
                time: nowTime,
              },
              ...prev.eyecare.completedToday,
            ],
          },
        }));
      }
      const completedPlayer = { ...current, completed: true, paused: true };
      playerRef.current = completedPlayer;
      setPlayer(completedPlayer);
    },
    [updateState]
  );

  useEffect(() => {
    playerRef.current = player;
  }, [player]);

  useEffect(() => {
    if (!player || player.paused || player.completed) return;
    const interval = setInterval(() => {
      const current = playerRef.current;
      if (!current || current.paused || current.completed) return;
      if (current.type === 'movement') {
        const nextSec = current.stepRemainingSec - 1;
        if (nextSec <= 0) {
          const nextStep = current.stepIndex + 1;
          if (nextStep >= current.activity.steps.length) {
            completeActivePlayer(current);
            return;
          }
          const nextPlayer = {
            ...current,
            stepIndex: nextStep,
            stepRemainingSec: current.activity.steps[nextStep].durationSec,
          };
          playerRef.current = nextPlayer;
          setPlayer(nextPlayer);
          return;
        }
        const nextPlayer = { ...current, stepRemainingSec: nextSec };
        playerRef.current = nextPlayer;
        setPlayer(nextPlayer);
        return;
      }
      if (current.type === 'meditation') {
        const nextRemaining = current.remainingSec - 1;
        if (nextRemaining <= 0) {
          completeActivePlayer(current);
          return;
        }
        const nextPlayer = {
          ...current,
          remainingSec: nextRemaining,
          elapsedSec: current.elapsedSec + 1,
        };
        playerRef.current = nextPlayer;
        setPlayer(nextPlayer);
        return;
      }
      const nextRemaining = current.remainingSec - 1;
      if (nextRemaining <= 0) {
        completeActivePlayer(current);
        return;
      }
      const nextPlayer = { ...current, remainingSec: nextRemaining };
      playerRef.current = nextPlayer;
      setPlayer(nextPlayer);
    }, 1000);
    return () => clearInterval(interval);
  }, [completeActivePlayer, player]);

  // Smooth Breathing Circle Animation for Meditation Player
  useEffect(() => {
    if (!player || player.type !== 'meditation' || player.completed) return;
    const targetScale = player.paused
      ? 1
      : getBreathingPhase(player.elapsedSec, player.session.breathPattern).scale;

    Animated.timing(breathScale, {
      toValue: targetScale,
      duration: reduceMotion ? 10 : 1200,
      easing: Easing.inOut(Easing.ease),
      useNativeDriver: true,
    }).start();
  }, [breathScale, player, reduceMotion]);

  // Hydration Helpers
  const getHydrationTotal = useCallback(
    (dateISO: string) => {
      const list = state.hydration.logsByDate[dateISO] || [];
      return list.reduce((sum, item) => sum + item.amountMl, 0);
    },
    [state.hydration.logsByDate]
  );

  const triggerWaterPop = useCallback(() => {
    if (reduceMotion) return;
    Animated.sequence([
      Animated.timing(waterPopScale, {
        toValue: 1.09,
        duration: 160,
        useNativeDriver: true,
      }),
      Animated.timing(waterPopScale, {
        toValue: 1,
        duration: 200,
        useNativeDriver: true,
      }),
    ]).start();
  }, [reduceMotion, waterPopScale]);

  const addWater = useCallback(
    (amountMl: number, dateISO?: string) => {
      const targetDate = dateISO || state.hydration.selectedDate || getTodayISO();
      const rounded = Math.round(amountMl);
      updateState((prev) => {
        const existing = prev.hydration.logsByDate[targetDate] || [];
        return {
          ...prev,
          hydration: {
            ...prev.hydration,
            logsByDate: {
              ...prev.hydration.logsByDate,
              [targetDate]: [
                { id: 'h_' + Date.now(), amountMl: rounded, time: getCurrentTimeLabel() },
                ...existing,
              ],
            },
          },
        };
      });
      triggerWaterPop();
      showToast(`Added ${formatWater(rounded, state.hydration.unit)}`, 'success');
    },
    [showToast, state.hydration.selectedDate, state.hydration.unit, triggerWaterPop, updateState]
  );

  const handleCustomWaterSubmit = () => {
    const val = parseFloat(customWaterText);
    if (Number.isNaN(val) || val <= 0) {
      showToast('Please enter a valid water amount.', 'warning');
      return;
    }
    const ml = state.hydration.unit === 'L' ? Math.round(val * 1000) : Math.round(val);
    if (ml < 10 || ml > 5000) {
      showToast('Enter an amount between 10 ml and 5000 ml.', 'warning');
      return;
    }
    addWater(ml);
    setCustomWaterText('');
  };

  const undoLastHydration = () => {
    const date = state.hydration.selectedDate || getTodayISO();
    const list = state.hydration.logsByDate[date] || [];
    if (list.length === 0) return;
    const removed = list[0];
    updateState((prev) => ({
      ...prev,
      hydration: {
        ...prev.hydration,
        logsByDate: {
          ...prev.hydration.logsByDate,
          [date]: list.slice(1),
        },
      },
    }));
    showToast(`Removed last entry (${formatWater(removed.amountMl, state.hydration.unit)})`, 'info');
  };

  const openHydrationEdit = (id: string, amountMl: number) => {
    setEditingHydrationId(id);
    setEditingHydrationAmount(String(state.hydration.unit === 'L' ? amountMl / 1000 : amountMl));
  };

  const saveHydrationEdit = () => {
    const value = Number(editingHydrationAmount);
    const amountMl = state.hydration.unit === 'L' ? Math.round(value * 1000) : Math.round(value);
    if (!Number.isFinite(value) || amountMl < 10 || amountMl > 5000) {
      showToast('Enter an amount between 10 ml and 5000 ml.', 'warning');
      return;
    }
    const date = state.hydration.selectedDate || getTodayISO();
    updateState((prev) => ({
      ...prev,
      hydration: {
        ...prev.hydration,
        logsByDate: {
          ...prev.hydration.logsByDate,
          [date]: (prev.hydration.logsByDate[date] || []).map((entry) =>
            entry.id === editingHydrationId ? { ...entry, amountMl } : entry
          ),
        },
      },
    }));
    setEditingHydrationId(null);
    showToast('Hydration entry updated', 'success');
  };

  const deleteHydrationEntry = (id: string) => {
    const date = state.hydration.selectedDate || getTodayISO();
    updateState((prev) => ({
      ...prev,
      hydration: {
        ...prev.hydration,
        logsByDate: {
          ...prev.hydration.logsByDate,
          [date]: (prev.hydration.logsByDate[date] || []).filter((e) => e.id !== id),
        },
      },
    }));
    showToast('Hydration entry deleted', 'info');
  };

  const openHydrationSettings = () => {
    setTempWaterGoal(String(state.hydration.goalMl));
    setTempWaterUnit(state.hydration.unit);
    setTempWaterInterval(state.hydration.reminderIntervalMins);
    setHydrationSettingsVisible(true);
  };

  const saveHydrationSettings = () => {
    const goalNum = parseInt(tempWaterGoal, 10);
    if (Number.isNaN(goalNum) || goalNum < 500 || goalNum > 6000) {
      showToast('Please set a goal between 500 ml and 6000 ml.', 'warning');
      return;
    }
    updateState((prev) => ({
      ...prev,
      hydration: {
        ...prev.hydration,
        goalMl: goalNum,
        unit: tempWaterUnit,
        reminderIntervalMins: tempWaterInterval,
      },
    }));
    setHydrationSettingsVisible(false);
    showToast('Hydration settings updated', 'success');
  };

  // Sleep Helpers
  const openSleepModal = (editId: string | null = null) => {
    const existing = editId ? state.sleep.logs.find((l) => l.id === editId) : null;
    setEditingSleepId(editId);
    setSleepFormDate(existing ? existing.date : getTodayISO());
    setSleepFormStart(existing ? existing.startTime : '23:00');
    setSleepFormWake(existing ? existing.wakeTime : '06:30');
    setSleepFormQuality(existing ? existing.quality : 'Good');
    setSleepFormNotes(existing ? existing.notes : '');
    setSleepLogModalVisible(true);
  };

  const saveSleepRecord = () => {
    if (!isValidDateISO(sleepFormDate.trim())) {
      showToast('Enter a valid date in YYYY-MM-DD format.', 'warning');
      return;
    }
    const durationMins = calculateSleepMinutes(sleepFormStart, sleepFormWake);
    if (durationMins < 30 || durationMins > 16 * 60) {
      showToast('Enter valid HH:MM times (30m – 16h duration).', 'warning');
      return;
    }
    updateState((prev) => {
      const nextLogs = editingSleepId
        ? prev.sleep.logs.map((l) =>
            l.id === editingSleepId
              ? {
                  id: editingSleepId,
                  date: sleepFormDate.trim(),
                  startTime: sleepFormStart.trim(),
                  wakeTime: sleepFormWake.trim(),
                  durationMins,
                  quality: sleepFormQuality,
                  notes: sleepFormNotes.trim(),
                  isSample: false,
                }
              : l
          )
        : [
            {
              id: 's_' + Date.now(),
              date: sleepFormDate.trim(),
              startTime: sleepFormStart.trim(),
              wakeTime: sleepFormWake.trim(),
              durationMins,
              quality: sleepFormQuality,
              notes: sleepFormNotes.trim(),
              isSample: false,
            },
            ...prev.sleep.logs,
          ];
      nextLogs.sort((a, b) => b.date.localeCompare(a.date));
      return { ...prev, sleep: { ...prev.sleep, logs: nextLogs } };
    });
    setSleepLogModalVisible(false);
    showToast(editingSleepId ? 'Sleep record updated' : 'Sleep record logged', 'success');
  };

  // Start Guided Sessions
  const startMovement = (category: MovementCategory, activity: MovementActivity) => {
    setPlayer({
      type: 'movement',
      category,
      activity,
      stepIndex: 0,
      stepRemainingSec: activity.steps[0].durationSec,
      paused: false,
      completed: false,
    });
  };

  const startMeditation = (category: MeditationCategory, session: MeditationSession) => {
    const totalSec = session.durationMin * 60;
    setPlayer({
      type: 'meditation',
      category,
      session,
      totalSec,
      remainingSec: totalSec,
      elapsedSec: 0,
      paused: false,
      completed: false,
    });
  };

  const startEyeSession = (activity: EyeCareActivity) => {
    setPlayer({
      type: 'eyecare',
      activity,
      totalSec: activity.durationSec,
      remainingSec: activity.durationSec,
      paused: false,
      completed: false,
    });
  };

  const startEye202020 = () => {
    startEyeSession({
      id: 'eye-202020',
      title: '20-20-20 Visual Break',
      durationSec: 20,
      visualType: '20-20-20',
      instructions:
        'Look away from your screen at an object roughly 20 feet away. Keep your gaze soft and blink naturally for 20 seconds.',
    });
  };

  // Toggle Theme
  const toggleTheme = () => {
    updateState((prev) => ({
      ...prev,
      theme: prev.theme === 'dark' ? 'light' : 'dark',
    }));
  };

  /* --------------------------------------------------------------------------
     HEADER RENDERER
     -------------------------------------------------------------------------- */
  const renderHeader = () => {
    if (route === 'home') {
      return (
        <View
          style={[
            styles.header,
            { backgroundColor: theme.bgApp, borderBottomColor: theme.border },
          ]}
        >
          <View style={styles.headerLeft}>
            {onExit ? (
              <TouchableOpacity
                onPress={onExit}
                accessibilityRole="button"
                accessibilityLabel="Back to Dashboard"
                style={[styles.iconBtn, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}
              >
                <Icon name="back" size={19} color={theme.textPrimary} />
              </TouchableOpacity>
            ) : null}
            <OwlLogoSVG size={36} />
            <View style={{ marginLeft: 10, flexShrink: 1 }}>
              <Text
                style={{
                  fontSize: 11,
                  fontWeight: '700',
                  color: theme.brandPrimary,
                  letterSpacing: 0.4,
                }}
                numberOfLines={1}
              >
                STUDY SAKHA{' '}
                <Text style={{ color: theme.textMuted, fontWeight: '500' }}>
                  • {getTimeGreeting()}
                </Text>
              </Text>
              <Text
                style={{
                  fontSize: 18,
                  fontWeight: '800',
                  color: theme.textPrimary,
                }}
              >
                Boost Centre
              </Text>
            </View>
          </View>
          <View style={styles.headerRight}>
            <TouchableOpacity
              onPress={toggleTheme}
              accessibilityLabel="Switch Theme"
              style={[
                styles.iconBtn,
                { backgroundColor: theme.bgSurface, borderColor: theme.border },
              ]}
            >
              <Icon
                name={theme.isDark ? 'sun' : 'moon'}
                size={19}
                color={theme.textSecondary}
              />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setProfileModalVisible(true)}
              accessibilityLabel="Wellness Profile"
              style={[
                styles.iconBtn,
                {
                  backgroundColor: theme.brandPrimaryLight,
                  borderColor: theme.border,
                },
              ]}
            >
              <Icon name="user" size={19} color={theme.brandPrimary} />
            </TouchableOpacity>
          </View>
        </View>
      );
    }

    const metaMap: Record<
      Exclude<BoostRoute, 'home'>,
      { title: string; sub: string; onSettings?: () => void }
    > = {
      hydration: {
        title: 'Hydration Tracker',
        sub: 'Daily Water Companion',
        onSettings: openHydrationSettings,
      },
      'movement-landing': { title: 'Body Movement', sub: 'Choose Your Routine' },
      'movement-morning': {
        title: 'Morning Movement',
        sub: 'Gentle Start to Your Day',
      },
      'movement-study': {
        title: 'Between Study Movement',
        sub: 'Posture & Stiffness Relief',
      },
      'meditation-landing': { title: 'Meditation', sub: 'Calm Mind & Recharge' },
      'meditation-morning': {
        title: 'Morning Meditation',
        sub: 'Clarity & Positivity',
      },
      'meditation-study': {
        title: 'Between Study Meditation',
        sub: 'Release Mental Fatigue',
      },
      eyecare: { title: 'Eye Care Centre', sub: 'Visual Comfort & Breaks' },
      sleep: {
        title: 'Sleep Wellness',
        sub: 'Rest Habits & Insights',
        onSettings: () => {
          setTempSleepTarget(state.sleep.targetMinutes);
          setSleepGoalModalVisible(true);
        },
      },
    };
    const meta = metaMap[route];

    return (
      <View
        style={[
          styles.header,
          { backgroundColor: theme.bgApp, borderBottomColor: theme.border },
        ]}
      >
        <View style={styles.headerLeft}>
          <TouchableOpacity
            onPress={navigateBack}
            accessibilityLabel="Go Back"
            style={[
              styles.iconBtn,
              { backgroundColor: theme.bgSurface, borderColor: theme.border },
            ]}
          >
            <Icon name="back" size={19} color={theme.textPrimary} />
          </TouchableOpacity>
          <View style={{ marginLeft: 10, flexShrink: 1 }}>
            <Text
              style={{
                fontSize: 16,
                fontWeight: '800',
                color: theme.textPrimary,
              }}
              numberOfLines={1}
            >
              {meta.title}
            </Text>
            <Text
              style={{ fontSize: 12, color: theme.textMuted }}
              numberOfLines={1}
            >
              {meta.sub}
            </Text>
          </View>
        </View>
        <View style={styles.headerRight}>
          {meta.onSettings && (
            <TouchableOpacity
              onPress={meta.onSettings}
              accessibilityLabel="Module Settings"
              style={[
                styles.iconBtn,
                { backgroundColor: theme.bgSurface, borderColor: theme.border },
              ]}
            >
              <Icon name="settings" size={19} color={theme.textSecondary} />
            </TouchableOpacity>
          )}
          <TouchableOpacity
            onPress={toggleTheme}
            accessibilityLabel="Switch Theme"
            style={[
              styles.iconBtn,
              { backgroundColor: theme.bgSurface, borderColor: theme.border },
            ]}
          >
            <Icon
              name={theme.isDark ? 'sun' : 'moon'}
              size={19}
              color={theme.textSecondary}
            />
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  /* --------------------------------------------------------------------------
     SCREEN 1: BOOST HOME DASHBOARD
     -------------------------------------------------------------------------- */
  const renderHomeScreen = () => {
    const today = getTodayISO();
    const waterToday = getHydrationTotal(today);
    const waterPct = Math.min(100, Math.round((waterToday / state.hydration.goalMl) * 100));
    const latestSleep = state.sleep.logs[0];
    const sleepDurationLabel = latestSleep
      ? formatDurationMins(latestSleep.durationMins)
      : 'Not logged';
    const sleepQualityLabel = latestSleep ? latestSleep.quality : 'Log your sleep';

    return (
      <View style={styles.screenStack}>
        {/* Hero Card */}
        <View
          style={[
            styles.card,
            styles.heroCard,
            { backgroundColor: theme.heroBg, borderColor: theme.border },
          ]}
        >
          <View style={{ flex: 1, paddingRight: 12 }}>
            <View
              style={[
                styles.pillBadge,
                { backgroundColor: theme.brandPrimaryLight, alignSelf: 'flex-start' },
              ]}
            >
              <Text style={{ fontSize: 11, fontWeight: '700', color: theme.brandPrimary }}>
                Daily Wellness Companion
              </Text>
            </View>
            <Text
              style={{
                fontSize: 21,
                fontWeight: '800',
                color: theme.textPrimary,
                marginTop: 8,
                lineHeight: 26,
              }}
            >
              Take Care of Yourself
            </Text>
            <Text
              style={{
                fontSize: 13,
                color: theme.textSecondary,
                marginTop: 6,
                lineHeight: 19,
              }}
            >
              Small healthy habits, better study days.
            </Text>
          </View>
          <HeroOwlSVG isDark={theme.isDark} reduceMotion={reduceMotion} />
        </View>

        <View style={styles.sectionHeaderRow}>
          <Text style={[styles.sectionLabel, { color: theme.textMuted }]}>
            WELLNESS MODULES
          </Text>
          <Text style={{ fontSize: 12, color: theme.textMuted }}>5 Core Habits</Text>
        </View>

        {/* Module 1: Hydration Tracker */}
        <TouchableOpacity
          activeOpacity={0.92}
          onPress={() => navigateTo('hydration')}
          style={[
            styles.card,
            {
              backgroundColor: theme.bgSurface,
              borderColor: theme.border,
              borderLeftWidth: 4,
              borderLeftColor: theme.skyAccent,
            },
          ]}
        >
          <View style={styles.cardTopRow}>
            <View style={styles.moduleTitleRow}>
              <View style={[styles.moduleIconBox, { backgroundColor: theme.skyBg }]}>
                <Icon name="droplet" size={20} color={theme.skyAccent} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
                  Hydration Tracker
                </Text>
                <Text style={[styles.cardSub, { color: theme.textMuted }]}>
                  Stay hydrated throughout the day.
                </Text>
              </View>
            </View>
            <CircularProgressRing
              size={48}
              strokeWidth={4.5}
              progressPct={waterPct}
              trackColor={theme.isDark ? '#1E293B' : '#E0F2FE'}
              progressColor={theme.skyAccent}
            >
              <Text style={{ fontSize: 10, fontWeight: '800', color: theme.skyText }}>
                {waterPct}%
              </Text>
            </CircularProgressRing>
          </View>
          <View style={[styles.cardFooterRow, { borderTopColor: theme.border }]}>
            <Text style={{ fontSize: 13, color: theme.textMuted }}>
              <Text style={{ fontWeight: '800', color: theme.textPrimary, fontSize: 14 }}>
                {formatWater(waterToday, state.hydration.unit)}
              </Text>{' '}
              / {formatWater(state.hydration.goalMl, state.hydration.unit)}
            </Text>
            <TouchableOpacity
              onPress={() => addWater(250, today)}
              style={[styles.smallSolidBtn, { backgroundColor: '#0284C7' }]}
            >
              <Icon name="plus" size={14} color="#FFFFFF" />
              <Text style={styles.smallSolidBtnText}>
                Quick Add +{state.hydration.unit === 'L' ? '0.25 L' : '250 ml'}
              </Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>

        {/* Grid for remaining 4 cards on Tablet, stacked on Phone */}
        <View style={[styles.gridContainer, isTablet && styles.gridTwoCol]}>
          {/* Module 2: Body Movement */}
          <TouchableOpacity
            activeOpacity={0.92}
            onPress={() => navigateTo('movement-landing')}
            style={[
              styles.card,
              isTablet && styles.gridHalfCard,
              {
                backgroundColor: theme.bgSurface,
                borderColor: theme.border,
                borderLeftWidth: 4,
                borderLeftColor: theme.emeraldAccent,
              },
            ]}
          >
            <View style={styles.cardTopRow}>
              <View style={styles.moduleTitleRow}>
                <View style={[styles.moduleIconBox, { backgroundColor: theme.emeraldBg }]}>
                  <Icon name="activity" size={20} color={theme.emeraldAccent} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
                    Body Movement
                  </Text>
                  <Text style={[styles.cardSub, { color: theme.textMuted }]}>
                    Refresh your body and stay active.
                  </Text>
                </View>
              </View>
              <Icon name="chevronRight" size={16} color={theme.textMuted} />
            </View>
            <View style={[styles.twoBtnRow, { borderTopColor: theme.border }]}>
              <TouchableOpacity
                onPress={() => navigateTo('movement-morning')}
                style={[
                  styles.miniCategoryBtn,
                  { backgroundColor: theme.amberBg, borderColor: theme.amberBorder },
                ]}
              >
                <Text style={{ fontSize: 11, fontWeight: '700', color: theme.amberText }}>
                  Morning
                </Text>
                <Text style={{ fontSize: 10, color: theme.amberText, opacity: 0.8 }}>
                  6 routines
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => navigateTo('movement-study')}
                style={[
                  styles.miniCategoryBtn,
                  { backgroundColor: theme.emeraldBg, borderColor: theme.emeraldBorder },
                ]}
              >
                <Text style={{ fontSize: 11, fontWeight: '700', color: theme.emeraldText }}>
                  Between Study
                </Text>
                <Text style={{ fontSize: 10, color: theme.emeraldText, opacity: 0.8 }}>
                  6 desk breaks
                </Text>
              </TouchableOpacity>
            </View>
          </TouchableOpacity>

          {/* Module 3: Meditation */}
          <TouchableOpacity
            activeOpacity={0.92}
            onPress={() => navigateTo('meditation-landing')}
            style={[
              styles.card,
              isTablet && styles.gridHalfCard,
              {
                backgroundColor: theme.bgSurface,
                borderColor: theme.border,
                borderLeftWidth: 4,
                borderLeftColor: theme.violetAccent,
              },
            ]}
          >
            <View style={styles.cardTopRow}>
              <View style={styles.moduleTitleRow}>
                <View style={[styles.moduleIconBox, { backgroundColor: theme.violetBg }]}>
                  <Icon name="wind" size={20} color={theme.violetAccent} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
                    Meditation
                  </Text>
                  <Text style={[styles.cardSub, { color: theme.textMuted }]}>
                    Calm your mind and recharge.
                  </Text>
                </View>
              </View>
              <Icon name="chevronRight" size={16} color={theme.textMuted} />
            </View>
            <View style={[styles.twoBtnRow, { borderTopColor: theme.border }]}>
              <TouchableOpacity
                onPress={() => navigateTo('meditation-morning')}
                style={[
                  styles.miniCategoryBtn,
                  { backgroundColor: theme.orangeBg, borderColor: theme.orangeBorder },
                ]}
              >
                <Text style={{ fontSize: 11, fontWeight: '700', color: theme.orangeText }}>
                  Morning
                </Text>
                <Text style={{ fontSize: 10, color: theme.orangeText, opacity: 0.8 }}>
                  5 sessions
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => navigateTo('meditation-study')}
                style={[
                  styles.miniCategoryBtn,
                  { backgroundColor: theme.violetBg, borderColor: theme.violetBorder },
                ]}
              >
                <Text style={{ fontSize: 11, fontWeight: '700', color: theme.violetText }}>
                  Between Study
                </Text>
                <Text style={{ fontSize: 10, color: theme.violetText, opacity: 0.8 }}>
                  5 resets
                </Text>
              </TouchableOpacity>
            </View>
          </TouchableOpacity>

          {/* Module 4: Eye Care Centre */}
          <TouchableOpacity
            activeOpacity={0.92}
            onPress={() => navigateTo('eyecare')}
            style={[
              styles.card,
              isTablet && styles.gridHalfCard,
              {
                backgroundColor: theme.bgSurface,
                borderColor: theme.border,
                borderLeftWidth: 4,
                borderLeftColor: theme.cyanAccent,
              },
            ]}
          >
            <View style={styles.cardTopRow}>
              <View style={styles.moduleTitleRow}>
                <View style={[styles.moduleIconBox, { backgroundColor: theme.cyanBg }]}>
                  <Icon name="eye" size={20} color={theme.cyanAccent} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
                    Eye Care Centre
                  </Text>
                  <Text style={[styles.cardSub, { color: theme.textMuted }]}>
                    Give your eyes a refreshing break.
                  </Text>
                </View>
              </View>
              <Icon name="chevronRight" size={16} color={theme.textMuted} />
            </View>
            <View style={[styles.cardFooterRow, { borderTopColor: theme.border }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                <Icon
                  name="bell"
                  size={14}
                  color={
                    state.eyecare.remindersEnabled ? theme.emeraldAccent : theme.textMuted
                  }
                />
                <Text
                  style={{
                    fontSize: 11,
                    fontWeight: '600',
                    color: state.eyecare.remindersEnabled
                      ? theme.emeraldAccent
                      : theme.textMuted,
                  }}
                >
                  {state.eyecare.remindersEnabled
                    ? `Every ${state.eyecare.intervalMins}m`
                    : 'Reminders Off'}
                </Text>
              </View>
              <TouchableOpacity
                onPress={startEye202020}
                style={[
                  styles.smallOutlineBtn,
                  { backgroundColor: theme.cyanBg, borderColor: theme.cyanBorder },
                ]}
              >
                <Text style={{ fontSize: 11, fontWeight: '700', color: theme.cyanText }}>
                  20-20-20 Guide
                </Text>
              </TouchableOpacity>
            </View>
          </TouchableOpacity>

          {/* Module 5: Sleep Wellness */}
          <TouchableOpacity
            activeOpacity={0.92}
            onPress={() => navigateTo('sleep')}
            style={[
              styles.card,
              isTablet && styles.gridHalfCard,
              {
                backgroundColor: theme.bgSurface,
                borderColor: theme.border,
                borderLeftWidth: 4,
                borderLeftColor: theme.indigoAccent,
              },
            ]}
          >
            <View style={styles.cardTopRow}>
              <View style={styles.moduleTitleRow}>
                <View style={[styles.moduleIconBox, { backgroundColor: theme.indigoBg }]}>
                  <Icon name="moon" size={20} color={theme.indigoAccent} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>
                    Sleep Wellness
                  </Text>
                  <Text style={[styles.cardSub, { color: theme.textMuted }]}>
                    Build healthier sleep habits.
                  </Text>
                </View>
              </View>
              <Icon name="chevronRight" size={16} color={theme.textMuted} />
            </View>
            <View style={[styles.cardFooterRow, { borderTopColor: theme.border }]}>
              <View>
                <Text style={{ fontSize: 12, fontWeight: '800', color: theme.textPrimary }}>
                  {sleepDurationLabel}
                </Text>
                <Text style={{ fontSize: 11, color: theme.textMuted }}>
                  Quality: {sleepQualityLabel}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => navigateTo('sleep')}
                style={[
                  styles.smallOutlineBtn,
                  { backgroundColor: theme.indigoBg, borderColor: theme.indigoBorder },
                ]}
              >
                <Text style={{ fontSize: 11, fontWeight: '700', color: theme.indigoText }}>
                  Sleep Insights
                </Text>
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        </View>

        {/* Today&apos;s Wellness Summary */}
        <View
          style={[
            styles.card,
            { backgroundColor: theme.bgSurface, borderColor: theme.border },
          ]}
        >
          <View style={styles.sectionHeaderRow}>
            <Text style={{ fontSize: 14, fontWeight: '800', color: theme.textPrimary }}>
              Today&apos;s Wellness Summary
            </Text>
            <Text style={{ fontSize: 11, color: theme.textMuted }}>
              {new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
            </Text>
          </View>
          <View style={styles.summaryGrid}>
            {[
              { label: 'Hydration', val: `${waterPct}%`, color: theme.skyAccent },
              {
                label: 'Movement',
                val: `${state.movement.completedToday.length} done`,
                color: theme.emeraldAccent,
              },
              {
                label: 'Meditation',
                val: `${state.meditation.completedToday.length} done`,
                color: theme.violetAccent,
              },
              {
                label: 'Eye Care',
                val: `${state.eyecare.completedToday.length} done`,
                color: theme.cyanAccent,
              },
              { label: 'Last Sleep', val: sleepDurationLabel, color: theme.indigoAccent },
            ].map((item) => (
              <View
                key={item.label}
                style={[styles.summaryBox, { backgroundColor: theme.bgSubtle }]}
              >
                <Text
                  style={{
                    fontSize: 10,
                    fontWeight: '700',
                    color: item.color,
                    textTransform: 'uppercase',
                  }}
                >
                  {item.label}
                </Text>
                <Text
                  style={{
                    fontSize: 13,
                    fontWeight: '800',
                    color: theme.textPrimary,
                    marginTop: 2,
                  }}
                >
                  {item.val}
                </Text>
              </View>
            ))}
          </View>
        </View>
      </View>
    );
  };

  /* --------------------------------------------------------------------------
     SCREEN 2: HYDRATION TRACKER
     -------------------------------------------------------------------------- */
  const renderHydrationScreen = () => {
    const selectedDate = state.hydration.selectedDate || getTodayISO();
    const logs = state.hydration.logsByDate[selectedDate] || [];
    const consumed = getHydrationTotal(selectedDate);
    const goal = state.hydration.goalMl;
    const remaining = Math.max(0, goal - consumed);
    const pct = Math.min(100, Math.round((consumed / goal) * 100));

    const last7: { iso: string; label: string; total: number }[] = [];
    let weekSum = 0;
    for (let i = 6; i >= 0; i--) {
      const iso = getPastDateISO(i);
      const total = getHydrationTotal(iso);
      weekSum += total;
      last7.push({ iso, label: formatDayLabel(iso), total });
    }
    const weeklyAvg = Math.round(weekSum / 7);
    const maxBar = Math.max(goal, ...last7.map((d) => d.total), 1000);
    const goalLineY = 105 - (goal / maxBar) * 90;

    return (
      <View style={styles.screenStack}>
        {/* Date Selector Strip */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={{ flexDirection: 'row', gap: 8, paddingVertical: 2 }}>
            {last7.map((d) => {
              const active = d.iso === selectedDate;
              return (
                <TouchableOpacity
                  key={d.iso}
                  onPress={() =>
                    updateState((prev) => ({
                      ...prev,
                      hydration: { ...prev.hydration, selectedDate: d.iso },
                    }))
                  }
                  style={[
                    styles.datePill,
                    {
                      backgroundColor: active ? '#0284C7' : theme.bgSurface,
                      borderColor: active ? '#0284C7' : theme.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 10,
                      fontWeight: '600',
                      color: active ? '#E0F2FE' : theme.textMuted,
                    }}
                  >
                    {d.label}
                  </Text>
                  <Text
                    style={{
                      fontSize: 13,
                      fontWeight: '800',
                      color: active ? '#FFFFFF' : theme.textPrimary,
                      marginTop: 2,
                    }}
                  >
                    {Number(d.iso.split('-')[2])}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </ScrollView>

        {/* Main Progress Ring Card */}
        <View
          style={[
            styles.card,
            {
              backgroundColor: theme.bgSurface,
              borderColor: theme.border,
              alignItems: 'center',
            },
          ]}
        >
          <View style={[styles.sectionHeaderRow, { width: '100%' }]}>
            <Text style={{ fontSize: 12, fontWeight: '700', color: theme.textSecondary }}>
              {formatShortDate(selectedDate)}
            </Text>
            <TouchableOpacity onPress={openHydrationSettings}>
              <Text style={{ fontSize: 12, fontWeight: '700', color: theme.skyAccent }}>
                Goal: {formatWater(goal, state.hydration.unit)}
              </Text>
            </TouchableOpacity>
          </View>

          <Animated.View
            style={{ marginVertical: 12, transform: [{ scale: waterPopScale }] }}
          >
            <CircularProgressRing
              size={184}
              strokeWidth={12}
              progressPct={pct}
              trackColor={theme.isDark ? '#1E293B' : '#E0F2FE'}
              progressColor="#0284C7"
            >
              <Svg width={26} height={26} viewBox="0 0 24 24" fill="#0284C7">
                <Path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" />
              </Svg>
              <Text
                style={{
                  fontSize: 22,
                  fontWeight: '800',
                  color: theme.textPrimary,
                  marginTop: 4,
                }}
              >
                {formatWater(consumed, state.hydration.unit)}
              </Text>
              <Text style={{ fontSize: 12, fontWeight: '700', color: theme.skyAccent }}>
                {pct}% of daily goal
              </Text>
            </CircularProgressRing>
          </Animated.View>

          <View
            style={[
              styles.threeColRow,
              { borderTopColor: theme.border, width: '100%', paddingTop: 12 },
            ]}
          >
            <View style={{ alignItems: 'center', flex: 1 }}>
              <Text style={{ fontSize: 11, color: theme.textMuted }}>Consumed</Text>
              <Text style={{ fontSize: 14, fontWeight: '800', color: theme.textPrimary }}>
                {formatWater(consumed, state.hydration.unit)}
              </Text>
            </View>
            <View style={{ alignItems: 'center', flex: 1 }}>
              <Text style={{ fontSize: 11, color: theme.textMuted }}>Remaining</Text>
              <Text style={{ fontSize: 14, fontWeight: '800', color: theme.skyAccent }}>
                {formatWater(remaining, state.hydration.unit)}
              </Text>
            </View>
            <View style={{ alignItems: 'center', flex: 1 }}>
              <Text style={{ fontSize: 11, color: theme.textMuted }}>Target</Text>
              <Text style={{ fontSize: 14, fontWeight: '800', color: theme.textPrimary }}>
                {formatWater(goal, state.hydration.unit)}
              </Text>
            </View>
          </View>
        </View>

        {/* Quick Add Water */}
        <View
          style={[
            styles.card,
            { backgroundColor: theme.bgSurface, borderColor: theme.border, gap: 12 },
          ]}
        >
          <View style={styles.sectionHeaderRow}>
            <Text style={{ fontSize: 14, fontWeight: '800', color: theme.textPrimary }}>
              Quick Add Water
            </Text>
            {logs.length > 0 && (
              <TouchableOpacity
                onPress={undoLastHydration}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
              >
                <Icon name="undo" size={14} color={theme.textSecondary} />
                <Text style={{ fontSize: 12, fontWeight: '700', color: theme.textSecondary }}>
                  Undo Last
                </Text>
              </TouchableOpacity>
            )}
          </View>

          <View style={{ flexDirection: 'row', gap: 8 }}>
            {[150, 250, 350, 500].map((amt) => (
              <TouchableOpacity
                key={amt}
                onPress={() => addWater(amt)}
                style={[
                  styles.quickWaterBtn,
                  { backgroundColor: theme.skyBg, borderColor: theme.skyBorder },
                ]}
              >
                <Text style={{ fontSize: 12, fontWeight: '800', color: theme.skyText }}>
                  +{state.hydration.unit === 'L' ? `${amt / 1000}L` : `${amt}ml`}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TextInput
              value={customWaterText}
              onChangeText={setCustomWaterText}
              keyboardType="numeric"
              placeholder={`Custom amount (${state.hydration.unit})`}
              placeholderTextColor={theme.textMuted}
              style={[
                styles.input,
                {
                  flex: 1,
                  backgroundColor: theme.bgSubtle,
                  borderColor: theme.border,
                  color: theme.textPrimary,
                },
              ]}
            />
            <TouchableOpacity
              onPress={handleCustomWaterSubmit}
              style={[styles.primaryBtn, { backgroundColor: '#2B4C7E', paddingHorizontal: 18 }]}
            >
              <Text style={styles.primaryBtnText}>Add</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Reminder Toggle */}
        <View
          style={[
            styles.card,
            {
              backgroundColor: theme.bgSurface,
              borderColor: theme.border,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
            },
          ]}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
            <View style={[styles.moduleIconBox, { backgroundColor: theme.skyBg }]}>
              <Icon name="bell" size={18} color={theme.skyAccent} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 14, fontWeight: '700', color: theme.textPrimary }}>
                Hydration Reminders
              </Text>
              <Text style={{ fontSize: 11, color: theme.textMuted }}>
                {state.hydration.remindersEnabled
                  ? `Preference: Every ${state.hydration.reminderIntervalMins} mins`
                  : 'Reminders paused'}{' '}
                (Prototype setting)
              </Text>
            </View>
          </View>
          <ToggleSwitch
            value={state.hydration.remindersEnabled}
            activeColor="#0284C7"
            isDark={theme.isDark}
            onToggle={() => {
              const nextVal = !state.hydration.remindersEnabled;
              updateState((prev) => ({
                ...prev,
                hydration: { ...prev.hydration, remindersEnabled: nextVal },
              }));
              showToast(
                nextVal
                  ? 'Hydration reminder preference enabled'
                  : 'Hydration reminders paused',
                'info'
              );
            }}
          />
        </View>

        {/* Intake History */}
        <View
          style={[
            styles.card,
            { backgroundColor: theme.bgSurface, borderColor: theme.border, gap: 10 },
          ]}
        >
          <View style={styles.sectionHeaderRow}>
            <Text style={{ fontSize: 14, fontWeight: '800', color: theme.textPrimary }}>
              Intake History ({formatShortDate(selectedDate)})
            </Text>
            <Text style={{ fontSize: 12, color: theme.textMuted }}>
              {logs.length} {logs.length === 1 ? 'entry' : 'entries'}
            </Text>
          </View>
          {logs.length === 0 ? (
            <View style={[styles.emptyBox, { backgroundColor: theme.bgSubtle }]}>
              <Text style={{ fontSize: 12, color: theme.textMuted, textAlign: 'center' }}>
                No water logged for {formatShortDate(selectedDate)} yet. Use Quick Add above to
                record an intake.
              </Text>
            </View>
          ) : (
            logs.map((entry) => (
              <View
                key={entry.id}
                style={[styles.historyRow, { backgroundColor: theme.bgSubtle }]}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <View
                    style={{
                      width: 9,
                      height: 9,
                      borderRadius: 5,
                      backgroundColor: '#0284C7',
                    }}
                  />
                  <View>
                    <Text
                      style={{ fontSize: 14, fontWeight: '800', color: theme.textPrimary }}
                    >
                      {formatWater(entry.amountMl, state.hydration.unit)}
                    </Text>
                    <Text style={{ fontSize: 11, color: theme.textMuted }}>
                      {entry.time}
                    </Text>
                  </View>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <TouchableOpacity
                    onPress={() => openHydrationEdit(entry.id, entry.amountMl)}
                    style={{ padding: 6 }}
                    accessibilityRole="button"
                    accessibilityLabel="Edit hydration entry"
                  >
                    <Icon name="edit" size={16} color={theme.textMuted} />
                  </TouchableOpacity>
                  <TouchableOpacity
                  onPress={() => deleteHydrationEntry(entry.id)}
                  style={{ padding: 6 }}
                  accessibilityRole="button"
                  accessibilityLabel="Delete hydration entry"
                >
                  <Icon name="trash" size={16} color={theme.textMuted} />
                  </TouchableOpacity>
                </View>
              </View>
            ))
          )}
        </View>

        {/* Weekly Hydration Insights Chart */}
        <View
          style={[
            styles.card,
            { backgroundColor: theme.bgSurface, borderColor: theme.border, gap: 10 },
          ]}
        >
          <View style={styles.sectionHeaderRow}>
            <View>
              <Text style={{ fontSize: 14, fontWeight: '800', color: theme.textPrimary }}>
                Weekly Hydration Insights
              </Text>
              <Text style={{ fontSize: 12, color: theme.textMuted }}>
                7-day average:{' '}
                <Text style={{ fontWeight: '700', color: theme.textPrimary }}>
                  {formatWater(weeklyAvg, state.hydration.unit)}
                </Text>
              </Text>
            </View>
            <View style={[styles.pillBadge, { backgroundColor: theme.skyBg }]}>
              <Text style={{ fontSize: 11, fontWeight: '700', color: theme.skyText }}>
                {Math.round((weeklyAvg / goal) * 100)}% avg goal
              </Text>
            </View>
          </View>

          <Svg width="100%" height={140} viewBox="0 0 320 135">
            <Line
              x1="0"
              y1={goalLineY}
              x2="320"
              y2={goalLineY}
              stroke="#0284C7"
              strokeWidth={1.2}
              strokeDasharray="4 4"
              opacity={0.5}
            />
            {last7.map((d, idx) => {
              const barH = Math.max(5, (d.total / maxBar) * 90);
              const x = idx * 45 + 12;
              const y = 105 - barH;
              const isSelected = d.iso === selectedDate;
              return (
                <G
                  key={d.iso}
                  onPress={() =>
                    updateState((prev) => ({
                      ...prev,
                      hydration: { ...prev.hydration, selectedDate: d.iso },
                    }))
                  }
                >
                  <Rect
                    x={x}
                    y={y}
                    width={24}
                    height={barH}
                    rx={6}
                    fill={
                      isSelected
                        ? '#0284C7'
                        : theme.isDark
                        ? '#0C4A6E'
                        : '#7DD3FC'
                    }
                  />
                  <SvgText
                    x={x + 12}
                    y={124}
                    textAnchor="middle"
                    fontSize={10}
                    fill={theme.textMuted}
                  >
                    {d.label}
                  </SvgText>
                </G>
              );
            })}
          </Svg>
        </View>
      </View>
    );
  };

  /* --------------------------------------------------------------------------
     SCREEN 3: BODY MOVEMENT (LANDING & CATEGORY LISTS)
     -------------------------------------------------------------------------- */
  const renderMovementLanding = () => (
    <View style={styles.screenStack}>
      <Text style={{ fontSize: 13, color: theme.textSecondary }}>
        Select the movement category that matches your current part of the day.
      </Text>

      {/* Morning Movement */}
      <TouchableOpacity
        activeOpacity={0.92}
        onPress={() => navigateTo('movement-morning')}
        style={[
          styles.card,
          {
            backgroundColor: theme.amberBg,
            borderColor: theme.amberBorder,
            flexDirection: 'row',
            alignItems: 'flex-start',
            gap: 12,
          },
        ]}
      >
        <View style={{ flex: 1, gap: 8 }}>
          <View
            style={[
              styles.pillBadge,
              {
                backgroundColor: theme.isDark ? '#451A03' : '#FEF3C7',
                alignSelf: 'flex-start',
              },
            ]}
          >
            <Text style={{ fontSize: 11, fontWeight: '700', color: theme.amberText }}>
              Sunrise Routine • 6 Activities
            </Text>
          </View>
          <Text style={{ fontSize: 19, fontWeight: '800', color: theme.textPrimary }}>
            Morning Movement
          </Text>
          <Text style={{ fontSize: 13, color: theme.textSecondary, lineHeight: 19 }}>
            Wake up your body and begin your day with gentle movement.
          </Text>
          <View
            style={[
              styles.smallSolidBtn,
              { backgroundColor: '#B87314', alignSelf: 'flex-start', marginTop: 4 },
            ]}
          >
            <Text style={styles.smallSolidBtnText}>Explore Morning Routines</Text>
            <Icon name="chevronRight" size={14} color="#FFFFFF" />
          </View>
        </View>
        <PoseIllustrationSVG
          poseType="overhead-stretch"
          accentColor="#B87314"
          isDark={theme.isDark}
        />
      </TouchableOpacity>

      {/* Between Study Movement */}
      <TouchableOpacity
        activeOpacity={0.92}
        onPress={() => navigateTo('movement-study')}
        style={[
          styles.card,
          {
            backgroundColor: theme.emeraldBg,
            borderColor: theme.emeraldBorder,
            flexDirection: 'row',
            alignItems: 'flex-start',
            gap: 12,
          },
        ]}
      >
        <View style={{ flex: 1, gap: 8 }}>
          <View
            style={[
              styles.pillBadge,
              {
                backgroundColor: theme.isDark ? '#064E3B' : '#D1FAE5',
                alignSelf: 'flex-start',
              },
            ]}
          >
            <Text style={{ fontSize: 11, fontWeight: '700', color: theme.emeraldText }}>
              Desk & Posture Relief • 6 Activities
            </Text>
          </View>
          <Text style={{ fontSize: 19, fontWeight: '800', color: theme.textPrimary }}>
            Between Study Movement
          </Text>
          <Text style={{ fontSize: 13, color: theme.textSecondary, lineHeight: 19 }}>
            Release stiffness and refresh your body between study sessions.
          </Text>
          <View
            style={[
              styles.smallSolidBtn,
              { backgroundColor: '#1E7E4E', alignSelf: 'flex-start', marginTop: 4 },
            ]}
          >
            <Text style={styles.smallSolidBtnText}>Explore Study Breaks</Text>
            <Icon name="chevronRight" size={14} color="#FFFFFF" />
          </View>
        </View>
        <PoseIllustrationSVG
          poseType="neck-tilt"
          accentColor="#1E7E4E"
          isDark={theme.isDark}
        />
      </TouchableOpacity>

      {/* Safety Note */}
      <View
        style={[
          styles.safetyBanner,
          { backgroundColor: theme.bgSubtle, borderColor: theme.border },
        ]}
      >
        <Icon name="shield" size={16} color={theme.brandSecondary} />
        <Text style={{ fontSize: 12, color: theme.textSecondary, flex: 1 }}>
          Move gently, avoid pain, and stop if you feel discomfort.
        </Text>
      </View>
    </View>
  );

  const renderMovementList = (category: MovementCategory) => {
    const isMorning = category === 'morning';
    const accent = isMorning ? '#B87314' : '#1E7E4E';
    const list = MOVEMENT_DATA[category];

    return (
      <View style={styles.screenStack}>
        <View
          style={[
            styles.card,
            {
              backgroundColor: isMorning ? theme.amberBg : theme.emeraldBg,
              borderColor: isMorning ? theme.amberBorder : theme.emeraldBorder,
            },
          ]}
        >
          <Text
            style={{
              fontSize: 11,
              fontWeight: '800',
              textTransform: 'uppercase',
              color: isMorning ? theme.amberText : theme.emeraldText,
            }}
          >
            {isMorning ? 'Morning Movement' : 'Between Study Movement'}
          </Text>
          <Text
            style={{
              fontSize: 13,
              color: isMorning ? theme.amberText : theme.emeraldText,
              marginTop: 4,
            }}
          >
            {isMorning
              ? 'Wake up your body gently with mobility, stretching, and light movement.'
              : 'Targeted relief for neck, shoulders, wrists, and spine during prolonged sitting.'}
          </Text>
        </View>

        <View style={[styles.gridContainer, isTablet && styles.gridTwoCol]}>
          {list.map((act) => (
            <View
              key={act.id}
              style={[
                styles.card,
                isTablet && styles.gridHalfCard,
                { backgroundColor: theme.bgSurface, borderColor: theme.border },
              ]}
            >
              <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
                <PoseIllustrationSVG
                  poseType={act.poseType}
                  accentColor={accent}
                  isDark={theme.isDark}
                />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 15, fontWeight: '800', color: theme.textPrimary }}>
                    {act.title}
                  </Text>
                  <Text
                    style={{
                      fontSize: 12,
                      color: theme.textMuted,
                      marginTop: 4,
                      lineHeight: 17,
                    }}
                  >
                    {act.description}
                  </Text>
                </View>
              </View>
              <View style={[styles.cardFooterRow, { borderTopColor: theme.border }]}>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <View style={[styles.tagChip, { backgroundColor: theme.bgSubtle }]}>
                    <Text style={{ fontSize: 11, fontWeight: '600', color: theme.textSecondary }}>
                      {act.durationMin} min
                    </Text>
                  </View>
                  <View style={[styles.tagChip, { backgroundColor: theme.bgSubtle }]}>
                    <Text style={{ fontSize: 11, fontWeight: '600', color: theme.textSecondary }}>
                      {act.difficulty}
                    </Text>
                  </View>
                </View>
                <TouchableOpacity
                  onPress={() => startMovement(category, act)}
                  style={[styles.smallSolidBtn, { backgroundColor: accent }]}
                >
                  <Icon name="play" size={12} color="#FFFFFF" />
                  <Text style={styles.smallSolidBtnText}>Start</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))}
        </View>
      </View>
    );
  };

  /* --------------------------------------------------------------------------
     SCREEN 4: MEDITATION (LANDING & CATEGORY LISTS)
     -------------------------------------------------------------------------- */
  const renderMeditationLanding = () => (
    <View style={styles.screenStack}>
      <Text style={{ fontSize: 13, color: theme.textSecondary }}>
        Choose a guided visual mindfulness session tailored for your moment.
      </Text>

      {/* Morning Meditation */}
      <TouchableOpacity
        activeOpacity={0.92}
        onPress={() => navigateTo('meditation-morning')}
        style={[
          styles.card,
          {
            backgroundColor: theme.orangeBg,
            borderColor: theme.orangeBorder,
            flexDirection: 'row',
            alignItems: 'flex-start',
            gap: 12,
          },
        ]}
      >
        <View style={{ flex: 1, gap: 8 }}>
          <View
            style={[
              styles.pillBadge,
              {
                backgroundColor: theme.isDark ? '#431407' : '#FFEDD5',
                alignSelf: 'flex-start',
              },
            ]}
          >
            <Text style={{ fontSize: 11, fontWeight: '700', color: theme.orangeText }}>
              Warm Sunrise • 5 Sessions
            </Text>
          </View>
          <Text style={{ fontSize: 19, fontWeight: '800', color: theme.textPrimary }}>
            Morning Meditation
          </Text>
          <Text style={{ fontSize: 13, color: theme.textSecondary, lineHeight: 19 }}>
            Start your day with clarity, positivity and mental calm.
          </Text>
          <View
            style={[
              styles.smallSolidBtn,
              { backgroundColor: '#B87314', alignSelf: 'flex-start', marginTop: 4 },
            ]}
          >
            <Text style={styles.smallSolidBtnText}>Morning Sessions</Text>
            <Icon name="chevronRight" size={14} color="#FFFFFF" />
          </View>
        </View>
        <Svg width={64} height={64} viewBox="0 0 80 80" fill="none">
          <Rect
            width="80"
            height="80"
            rx="22"
            fill={theme.isDark ? '#431407' : '#FFEDD5'}
          />
          <Circle cx="40" cy="44" r="16" fill="#F59E0B" opacity={0.85} />
          <Path d="M16 54C26 48 54 48 64 54" stroke="#B87314" strokeWidth={3} strokeLinecap="round" />
          <Path
            d="M24 62C32 58 48 58 56 62"
            stroke="#B87314"
            strokeWidth={2.5}
            strokeLinecap="round"
            opacity={0.6}
          />
        </Svg>
      </TouchableOpacity>

      {/* Between Study Meditation */}
      <TouchableOpacity
        activeOpacity={0.92}
        onPress={() => navigateTo('meditation-study')}
        style={[
          styles.card,
          {
            backgroundColor: theme.violetBg,
            borderColor: theme.violetBorder,
            flexDirection: 'row',
            alignItems: 'flex-start',
            gap: 12,
          },
        ]}
      >
        <View style={{ flex: 1, gap: 8 }}>
          <View
            style={[
              styles.pillBadge,
              {
                backgroundColor: theme.isDark ? '#2E1065' : '#EDE9FE',
                alignSelf: 'flex-start',
              },
            ]}
          >
            <Text style={{ fontSize: 11, fontWeight: '700', color: theme.violetText }}>
              Cool Lavender • 5 Sessions
            </Text>
          </View>
          <Text style={{ fontSize: 19, fontWeight: '800', color: theme.textPrimary }}>
            Between Study Meditation
          </Text>
          <Text style={{ fontSize: 13, color: theme.textSecondary, lineHeight: 19 }}>
            Release mental fatigue and return to your studies with a calm mind.
          </Text>
          <View
            style={[
              styles.smallSolidBtn,
              { backgroundColor: '#7C3AED', alignSelf: 'flex-start', marginTop: 4 },
            ]}
          >
            <Text style={styles.smallSolidBtnText}>Study Reset Sessions</Text>
            <Icon name="chevronRight" size={14} color="#FFFFFF" />
          </View>
        </View>
        <Svg width={64} height={64} viewBox="0 0 80 80" fill="none">
          <Rect
            width="80"
            height="80"
            rx="22"
            fill={theme.isDark ? '#2E1065' : '#EDE9FE'}
          />
          <Circle cx="40" cy="40" r="20" stroke="#7C3AED" strokeWidth={2.5} opacity={0.35} />
          <Circle cx="40" cy="40" r="12" fill="#7C3AED" opacity={0.75} />
          <Circle cx="40" cy="40" r="5" fill="#FFFFFF" />
        </Svg>
      </TouchableOpacity>
    </View>
  );

  const renderMeditationList = (category: MeditationCategory) => {
    const isMorning = category === 'morning';
    const sessions = MEDITATION_DATA[category];
    const btnBg = isMorning ? '#B87314' : '#7C3AED';

    return (
      <View style={styles.screenStack}>
        <View
          style={[
            styles.card,
            {
              backgroundColor: isMorning ? theme.orangeBg : theme.violetBg,
              borderColor: isMorning ? theme.orangeBorder : theme.violetBorder,
            },
          ]}
        >
          <Text
            style={{
              fontSize: 11,
              fontWeight: '800',
              textTransform: 'uppercase',
              color: isMorning ? theme.orangeText : theme.violetText,
            }}
          >
            {isMorning ? 'Morning Meditation' : 'Between Study Meditation'}
          </Text>
          <Text
            style={{
              fontSize: 13,
              color: isMorning ? theme.orangeText : theme.violetText,
              marginTop: 4,
            }}
          >
            {isMorning
              ? 'Visual-guided mindfulness sessions to begin your morning with calm clarity.'
              : 'Self-contained breathing and relaxation breaks to reset your focus.'}
          </Text>
        </View>

        {sessions.map((s) => (
          <View
            key={s.id}
            style={[
              styles.card,
              {
                backgroundColor: theme.bgSurface,
                borderColor: theme.border,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
              },
            ]}
          >
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                <View style={[styles.tagChip, { backgroundColor: theme.bgSubtle }]}>
                  <Text
                    style={{
                      fontSize: 10,
                      fontWeight: '700',
                      color: theme.textSecondary,
                      textTransform: 'uppercase',
                    }}
                  >
                    {s.focus}
                  </Text>
                </View>
                <Text style={{ fontSize: 11, fontWeight: '600', color: theme.textMuted }}>
                  {s.durationMin} min
                </Text>
              </View>
              <Text style={{ fontSize: 15, fontWeight: '800', color: theme.textPrimary }}>
                {s.title}
              </Text>
              <Text
                style={{ fontSize: 12, color: theme.textMuted, marginTop: 3, lineHeight: 17 }}
              >
                {s.description}
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => startMeditation(category, s)}
              style={[styles.smallSolidBtn, { backgroundColor: btnBg }]}
            >
              <Icon name="play" size={12} color="#FFFFFF" />
              <Text style={styles.smallSolidBtnText}>Begin</Text>
            </TouchableOpacity>
          </View>
        ))}
      </View>
    );
  };

  /* --------------------------------------------------------------------------
     SCREEN 5: EYE CARE CENTRE
     -------------------------------------------------------------------------- */
  const renderEyeCareScreen = () => (
    <View style={styles.screenStack}>
      {/* Intro & Summary */}
      <View
        style={[
          styles.card,
          {
            backgroundColor: theme.bgSurface,
            borderColor: theme.border,
            borderLeftWidth: 4,
            borderLeftColor: theme.cyanAccent,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          },
        ]}
      >
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 15, fontWeight: '800', color: theme.textPrimary }}>
            Visual Comfort & Rest
          </Text>
          <Text style={{ fontSize: 12, color: theme.textMuted, marginTop: 2 }}>
            Simple visual breaks to keep your eyes comfortable while studying.
          </Text>
        </View>
        <View
          style={{
            backgroundColor: theme.cyanBg,
            paddingHorizontal: 14,
            paddingVertical: 8,
            borderRadius: 12,
            alignItems: 'center',
          }}
        >
          <Text style={{ fontSize: 16, fontWeight: '800', color: theme.cyanText }}>
            {state.eyecare.completedToday.length}
          </Text>
          <Text style={{ fontSize: 10, fontWeight: '700', color: theme.cyanText }}>
            Today
          </Text>
        </View>
      </View>

      {/* 20-20-20 Guide */}
      <View
        style={[
          styles.card,
          { backgroundColor: theme.cyanBg, borderColor: theme.cyanBorder, gap: 14 },
        ]}
      >
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <View
              style={[
                styles.pillBadge,
                {
                  backgroundColor: theme.isDark ? '#164E63' : '#CFFAFE',
                  alignSelf: 'flex-start',
                },
              ]}
            >
              <Text style={{ fontSize: 11, fontWeight: '700', color: theme.cyanText }}>
                20-20-20 Guide
              </Text>
            </View>
            <Text
              style={{
                fontSize: 17,
                fontWeight: '800',
                color: theme.textPrimary,
                marginTop: 6,
              }}
            >
              Give Your Eyes a 20-Second Break
            </Text>
            <Text
              style={{
                fontSize: 12,
                color: theme.textSecondary,
                marginTop: 4,
                lineHeight: 18,
              }}
            >
              After every 20 minutes of screen use, look at something approximately 20 feet
              away for 20 seconds.
            </Text>
          </View>
          <EyeVisualSVG type="20-20-20" isDark={theme.isDark} />
        </View>

        <View style={{ flexDirection: 'row', gap: 8 }}>
          {[
            { top: '20 min', bot: 'Screen study' },
            { top: '20 ft', bot: 'Look afar' },
            { top: '20 sec', bot: 'Relax gaze' },
          ].map((step) => (
            <View
              key={step.top}
              style={{
                flex: 1,
                backgroundColor: theme.bgSurface,
                borderColor: theme.border,
                borderWidth: 1,
                borderRadius: 12,
                padding: 10,
                alignItems: 'center',
              }}
            >
              <Text style={{ fontSize: 14, fontWeight: '800', color: theme.cyanText }}>
                {step.top}
              </Text>
              <Text style={{ fontSize: 10, color: theme.textMuted, marginTop: 2 }}>
                {step.bot}
              </Text>
            </View>
          ))}
        </View>

        <TouchableOpacity
          onPress={startEye202020}
          style={[
            styles.primaryBtn,
            { backgroundColor: '#0E7490', flexDirection: 'row', gap: 8 },
          ]}
        >
          <Icon name="play" size={14} color="#FFFFFF" />
          <Text style={styles.primaryBtnText}>Start 20-Second Visual Guide</Text>
        </TouchableOpacity>
      </View>

      {/* Guided Eye Relaxation */}
      <Text style={[styles.sectionLabel, { color: theme.textMuted }]}>
        GUIDED EYE RELAXATION
      </Text>
      {EYECARE_ACTIVITIES.map((act) => (
        <View
          key={act.id}
          style={[
            styles.card,
            {
              backgroundColor: theme.bgSurface,
              borderColor: theme.border,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
            },
          ]}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
            <EyeVisualSVG type={act.visualType} isDark={theme.isDark} />
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <Text style={{ fontSize: 14, fontWeight: '800', color: theme.textPrimary }}>
                  {act.title}
                </Text>
                <View style={[styles.tagChip, { backgroundColor: theme.bgSubtle }]}>
                  <Text style={{ fontSize: 10, fontWeight: '700', color: theme.textMuted }}>
                    {act.durationLabel}
                  </Text>
                </View>
              </View>
              <Text
                style={{ fontSize: 12, color: theme.textMuted, marginTop: 2 }}
                numberOfLines={2}
              >
                {act.description}
              </Text>
            </View>
          </View>
          <TouchableOpacity
            onPress={() => startEyeSession(act)}
            style={[
              styles.smallOutlineBtn,
              { backgroundColor: theme.cyanBg, borderColor: theme.cyanBorder },
            ]}
          >
            <Text style={{ fontSize: 12, fontWeight: '700', color: theme.cyanText }}>
              Start
            </Text>
          </TouchableOpacity>
        </View>
      ))}

      {/* Eye Comfort Tips */}
      <Text style={[styles.sectionLabel, { color: theme.textMuted }]}>
        EYE COMFORT TIPS
      </Text>
      <View style={[styles.gridContainer, isTablet && styles.gridTwoCol]}>
        {EYECARE_TIPS.map((tip) => (
          <View
            key={tip.title}
            style={[
              styles.card,
              isTablet && styles.gridHalfCard,
              { backgroundColor: theme.bgSurface, borderColor: theme.border },
            ]}
          >
            <Text style={{ fontSize: 13, fontWeight: '800', color: theme.textPrimary }}>
              {tip.title}
            </Text>
            <Text
              style={{ fontSize: 12, color: theme.textMuted, marginTop: 4, lineHeight: 17 }}
            >
              {tip.text}
            </Text>
          </View>
        ))}
      </View>

      {/* Reminder Settings */}
      <View
        style={[
          styles.card,
          { backgroundColor: theme.bgSurface, borderColor: theme.border, gap: 12 },
        ]}
      >
        <View style={styles.sectionHeaderRow}>
          <View>
            <Text style={{ fontSize: 14, fontWeight: '800', color: theme.textPrimary }}>
              Eye Break Reminders
            </Text>
            <Text style={{ fontSize: 11, color: theme.textMuted }}>
              Prototype preference settings
            </Text>
          </View>
          <ToggleSwitch
            value={state.eyecare.remindersEnabled}
            activeColor="#0E7490"
            isDark={theme.isDark}
            onToggle={() => {
              const nextVal = !state.eyecare.remindersEnabled;
              updateState((prev) => ({
                ...prev,
                eyecare: { ...prev.eyecare, remindersEnabled: nextVal },
              }));
              showToast(
                nextVal
                  ? 'Eye care reminder preference enabled'
                  : 'Eye care reminders turned off',
                'info'
              );
            }}
          />
        </View>

        <View style={{ borderTopWidth: 1, borderTopColor: theme.border, paddingTop: 10, gap: 10 }}>
          <Text style={{ fontSize: 11, fontWeight: '700', color: theme.textMuted }}>
            Reminder Interval
          </Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {[20, 30, 45, 60].map((m) => {
              const active = state.eyecare.intervalMins === m;
              return (
                <TouchableOpacity
                  key={m}
                  onPress={() => {
                    updateState((prev) => ({
                      ...prev,
                      eyecare: { ...prev.eyecare, intervalMins: m },
                    }));
                    showToast(`Interval set to ${m} mins`, 'success');
                  }}
                  style={[
                    styles.choiceBtn,
                    {
                      backgroundColor: active ? '#0E7490' : theme.bgSubtle,
                      borderColor: active ? '#0E7490' : theme.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '700',
                      color: active ? '#FFFFFF' : theme.textPrimary,
                    }}
                  >
                    {m}m
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 11, fontWeight: '700', color: theme.textMuted, marginBottom: 4 }}>
                Start Hour (HH:MM)
              </Text>
              <TextInput
                value={state.eyecare.startHour}
                onChangeText={(v) =>
                  updateState((prev) => ({
                    ...prev,
                    eyecare: { ...prev.eyecare, startHour: v },
                  }))
                }
                style={[
                  styles.input,
                  {
                    backgroundColor: theme.bgSubtle,
                    borderColor: theme.border,
                    color: theme.textPrimary,
                  },
                ]}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 11, fontWeight: '700', color: theme.textMuted, marginBottom: 4 }}>
                End Hour (HH:MM)
              </Text>
              <TextInput
                value={state.eyecare.endHour}
                onChangeText={(v) =>
                  updateState((prev) => ({
                    ...prev,
                    eyecare: { ...prev.eyecare, endHour: v },
                  }))
                }
                style={[
                  styles.input,
                  {
                    backgroundColor: theme.bgSubtle,
                    borderColor: theme.border,
                    color: theme.textPrimary,
                  },
                ]}
              />
            </View>
          </View>
        </View>
      </View>
    </View>
  );

  /* --------------------------------------------------------------------------
     SCREEN 6: SLEEP WELLNESS
     -------------------------------------------------------------------------- */
  const renderSleepScreen = () => {
    const logs = [...state.sleep.logs].sort((a, b) => b.date.localeCompare(a.date));
    const lastNight = logs[0] || null;
    const targetMins = state.sleep.targetMinutes;
    const recent7 = logs.slice(0, 7);
    const avgMins =
      recent7.length > 0
        ? Math.round(recent7.reduce((s, l) => s + l.durationMins, 0) / recent7.length)
        : 0;

    let variationMins = 0;
    let mostConsistentDay = '--';
    if (recent7.length > 1) {
      const durations = recent7.map((l) => l.durationMins);
      variationMins = Math.max(...durations) - Math.min(...durations);
      let closest = recent7[0];
      let minDiff = Math.abs(recent7[0].durationMins - avgMins);
      recent7.forEach((l) => {
        const diff = Math.abs(l.durationMins - avgMins);
        if (diff < minDiff) {
          minDiff = diff;
          closest = l;
        }
      });
      mostConsistentDay = formatDayLabel(closest.date);
    } else if (recent7.length === 1) {
      mostConsistentDay = formatDayLabel(recent7[0].date);
    }

    const consistencyLabel =
      recent7.length < 2
        ? 'Log more days'
        : variationMins <= 45
        ? 'High Consistency'
        : variationMins <= 90
        ? 'Moderate'
        : 'Variable';
    const meetsTarget = avgMins >= targetMins - 15;
    const chartData = [...recent7].reverse();
    const maxChartMins = Math.max(600, targetMins + 60, ...chartData.map((d) => d.durationMins));
    const targetLineY = 110 - (targetMins / maxChartMins) * 95;
    const hasSample = logs.some((l) => l.isSample);

    const getQualityStyle = (q: SleepQuality) => {
      switch (q) {
        case 'Excellent':
          return { bg: theme.emeraldBg, text: theme.emeraldText };
        case 'Good':
          return { bg: theme.indigoBg, text: theme.indigoText };
        case 'Average':
          return { bg: theme.amberBg, text: theme.amberText };
        case 'Poor':
          return { bg: theme.isDark ? '#450A0A' : '#FEE2E2', text: theme.danger };
      }
    };

    return (
      <View style={styles.screenStack}>
        {hasSample && (
          <View
            style={[
              styles.safetyBanner,
              { backgroundColor: theme.indigoBg, borderColor: theme.indigoBorder },
            ]}
          >
            <Text style={{ fontSize: 11, color: theme.indigoText }}>
              Showing sample prototype sleep data. Edit or log your own sleep anytime.
            </Text>
          </View>
        )}

        {/* Top Sleep Summary */}
        <View
          style={[
            styles.card,
            { backgroundColor: theme.indigoBg, borderColor: theme.indigoBorder },
          ]}
        >
          <View style={styles.cardTopRow}>
            <View>
              <Text
                style={{
                  fontSize: 11,
                  fontWeight: '800',
                  textTransform: 'uppercase',
                  color: theme.indigoText,
                }}
              >
                Last Logged Night
              </Text>
              <Text
                style={{
                  fontSize: 28,
                  fontWeight: '800',
                  color: theme.textPrimary,
                  marginTop: 2,
                }}
              >
                {lastNight ? formatDurationMins(lastNight.durationMins) : 'No Record'}
              </Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 }}>
                {lastNight && (
                  <View
                    style={[
                      styles.pillBadge,
                      { backgroundColor: getQualityStyle(lastNight.quality).bg },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 11,
                        fontWeight: '700',
                        color: getQualityStyle(lastNight.quality).text,
                      }}
                    >
                      {lastNight.quality}
                    </Text>
                  </View>
                )}
                <Text style={{ fontSize: 12, color: theme.textMuted }}>
                  Target: {formatDurationMins(targetMins)}
                </Text>
              </View>
            </View>
            <TouchableOpacity
              onPress={() => openSleepModal(null)}
              style={[styles.smallSolidBtn, { backgroundColor: '#4F46E5' }]}
            >
              <Icon name="plus" size={14} color="#FFFFFF" />
              <Text style={styles.smallSolidBtnText}>Log Sleep</Text>
            </TouchableOpacity>
          </View>

          <View
            style={[
              styles.twoBtnRow,
              { borderTopColor: theme.indigoBorder, marginTop: 14, paddingTop: 12 },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 11, color: theme.textMuted }}>Weekly Average</Text>
              <Text style={{ fontSize: 16, fontWeight: '800', color: theme.textPrimary }}>
                {recent7.length ? formatDurationMins(avgMins) : '--'}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 11, color: theme.textMuted }}>Schedule Consistency</Text>
              <Text style={{ fontSize: 16, fontWeight: '800', color: theme.indigoText }}>
                {consistencyLabel}
              </Text>
            </View>
          </View>
        </View>

        {/* Weekly Sleep Chart */}
        <View
          style={[
            styles.card,
            { backgroundColor: theme.bgSurface, borderColor: theme.border, gap: 10 },
          ]}
        >
          <View style={styles.sectionHeaderRow}>
            <Text style={{ fontSize: 14, fontWeight: '800', color: theme.textPrimary }}>
              Weekly Sleep Duration
            </Text>
            <TouchableOpacity
              onPress={() => {
                setTempSleepTarget(state.sleep.targetMinutes);
                setSleepGoalModalVisible(true);
              }}
            >
              <Text style={{ fontSize: 12, fontWeight: '700', color: theme.indigoAccent }}>
                Edit Target ({formatDurationMins(targetMins)})
              </Text>
            </TouchableOpacity>
          </View>

          {chartData.length === 0 ? (
            <View style={[styles.emptyBox, { backgroundColor: theme.bgSubtle }]}>
              <Text style={{ fontSize: 12, color: theme.textMuted }}>
                Log your sleep to see your weekly chart.
              </Text>
            </View>
          ) : (
            <Svg width="100%" height={145} viewBox="0 0 320 140">
              <Line
                x1="0"
                y1={targetLineY}
                x2="320"
                y2={targetLineY}
                stroke="#4338CA"
                strokeWidth={1.2}
                strokeDasharray="4 4"
                opacity={0.55}
              />
              {chartData.map((d, idx) => {
                const barH = Math.max(6, (d.durationMins / maxChartMins) * 95);
                const stepW = 320 / Math.max(chartData.length, 7);
                const x = idx * stepW + (stepW - 24) / 2;
                const y = 110 - barH;
                return (
                  <G key={d.id}>
                    <SvgText
                      x={x + 12}
                      y={y - 4}
                      textAnchor="middle"
                      fontSize={9}
                      fill={theme.textMuted}
                    >
                      {(d.durationMins / 60).toFixed(1)}h
                    </SvgText>
                    <Rect
                      x={x}
                      y={y}
                      width={24}
                      height={barH}
                      rx={6}
                      fill="#4F46E5"
                      opacity={idx === chartData.length - 1 ? 1 : 0.65}
                    />
                    <SvgText
                      x={x + 12}
                      y={128}
                      textAnchor="middle"
                      fontSize={10}
                      fill={theme.textMuted}
                    >
                      {formatDayLabel(d.date)}
                    </SvgText>
                  </G>
                );
              })}
            </Svg>
          )}
        </View>

        {/* Sleep Wellness Insights */}
        <View
          style={[
            styles.card,
            { backgroundColor: theme.bgSurface, borderColor: theme.border, gap: 10 },
          ]}
        >
          <Text style={{ fontSize: 14, fontWeight: '800', color: theme.textPrimary }}>
            Sleep Wellness Insights
          </Text>
          <View style={[styles.insightBox, { backgroundColor: theme.bgSubtle }]}>
            <Text style={{ fontSize: 11, color: theme.textMuted }}>Target Progress</Text>
            <Text style={{ fontSize: 13, fontWeight: '700', color: theme.textPrimary, marginTop: 2 }}>
              {recent7.length === 0
                ? 'No logs yet'
                : meetsTarget
                ? 'On track with your personal target'
                : `${formatDurationMins(Math.max(0, targetMins - avgMins))} below your target average`}
            </Text>
          </View>
          <View style={[styles.insightBox, { backgroundColor: theme.bgSubtle }]}>
            <Text style={{ fontSize: 11, color: theme.textMuted }}>Most Consistent Day</Text>
            <Text style={{ fontSize: 13, fontWeight: '700', color: theme.textPrimary, marginTop: 2 }}>
              {mostConsistentDay} (closest to weekly average)
            </Text>
          </View>
          <View style={[styles.insightBox, { backgroundColor: theme.bgSubtle }]}>
            <Text style={{ fontSize: 11, color: theme.textMuted }}>Duration Variation</Text>
            <Text style={{ fontSize: 13, fontWeight: '700', color: theme.textPrimary, marginTop: 2 }}>
              {recent7.length < 2
                ? 'Add at least 2 nights to view schedule variation.'
                : `Your logged sleep varied by about ${formatDurationMins(variationMins)} across the week.`}
            </Text>
          </View>
        </View>

        {/* Sleep History */}
        <View
          style={[
            styles.card,
            { backgroundColor: theme.bgSurface, borderColor: theme.border, gap: 10 },
          ]}
        >
          <View style={styles.sectionHeaderRow}>
            <Text style={{ fontSize: 14, fontWeight: '800', color: theme.textPrimary }}>
              Sleep History
            </Text>
            <Text style={{ fontSize: 12, color: theme.textMuted }}>{logs.length} records</Text>
          </View>
          {logs.length === 0 ? (
            <View style={[styles.emptyBox, { backgroundColor: theme.bgSubtle }]}>
              <Text style={{ fontSize: 12, color: theme.textMuted }}>
                No sleep records yet. Tap “Log Sleep” to add your first entry.
              </Text>
            </View>
          ) : (
            logs.map((l) => {
              const qStyle = getQualityStyle(l.quality);
              return (
                <View
                  key={l.id}
                  style={[styles.historyRow, { backgroundColor: theme.bgSubtle }]}
                >
                  <View style={{ flex: 1 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <Text style={{ fontSize: 14, fontWeight: '800', color: theme.textPrimary }}>
                        {formatDurationMins(l.durationMins)}
                      </Text>
                      <View style={[styles.pillBadge, { backgroundColor: qStyle.bg }]}>
                        <Text style={{ fontSize: 10, fontWeight: '700', color: qStyle.text }}>
                          {l.quality}
                        </Text>
                      </View>
                      <Text style={{ fontSize: 11, color: theme.textMuted }}>
                        {formatShortDate(l.date)}
                      </Text>
                    </View>
                    <Text style={{ fontSize: 11, color: theme.textSecondary, marginTop: 3 }}>
                      {l.startTime} → {l.wakeTime}
                    </Text>
                    {!!l.notes && (
                      <Text
                        style={{
                          fontSize: 11,
                          color: theme.textMuted,
                          fontStyle: 'italic',
                          marginTop: 2,
                        }}
                      >
                        “{l.notes}”
                      </Text>
                    )}
                  </View>
                  <View style={{ flexDirection: 'row', gap: 4 }}>
                    <TouchableOpacity
                      onPress={() => openSleepModal(l.id)}
                      style={{ padding: 6 }}
                      accessibilityLabel="Edit sleep record"
                    >
                      <Icon name="edit" size={16} color={theme.textMuted} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() =>
                        setConfirmDialog({
                          title: 'Delete Sleep Record?',
                          message: 'This will permanently remove this sleep log from your history.',
                          confirmLabel: 'Delete',
                          onConfirm: () => {
                            updateState((prev) => ({
                              ...prev,
                              sleep: {
                                ...prev.sleep,
                                logs: prev.sleep.logs.filter((item) => item.id !== l.id),
                              },
                            }));
                            showToast('Sleep record deleted', 'info');
                          },
                        })
                      }
                      style={{ padding: 6 }}
                      accessibilityLabel="Delete sleep record"
                    >
                      <Icon name="trash" size={16} color={theme.textMuted} />
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })
          )}
        </View>

        {/* Sleep Hygiene Guide */}
        <Text style={[styles.sectionLabel, { color: theme.textMuted }]}>
          SLEEP HYGIENE GUIDE
        </Text>
        <View style={[styles.gridContainer, isTablet && styles.gridTwoCol]}>
          {SLEEP_HYGIENE_TIPS.map((t) => (
            <View
              key={t.title}
              style={[
                styles.card,
                isTablet && styles.gridHalfCard,
                { backgroundColor: theme.bgSurface, borderColor: theme.border },
              ]}
            >
              <Text style={{ fontSize: 13, fontWeight: '800', color: theme.textPrimary }}>
                {t.title}
              </Text>
              <Text
                style={{ fontSize: 12, color: theme.textMuted, marginTop: 4, lineHeight: 17 }}
              >
                {t.text}
              </Text>
            </View>
          ))}
        </View>
      </View>
    );
  };

  /* --------------------------------------------------------------------------
     FULL-SCREEN GUIDED SESSION PLAYER MODAL (MOVEMENT / MEDITATION / EYECARE)
     -------------------------------------------------------------------------- */
  const renderGuidedPlayerModal = () => {
    if (!player) return null;

    const requestExit = () => {
      setPlayer((p) => (p ? { ...p, paused: true } : null));
      setConfirmDialog({
        title: 'Exit Guided Session?',
        message: 'Your current session progress will not be saved.',
        confirmLabel: 'Exit Session',
        onConfirm: () => setPlayer(null),
      });
    };

    // Completion Screen
    if (player.completed) {
      const title =
        player.type === 'meditation' ? player.session.title : player.activity.title;
      const badgeText =
        player.type === 'movement'
          ? 'SESSION COMPLETE'
          : player.type === 'meditation'
          ? 'MIND REFRESHED'
          : 'VISUAL BREAK COMPLETE';
      const accent =
        player.type === 'movement'
          ? theme.emeraldAccent
          : player.type === 'meditation'
          ? theme.violetAccent
          : theme.cyanAccent;

      return (
        <Modal visible animationType="slide" statusBarTranslucent onRequestClose={() => setPlayer(null)}>
          <SafeAreaView style={[styles.playerRoot, { backgroundColor: theme.bgApp }]}>
            <View style={styles.playerCompletionWrap}>
              <View
                style={[
                  styles.completionCircle,
                  { backgroundColor: theme.bgSubtle },
                ]}
              >
                <Icon name="check" size={38} color={accent} />
              </View>
              <Text style={{ fontSize: 12, fontWeight: '800', color: accent, letterSpacing: 1 }}>
                {badgeText}
              </Text>
              <Text
                style={{
                  fontSize: 22,
                  fontWeight: '800',
                  color: theme.textPrimary,
                  textAlign: 'center',
                  marginTop: 6,
                }}
              >
                {title}
              </Text>
              <Text
                style={{
                  fontSize: 14,
                  color: theme.textSecondary,
                  textAlign: 'center',
                  marginTop: 8,
                  lineHeight: 20,
                }}
              >
                Your Boost Centre summary has been updated.
              </Text>
              <TouchableOpacity
                onPress={() => setPlayer(null)}
                style={[
                  styles.primaryBtn,
                  { backgroundColor: '#2B4C7E', width: '100%', marginTop: 28 },
                ]}
              >
                <Text style={styles.primaryBtnText}>Return to Boost Centre</Text>
              </TouchableOpacity>
            </View>
          </SafeAreaView>
        </Modal>
      );
    }

    // Active Movement Player
    if (player.type === 'movement') {
      const isMorning = player.category === 'morning';
      const accent = isMorning ? '#B87314' : '#1E7E4E';
      const step = player.activity.steps[player.stepIndex];
      const totalSteps = player.activity.steps.length;
      const progressPct = Math.round(
        ((player.stepIndex + (1 - player.stepRemainingSec / step.durationSec)) /
          totalSteps) *
          100
      );

      const changeStep = (delta: number) => {
        const nextIdx = player.stepIndex + delta;
        if (nextIdx < 0) return;
        if (nextIdx >= totalSteps) {
          completeActivePlayer(player);
          return;
        }
        setPlayer({
          ...player,
          stepIndex: nextIdx,
          stepRemainingSec: player.activity.steps[nextIdx].durationSec,
        });
      };

      return (
        <Modal visible animationType="slide" statusBarTranslucent onRequestClose={requestExit}>
          <SafeAreaView style={[styles.playerRoot, { backgroundColor: theme.bgApp }]}>
            <View style={styles.playerInner}>
              <View style={styles.sectionHeaderRow}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 11, fontWeight: '800', color: accent, textTransform: 'uppercase' }}>
                    {isMorning ? 'Morning Movement' : 'Between Study'}
                  </Text>
                  <Text style={{ fontSize: 16, fontWeight: '800', color: theme.textPrimary }}>
                    {player.activity.title}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={requestExit}
                  style={[styles.smallOutlineBtn, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}
                >
                  <Text style={{ fontSize: 12, fontWeight: '700', color: theme.textSecondary }}>
                    Exit
                  </Text>
                </TouchableOpacity>
              </View>

              <View style={{ marginTop: 12 }}>
                <View style={styles.sectionHeaderRow}>
                  <Text style={{ fontSize: 12, color: theme.textMuted }}>
                    Step {player.stepIndex + 1} of {totalSteps}
                  </Text>
                  <Text style={{ fontSize: 12, color: theme.textMuted }}>{progressPct}%</Text>
                </View>
                <View style={[styles.progressTrack, { backgroundColor: theme.bgSubtle }]}>
                  <View
                    style={[
                      styles.progressFill,
                      { width: `${progressPct}%`, backgroundColor: accent },
                    ]}
                  />
                </View>
              </View>

              <View style={styles.playerCenter}>
                <PoseIllustrationSVG
                  poseType={step.pose}
                  accentColor={accent}
                  isDark={theme.isDark}
                  large
                  reduceMotion={reduceMotion}
                />
                <Text
                  style={{
                    fontSize: 34,
                    fontWeight: '800',
                    color: theme.textPrimary,
                    marginTop: 18,
                    fontVariant: ['tabular-nums'],
                  }}
                >
                  {formatTimer(player.stepRemainingSec)}
                </Text>
                <Text style={{ fontSize: 18, fontWeight: '800', color: theme.textPrimary, marginTop: 6 }}>
                  {step.name}
                </Text>
                <Text
                  style={{
                    fontSize: 14,
                    color: theme.textSecondary,
                    textAlign: 'center',
                    marginTop: 8,
                    lineHeight: 21,
                  }}
                >
                  {step.instruction}
                </Text>
              </View>

              <View style={{ gap: 12 }}>
                <View
                  style={[
                    styles.safetyBanner,
                    { backgroundColor: theme.bgSubtle, borderColor: theme.border },
                  ]}
                >
                  <Icon name="shield" size={14} color={theme.textMuted} />
                  <Text style={{ fontSize: 11, color: theme.textMuted, flex: 1 }}>
                    Move gently, avoid pain, and stop if you feel discomfort.
                  </Text>
                </View>

                <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                  <TouchableOpacity
                    disabled={player.stepIndex === 0}
                    onPress={() => changeStep(-1)}
                    style={[
                      styles.playerSideBtn,
                      {
                        backgroundColor: theme.bgSurface,
                        borderColor: theme.border,
                        opacity: player.stepIndex === 0 ? 0.4 : 1,
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 13, fontWeight: '700', color: theme.textPrimary }}>
                      Previous
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => setPlayer({ ...player, paused: !player.paused })}
                    accessibilityRole="button"
                    accessibilityLabel={player.paused ? 'Resume session' : 'Pause session'}
                    style={[styles.playerPlayBtn, { backgroundColor: accent }]}
                  >
                    <Icon name={player.paused ? 'play' : 'pause'} size={22} color="#FFFFFF" />
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => changeStep(1)}
                    style={[
                      styles.playerSideBtn,
                      { backgroundColor: theme.bgSurface, borderColor: theme.border },
                    ]}
                  >
                    <Text style={{ fontSize: 13, fontWeight: '700', color: theme.textPrimary }}>
                      {player.stepIndex === totalSteps - 1 ? 'Finish' : 'Next'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </SafeAreaView>
        </Modal>
      );
    }

    // Active Meditation Player
    if (player.type === 'meditation') {
      const isMorning = player.category === 'morning';
      const orbCore = isMorning ? '#D97706' : '#7C3AED';
      const orbHalo = isMorning ? 'rgba(217,119,6,0.22)' : 'rgba(124,58,237,0.22)';
      const bgTint = isMorning ? theme.orangeBg : theme.violetBg;
      const phase = getBreathingPhase(player.elapsedSec, player.session.breathPattern);
      const promptIdx = Math.floor(player.elapsedSec / 25) % player.session.prompts.length;
      const progressPct = Math.round((player.elapsedSec / player.totalSec) * 100);

      return (
        <Modal visible animationType="slide" statusBarTranslucent onRequestClose={requestExit}>
          <SafeAreaView style={[styles.playerRoot, { backgroundColor: bgTint }]}>
            <View style={styles.playerInner}>
              <View style={styles.sectionHeaderRow}>
                <View style={{ flex: 1 }}>
                  <View
                    style={[
                      styles.pillBadge,
                      { backgroundColor: theme.bgSurface, alignSelf: 'flex-start' },
                    ]}
                  >
                    <Text style={{ fontSize: 10, fontWeight: '800', color: theme.textSecondary }}>
                      VISUAL GUIDANCE MODE
                    </Text>
                  </View>
                  <Text
                    style={{
                      fontSize: 16,
                      fontWeight: '800',
                      color: theme.textPrimary,
                      marginTop: 4,
                    }}
                  >
                    {player.session.title}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={requestExit}
                  style={[styles.smallOutlineBtn, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}
                >
                  <Text style={{ fontSize: 12, fontWeight: '700', color: theme.textSecondary }}>
                    Exit
                  </Text>
                </TouchableOpacity>
              </View>

              <View style={styles.playerCenter}>
                <View style={{ width: 220, height: 220, alignItems: 'center', justifyContent: 'center' }}>
                  <Animated.View
                    style={{
                      position: 'absolute',
                      width: 190,
                      height: 190,
                      borderRadius: 95,
                      backgroundColor: orbHalo,
                      transform: [{ scale: breathScale }],
                    }}
                  />
                  <Animated.View
                    style={{
                      width: 136,
                      height: 136,
                      borderRadius: 68,
                      backgroundColor: orbCore,
                      alignItems: 'center',
                      justifyContent: 'center',
                      transform: [{ scale: breathScale }],
                    }}
                  >
                    <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '800' }}>
                      {player.paused ? 'Paused' : phase.label}
                    </Text>
                    <Text style={{ color: '#FFFFFF', fontSize: 11, opacity: 0.85, marginTop: 2 }}>
                      {player.paused ? 'Tap play to resume' : phase.sub}
                    </Text>
                  </Animated.View>
                </View>

                <Text
                  style={{
                    fontSize: 15,
                    fontWeight: '600',
                    color: theme.textPrimary,
                    textAlign: 'center',
                    marginTop: 20,
                    lineHeight: 22,
                    paddingHorizontal: 10,
                  }}
                >
                  “{player.session.prompts[promptIdx]}”
                </Text>
                <Text
                  style={{
                    fontSize: 22,
                    fontWeight: '800',
                    color: theme.textSecondary,
                    marginTop: 12,
                    fontVariant: ['tabular-nums'],
                  }}
                >
                  {formatTimer(player.remainingSec)}
                </Text>
              </View>

              <View style={{ gap: 14 }}>
                <View style={[styles.progressTrack, { backgroundColor: theme.bgSurface }]}>
                  <View
                    style={[
                      styles.progressFill,
                      { width: `${progressPct}%`, backgroundColor: orbCore },
                    ]}
                  />
                </View>
                <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 14, alignItems: 'center' }}>
                  <TouchableOpacity
                    onPress={() => setPlayer({ ...player, paused: !player.paused })}
                    accessibilityRole="button"
                    accessibilityLabel={player.paused ? 'Resume session' : 'Pause session'}
                    style={[styles.playerPlayBtn, { backgroundColor: orbCore }]}
                  >
                    <Icon name={player.paused ? 'play' : 'pause'} size={22} color="#FFFFFF" />
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => completeActivePlayer(player)}
                    style={[
                      styles.smallOutlineBtn,
                      {
                        backgroundColor: theme.bgSurface,
                        borderColor: theme.border,
                        paddingHorizontal: 18,
                        paddingVertical: 14,
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 12, fontWeight: '800', color: theme.textPrimary }}>
                      Complete Early
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </SafeAreaView>
        </Modal>
      );
    }

    // Active Eye Care Player
    const pct = Math.round(((player.totalSec - player.remainingSec) / player.totalSec) * 100);
    return (
      <Modal visible animationType="slide" statusBarTranslucent onRequestClose={requestExit}>
        <SafeAreaView style={[styles.playerRoot, { backgroundColor: theme.bgApp }]}>
          <View style={styles.playerInner}>
            <View style={styles.sectionHeaderRow}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 11, fontWeight: '800', color: theme.cyanAccent, textTransform: 'uppercase' }}>
                  Eye Care Centre
                </Text>
                <Text style={{ fontSize: 16, fontWeight: '800', color: theme.textPrimary }}>
                  {player.activity.title}
                </Text>
              </View>
              <TouchableOpacity
                onPress={requestExit}
                style={[styles.smallOutlineBtn, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}
              >
                <Text style={{ fontSize: 12, fontWeight: '700', color: theme.textSecondary }}>
                  Exit
                </Text>
              </TouchableOpacity>
            </View>

            <View style={styles.playerCenter}>
              <EyeVisualSVG type={player.activity.visualType} isDark={theme.isDark} large />
              <Text
                style={{
                  fontSize: 38,
                  fontWeight: '800',
                  color: theme.cyanAccent,
                  marginTop: 20,
                  fontVariant: ['tabular-nums'],
                }}
              >
                {formatTimer(player.remainingSec)}
              </Text>
              <Text
                style={{
                  fontSize: 14,
                  color: theme.textSecondary,
                  textAlign: 'center',
                  marginTop: 10,
                  lineHeight: 21,
                }}
              >
                {player.activity.instructions}
              </Text>
            </View>

            <View style={{ gap: 14 }}>
              <View style={[styles.progressTrack, { backgroundColor: theme.bgSubtle }]}>
                <View
                  style={[
                    styles.progressFill,
                    { width: `${pct}%`, backgroundColor: '#0E7490' },
                  ]}
                />
              </View>
              <View style={{ alignItems: 'center' }}>
                <TouchableOpacity
                  onPress={() => setPlayer({ ...player, paused: !player.paused })}
                  accessibilityRole="button"
                  accessibilityLabel={player.paused ? 'Resume eye care session' : 'Pause eye care session'}
                  style={[styles.playerPlayBtn, { backgroundColor: '#0E7490' }]}
                >
                  <Icon name={player.paused ? 'play' : 'pause'} size={22} color="#FFFFFF" />
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </SafeAreaView>
      </Modal>
    );
  };

  /* --------------------------------------------------------------------------
     ROOT LAYOUT RENDER
     -------------------------------------------------------------------------- */
  return (
    <SafeAreaView
      edges={isTablet ? ['top', 'right', 'bottom'] : ['top', 'right', 'bottom', 'left']}
      style={[styles.root, { backgroundColor: theme.bgApp }]}
    >
      <StatusBar
        barStyle={theme.isDark ? 'light-content' : 'dark-content'}
        backgroundColor={theme.bgApp}
      />

      {renderHeader()}

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <ResponsiveContainer variant="standard" maxWidth={isTablet ? 920 : undefined} padded={false}>
        {route === 'home' && renderHomeScreen()}
        {route === 'hydration' && renderHydrationScreen()}
        {route === 'movement-landing' && renderMovementLanding()}
        {route === 'movement-morning' && renderMovementList('morning')}
        {route === 'movement-study' && renderMovementList('study')}
        {route === 'meditation-landing' && renderMeditationLanding()}
        {route === 'meditation-morning' && renderMeditationList('morning')}
        {route === 'meditation-study' && renderMeditationList('study')}
        {route === 'eyecare' && renderEyeCareScreen()}
        {route === 'sleep' && renderSleepScreen()}
        </ResponsiveContainer>
      </ScrollView>

      {/* Guided Player Overlay */}
      {renderGuidedPlayerModal()}

      {/* Profile Modal */}
      <Modal
        visible={profileModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setProfileModalVisible(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setProfileModalVisible(false)}
        >
          <Pressable
            style={[
              styles.modalCard,
              { backgroundColor: theme.bgSurface, borderColor: theme.border },
            ]}
          >
            <View style={styles.sectionHeaderRow}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <OwlLogoSVG size={40} />
                <View>
                  <Text style={{ fontSize: 16, fontWeight: '800', color: theme.textPrimary }}>
                    Study Sakha Student
                  </Text>
                  <Text style={{ fontSize: 12, color: theme.textMuted }}>
                    Boost Centre Wellness Companion
                  </Text>
                </View>
              </View>
              <TouchableOpacity onPress={() => setProfileModalVisible(false)}>
                <Icon name="close" size={20} color={theme.textMuted} />
              </TouchableOpacity>
            </View>
            <View style={[styles.insightBox, { backgroundColor: theme.bgSubtle, gap: 6 }]}>
              <View style={styles.sectionHeaderRow}>
                <Text style={{ fontSize: 12, color: theme.textSecondary }}>Theme Mode</Text>
                <Text style={{ fontSize: 12, fontWeight: '700', color: theme.textPrimary, textTransform: 'capitalize' }}>
                  {state.theme}
                </Text>
              </View>
              <View style={styles.sectionHeaderRow}>
                <Text style={{ fontSize: 12, color: theme.textSecondary }}>Hydration Goal</Text>
                <Text style={{ fontSize: 12, fontWeight: '700', color: theme.textPrimary }}>
                  {formatWater(state.hydration.goalMl, state.hydration.unit)}
                </Text>
              </View>
              <View style={styles.sectionHeaderRow}>
                <Text style={{ fontSize: 12, color: theme.textSecondary }}>Sleep Target</Text>
                <Text style={{ fontSize: 12, fontWeight: '700', color: theme.textPrimary }}>
                  {formatDurationMins(state.sleep.targetMinutes)}
                </Text>
              </View>
            </View>
            <TouchableOpacity
              onPress={() => {
                setProfileModalVisible(false);
                setConfirmDialog({
                  title: 'Reset Prototype Data?',
                  message:
                    'This restores all five modules to their initial sample demonstration values.',
                  confirmLabel: 'Reset Data',
                  onConfirm: () => {
                    const currentTheme = state.theme;
                    const fresh = createInitialState(currentTheme);
                    setState(fresh);
                    persistState(fresh);
                    setRouteHistory([]);
                    setRoute('home');
                    showToast('Prototype data reset to initial sample state', 'info');
                  },
                });
              }}
              style={[
                styles.smallOutlineBtn,
                { borderColor: theme.danger, paddingVertical: 11, alignItems: 'center' },
              ]}
            >
              <Text style={{ fontSize: 12, fontWeight: '800', color: theme.danger }}>
                Reset Sample Prototype Data
              </Text>
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Edit Hydration Entry Modal */}
      <Modal
        visible={editingHydrationId !== null}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setEditingHydrationId(null)}
      >
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : Platform.OS === 'android' ? 'height' : undefined} style={{ flex: 1 }}>
        <Pressable style={styles.modalBackdrop} onPress={() => setEditingHydrationId(null)}>
          <Pressable style={[styles.modalCard, { backgroundColor: theme.bgSurface, borderColor: theme.border }]}>
            <Text style={{ fontSize: 17, fontWeight: '800', color: theme.textPrimary }}>Edit Water Entry</Text>
            <TextInput
              value={editingHydrationAmount}
              onChangeText={setEditingHydrationAmount}
              keyboardType="decimal-pad"
              accessibilityLabel={`Water amount in ${state.hydration.unit}`}
              placeholder={`Amount (${state.hydration.unit})`}
              placeholderTextColor={theme.textMuted}
              style={[styles.input, { marginTop: 16, backgroundColor: theme.bgSubtle, borderColor: theme.border, color: theme.textPrimary }]}
            />
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
              <TouchableOpacity onPress={() => setEditingHydrationId(null)} style={[styles.secondaryBtn, { backgroundColor: theme.bgSubtle }]}>
                <Text style={{ fontSize: 13, fontWeight: '700', color: theme.textSecondary }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={saveHydrationEdit} style={[styles.primaryBtn, { flex: 1, backgroundColor: '#0284C7' }]}>
                <Text style={styles.primaryBtnText}>Save Entry</Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
        </KeyboardAvoidingView>
      </Modal>

      {/* Hydration Settings Modal */}
      <Modal
        visible={hydrationSettingsVisible}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setHydrationSettingsVisible(false)}
      >
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : Platform.OS === 'android' ? 'height' : undefined} style={{ flex: 1 }}>
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setHydrationSettingsVisible(false)}
        >
          <Pressable
            style={[
              styles.modalCard,
              { backgroundColor: theme.bgSurface, borderColor: theme.border },
            ]}
          >
            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 14 }}>
            <View style={styles.sectionHeaderRow}>
              <Text style={{ fontSize: 16, fontWeight: '800', color: theme.textPrimary }}>
                Hydration Goal Settings
              </Text>
              <TouchableOpacity onPress={() => setHydrationSettingsVisible(false)}>
                <Icon name="close" size={20} color={theme.textMuted} />
              </TouchableOpacity>
            </View>
            <View>
              <Text style={{ fontSize: 12, fontWeight: '700', color: theme.textSecondary, marginBottom: 4 }}>
                Daily Tracking Goal (ml)
              </Text>
              <TextInput
                value={tempWaterGoal}
                onChangeText={setTempWaterGoal}
                keyboardType="numeric"
                style={[
                  styles.input,
                  {
                    backgroundColor: theme.bgSubtle,
                    borderColor: theme.border,
                    color: theme.textPrimary,
                  },
                ]}
              />
            </View>
            <View>
              <Text style={{ fontSize: 12, fontWeight: '700', color: theme.textSecondary, marginBottom: 6 }}>
                Display Unit
              </Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {(['ml', 'L'] as HydrationUnit[]).map((u) => (
                  <TouchableOpacity
                    key={u}
                    onPress={() => setTempWaterUnit(u)}
                    style={[
                      styles.choiceBtn,
                      {
                        backgroundColor: tempWaterUnit === u ? '#0284C7' : theme.bgSubtle,
                        borderColor: tempWaterUnit === u ? '#0284C7' : theme.border,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: '700',
                        color: tempWaterUnit === u ? '#FFFFFF' : theme.textPrimary,
                      }}
                    >
                      {u === 'ml' ? 'Millilitres (ml)' : 'Litres (L)'}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
            <View>
              <Text style={{ fontSize: 12, fontWeight: '700', color: theme.textSecondary, marginBottom: 6 }}>
                Reminder Interval Preference
              </Text>
              <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                {[30, 45, 60, 90, 120].map((m) => (
                  <TouchableOpacity
                    key={m}
                    onPress={() => setTempWaterInterval(m)}
                    style={[
                      styles.choiceBtn,
                      {
                        backgroundColor: tempWaterInterval === m ? '#0284C7' : theme.bgSubtle,
                        borderColor: tempWaterInterval === m ? '#0284C7' : theme.border,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 11,
                        fontWeight: '700',
                        color: tempWaterInterval === m ? '#FFFFFF' : theme.textPrimary,
                      }}
                    >
                      {m}m
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
              <TouchableOpacity
                onPress={() => setHydrationSettingsVisible(false)}
                style={[styles.secondaryBtn, { backgroundColor: theme.bgSubtle }]}
              >
                <Text style={{ fontSize: 13, fontWeight: '700', color: theme.textSecondary }}>
                  Cancel
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={saveHydrationSettings}
                style={[styles.primaryBtn, { flex: 1, backgroundColor: '#0284C7' }]}
              >
                <Text style={styles.primaryBtnText}>Save Settings</Text>
              </TouchableOpacity>
            </View>
            </ScrollView>
          </Pressable>
        </Pressable>
        </KeyboardAvoidingView>
      </Modal>

      {/* Sleep Log / Edit Modal */}
      <Modal
        visible={sleepLogModalVisible}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setSleepLogModalVisible(false)}
      >
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : Platform.OS === 'android' ? 'height' : undefined} style={{ flex: 1 }}>
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setSleepLogModalVisible(false)}
        >
          <Pressable
            style={[
              styles.modalCard,
              { backgroundColor: theme.bgSurface, borderColor: theme.border },
            ]}
          >
            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 14 }}>
            <View style={styles.sectionHeaderRow}>
              <Text style={{ fontSize: 16, fontWeight: '800', color: theme.textPrimary }}>
                {editingSleepId ? 'Edit Sleep Record' : 'Log Your Sleep'}
              </Text>
              <TouchableOpacity onPress={() => setSleepLogModalVisible(false)}>
                <Icon name="close" size={20} color={theme.textMuted} />
              </TouchableOpacity>
            </View>

            <View>
              <Text style={{ fontSize: 11, fontWeight: '700', color: theme.textSecondary, marginBottom: 4 }}>
                Date (YYYY-MM-DD)
              </Text>
              <TextInput
                value={sleepFormDate}
                onChangeText={setSleepFormDate}
                style={[
                  styles.input,
                  { backgroundColor: theme.bgSubtle, borderColor: theme.border, color: theme.textPrimary },
                ]}
              />
            </View>

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 11, fontWeight: '700', color: theme.textSecondary, marginBottom: 4 }}>
                  Sleep Start (HH:MM)
                </Text>
                <TextInput
                  value={sleepFormStart}
                  onChangeText={setSleepFormStart}
                  style={[
                    styles.input,
                    { backgroundColor: theme.bgSubtle, borderColor: theme.border, color: theme.textPrimary },
                  ]}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 11, fontWeight: '700', color: theme.textSecondary, marginBottom: 4 }}>
                  Wake-up (HH:MM)
                </Text>
                <TextInput
                  value={sleepFormWake}
                  onChangeText={setSleepFormWake}
                  style={[
                    styles.input,
                    { backgroundColor: theme.bgSubtle, borderColor: theme.border, color: theme.textPrimary },
                  ]}
                />
              </View>
            </View>

            <View
              style={[
                styles.sectionHeaderRow,
                { backgroundColor: theme.indigoBg, padding: 10, borderRadius: 12 },
              ]}
            >
              <Text style={{ fontSize: 12, fontWeight: '600', color: theme.indigoText }}>
                Calculated Duration
              </Text>
              <Text style={{ fontSize: 14, fontWeight: '800', color: theme.indigoText }}>
                {formatDurationMins(calculateSleepMinutes(sleepFormStart, sleepFormWake))}
              </Text>
            </View>

            <View>
              <Text style={{ fontSize: 11, fontWeight: '700', color: theme.textSecondary, marginBottom: 6 }}>
                Sleep Quality
              </Text>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {(['Excellent', 'Good', 'Average', 'Poor'] as SleepQuality[]).map((q) => (
                  <TouchableOpacity
                    key={q}
                    onPress={() => setSleepFormQuality(q)}
                    style={[
                      styles.choiceBtn,
                      {
                        backgroundColor: sleepFormQuality === q ? '#4F46E5' : theme.bgSubtle,
                        borderColor: sleepFormQuality === q ? '#4F46E5' : theme.border,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 11,
                        fontWeight: '700',
                        color: sleepFormQuality === q ? '#FFFFFF' : theme.textSecondary,
                      }}
                    >
                      {q}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            <View>
              <Text style={{ fontSize: 11, fontWeight: '700', color: theme.textSecondary, marginBottom: 4 }}>
                Personal Notes (Optional)
              </Text>
              <TextInput
                value={sleepFormNotes}
                onChangeText={setSleepFormNotes}
                multiline
                placeholder="How did you feel waking up?"
                placeholderTextColor={theme.textMuted}
                style={[
                  styles.input,
                  {
                    minHeight: 58,
                    textAlignVertical: 'top',
                    backgroundColor: theme.bgSubtle,
                    borderColor: theme.border,
                    color: theme.textPrimary,
                  },
                ]}
              />
            </View>

            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TouchableOpacity
                onPress={() => setSleepLogModalVisible(false)}
                style={[styles.secondaryBtn, { backgroundColor: theme.bgSubtle }]}
              >
                <Text style={{ fontSize: 13, fontWeight: '700', color: theme.textSecondary }}>
                  Cancel
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={saveSleepRecord}
                style={[styles.primaryBtn, { flex: 1, backgroundColor: '#4F46E5' }]}
              >
                <Text style={styles.primaryBtnText}>Save Record</Text>
              </TouchableOpacity>
            </View>
            </ScrollView>
          </Pressable>
        </Pressable>
        </KeyboardAvoidingView>
      </Modal>

      {/* Sleep Goal Target Modal */}
      <Modal
        visible={sleepGoalModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setSleepGoalModalVisible(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setSleepGoalModalVisible(false)}
        >
          <Pressable
            style={[
              styles.modalCard,
              { backgroundColor: theme.bgSurface, borderColor: theme.border },
            ]}
          >
            <View style={styles.sectionHeaderRow}>
              <Text style={{ fontSize: 16, fontWeight: '800', color: theme.textPrimary }}>
                Personal Sleep Target
              </Text>
              <TouchableOpacity onPress={() => setSleepGoalModalVisible(false)}>
                <Icon name="close" size={20} color={theme.textMuted} />
              </TouchableOpacity>
            </View>
            <Text style={{ fontSize: 12, color: theme.textMuted }}>
              Select your preferred nightly sleep duration target (6h 00m – 10h 00m).
            </Text>
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                backgroundColor: theme.indigoBg,
                borderRadius: 14,
                padding: 12,
              }}
            >
              <TouchableOpacity
                onPress={() => setTempSleepTarget((v) => Math.max(360, v - 15))}
                style={[styles.stepCircleBtn, { backgroundColor: theme.bgSurface }]}
              >
                <Text style={{ fontSize: 18, fontWeight: '800', color: theme.indigoText }}>−</Text>
              </TouchableOpacity>
              <Text style={{ fontSize: 22, fontWeight: '800', color: theme.indigoText }}>
                {formatDurationMins(tempSleepTarget)}
              </Text>
              <TouchableOpacity
                onPress={() => setTempSleepTarget((v) => Math.min(600, v + 15))}
                style={[styles.stepCircleBtn, { backgroundColor: theme.bgSurface }]}
              >
                <Text style={{ fontSize: 18, fontWeight: '800', color: theme.indigoText }}>+</Text>
              </TouchableOpacity>
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TouchableOpacity
                onPress={() => setSleepGoalModalVisible(false)}
                style={[styles.secondaryBtn, { backgroundColor: theme.bgSubtle }]}
              >
                <Text style={{ fontSize: 13, fontWeight: '700', color: theme.textSecondary }}>
                  Cancel
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  updateState((prev) => ({
                    ...prev,
                    sleep: { ...prev.sleep, targetMinutes: tempSleepTarget },
                  }));
                  setSleepGoalModalVisible(false);
                  showToast('Sleep target updated', 'success');
                }}
                style={[styles.primaryBtn, { flex: 1, backgroundColor: '#4F46E5' }]}
              >
                <Text style={styles.primaryBtnText}>Save Target</Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Generic Confirm Dialog */}
      <Modal
        visible={!!confirmDialog}
        transparent
        animationType="fade"
        onRequestClose={() => setConfirmDialog(null)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setConfirmDialog(null)}
        >
          <Pressable
            style={[
              styles.modalCard,
              { backgroundColor: theme.bgSurface, borderColor: theme.border },
            ]}
          >
            <Text style={{ fontSize: 16, fontWeight: '800', color: theme.textPrimary }}>
              {confirmDialog?.title}
            </Text>
            <Text style={{ fontSize: 13, color: theme.textSecondary, lineHeight: 19 }}>
              {confirmDialog?.message}
            </Text>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
              <TouchableOpacity
                onPress={() => setConfirmDialog(null)}
                style={[styles.secondaryBtn, { backgroundColor: theme.bgSubtle }]}
              >
                <Text style={{ fontSize: 13, fontWeight: '700', color: theme.textSecondary }}>
                  Cancel
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  const cb = confirmDialog?.onConfirm;
                  setConfirmDialog(null);
                  if (cb) cb();
                }}
                style={[styles.primaryBtn, { flex: 1, backgroundColor: '#C63636' }]}
              >
                <Text style={styles.primaryBtnText}>{confirmDialog?.confirmLabel}</Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Toast Banner */}
      {toast && (
        <View pointerEvents="none" style={styles.toastWrap}>
          <View
            style={[
              styles.toastBox,
              {
                backgroundColor:
                  toast.type === 'success'
                    ? '#1E7E4E'
                    : toast.type === 'warning'
                    ? '#B4690E'
                    : toast.type === 'danger'
                    ? '#C63636'
                    : '#2B4C7E',
              },
            ]}
          >
            <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '600' }}>
              {toast.message}
            </Text>
          </View>
        </View>
      )}
    </SafeAreaView>
  );
};

export default function BoostScreen() {
  const navigation = useNavigation<AppNavigation>();
  const { state: appState, dispatch } = useStore();
  const { scheme } = useTheme();
  const storageKey = `study_sakha_boost_centre_v1:user:${encodeURIComponent(appState.user?.id ?? 'anonymous')}`;
  const storageAdapter = useMemo<BoostStorageAdapter>(
    () => ({
      getItem: (key) => AsyncStorage.getItem(`${storageKey}:${key}`),
      setItem: async (key, value) => {
        await AsyncStorage.setItem(`${storageKey}:${key}`, value);
        try {
          const parsed: unknown = JSON.parse(value);
          if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
            dispatch({
              type: 'syncBoost',
              data: parsed as Record<string, unknown>,
              updatedAt: new Date().toISOString(),
            });
          }
        } catch {
          // Ignore non-JSON boost payloads.
        }
      },
    }),
    [dispatch, storageKey]
  );

  return (
    <Shell active="Boost" title="" scroll={false} tabletSidebarOnly>
      <BoostCentreModule
        storageAdapter={storageAdapter}
        initialTheme={scheme === 'dark' ? 'dark' : 'light'}
        onExit={() => navigation.goBack()}
      />
    </Shell>
  );
}

/* ============================================================================
   8. STYLESHEET
   ============================================================================ */

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 36,
  },
  screenStack: { gap: 16 },
  card: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 16,
    ...Platform.select({
      ios: {
        shadowColor: '#111827',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 8,
      },
      android: { elevation: 2 },
    }),
  },
  heroCard: {
    borderRadius: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 18,
  },
  pillBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  gridContainer: { gap: 14 },
  gridTwoCol: { flexDirection: 'row', flexWrap: 'wrap' },
  gridHalfCard: { width: '48.8%' },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  moduleTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  moduleIconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: { fontSize: 16, fontWeight: '800' },
  cardSub: { fontSize: 12, marginTop: 2 },
  cardFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    marginTop: 14,
    paddingTop: 12,
    gap: 8,
  },
  twoBtnRow: {
    flexDirection: 'row',
    gap: 8,
    borderTopWidth: 1,
    marginTop: 14,
    paddingTop: 12,
  },
  miniCategoryBtn: {
    flex: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
  },
  smallSolidBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
  },
  smallSolidBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  smallOutlineBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 11,
    borderWidth: 1,
  },
  summaryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
  },
  summaryBox: {
    flexGrow: 1,
    minWidth: '30%',
    borderRadius: 12,
    padding: 10,
    alignItems: 'center',
  },
  datePill: {
    minWidth: 48,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
  },
  threeColRow: { flexDirection: 'row', borderTopWidth: 1 },
  quickWaterBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  primaryBtn: {
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  secondaryBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  switchTrack: {
    width: 48,
    height: 28,
    borderRadius: 14,
    padding: 4,
    justifyContent: 'center',
  },
  switchThumb: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
  },
  emptyBox: { padding: 18, borderRadius: 12, alignItems: 'center' },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 12,
    gap: 8,
  },
  safetyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  tagChip: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  choiceBtn: {
    flex: 1,
    minWidth: 56,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
  },
  insightBox: { padding: 12, borderRadius: 12 },
  stepCircleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playerRoot: { flex: 1 },
  playerInner: {
    flex: 1,
    paddingHorizontal: 20,
    paddingVertical: 16,
    justifyContent: 'space-between',
  },
  playerCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
  },
  playerCompletionWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  completionCircle: {
    width: 82,
    height: 82,
    borderRadius: 41,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  progressTrack: {
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
    marginTop: 6,
  },
  progressFill: { height: '100%', borderRadius: 4 },
  playerSideBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
  },
  playerPlayBtn: {
    width: 64,
    height: 56,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.52)',
    justifyContent: 'center',
    padding: 18,
  },
  modalCard: {
    width: '100%',
    maxWidth: 520,
    maxHeight: '88%',
    alignSelf: 'center',
    borderRadius: 24,
    borderWidth: 1,
    padding: 20,
    gap: 14,
  },
  toastWrap: {
    position: 'absolute',
    bottom: 24,
    left: 20,
    right: 20,
    alignItems: 'center',
  },
  toastBox: {
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 12,
  },
});

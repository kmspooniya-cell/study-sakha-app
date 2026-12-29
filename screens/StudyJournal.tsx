import React, {
createContext,
useCallback,
useContext,
useEffect,
useMemo,
useReducer,
useRef,
useState,
} from 'react';
import { useNavigation } from '@react-navigation/native';
import {
  ArrowLeft,
  BarChart3,
  BookOpen,
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Eye,
  Flame,
  Home,
  Lock,
  Moon,
  Pencil,
  Search,
  Settings,
  Share2,
  Star,
  Sun,
  Target,
  Trash2,
  Zap,
  type LucideIcon,
} from 'lucide-react-native';
import {
Animated,
BackHandler,
KeyboardAvoidingView,
Modal,
Platform,
Pressable,
ScrollView,
Share,
StatusBar,
StyleSheet,
Switch,
type TextProps,
TextInput,
View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ConfirmDialog } from '../components/ui';
import { Popup, PopupActions } from '../components/Popup';
import type { AppNavigation } from '../lib/navigation';
import { dayKey, getUserScopedStorageKey, useStore } from '../lib/store';
import { radii, spacing, useTheme } from '../lib/theme';
import { SSDSButton, SSDSIcon, SSDSIconButton, SSDSText as SDSBaseText, useSSDSTheme } from '../lib/ssds';
import type { TypographyVariant } from '../study-sakha-design-system-native/src/theme/tokens/typography';
import { Shell } from '../components/Shell';
import { ResponsiveContainer, SplitView } from '../components/layout';
import { useResponsiveLayout } from '../study-sakha-design-system-native/src/theme/tokens/dimensions';

function Text({ style, ...props }: TextProps) {
const fontSize = StyleSheet.flatten(style)?.fontSize;
const variant: TypographyVariant =
typeof fontSize !== 'number' || fontSize >= 24
? 'ScreenTitle'
: fontSize >= 18
? 'SectionTitle'
: fontSize >= 15
? 'CardTitle'
: fontSize >= 14
? 'BodyPrimary'
: fontSize >= 12
? 'BodySecondary'
: fontSize >= 11
? 'Caption'
: 'Overline';
return <SDSBaseText {...props} variant={variant} style={style} />;
}
/* ============================================================================
TYPES & DATA MODELS (1:1 Parity with HTML Source Prototype)
============================================================================ */
export type ThemeMode = 'light' | 'dark';
export type JournalScreenName =
| 'sakha_home'
| 'home'
| 'quick'
| 'daily'
| 'detail'
| 'calendar'
| 'insights'
| 'settings'
| 'confirmation';
export type HomeFilter = 'all' | 'daily' | 'quick' | 'favourites';
export type EntryType = 'daily' | 'quick';
export type EntryStatus = 'draft' | 'completed';
export type QuickFocusLevel = 'Poor' | 'Average' | 'Good' | 'Excellent';
export type DailySectionId = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H';
export interface StudySummary {
plannedTasks?: number;
completedTasks?: number;
pendingTasks?: number;
studyMinutes: number;
focusSessions: number;
goalPercent?: number;
}
export interface DailyRatings {
energy: number;
concentration: number;
satisfaction: number;
}
export interface JournalEntry {
id: string;
type: EntryType;
date: string; // YYYY-MM-DD
status: EntryStatus;
favourite: boolean;
mood: number | null; // 1..5
// Daily fields
emotions?: string[];
ratings?: DailyRatings;
studySummary?: StudySummary;
goalAchievement?: string;
methods: string[];
bestMethod?: string;
bestSubject?: string;
revisionTopic?: string;
achievements?: string;
challenges?: string;
learnings?: string;
improvements?: string[];
tomorrowPriority?: string;
diary?: string;
// Quick fields
focusLevel?: QuickFocusLevel;
subject?: string;
topic?: string;
quickAchievements?: string[];
note?: string;
createdAt: string;
updatedAt: string;
}
export interface JournalSettings {
theme: ThemeMode;
dailyReminder: boolean;
reminderTime: string; // HH:MM
quickPrompts: boolean;
defaultView: 'home' | 'calendar' | 'insights';
diaryLockEnabled: boolean;
diaryPin: string;
biometricEnabled: boolean;
}
export interface QuickFormState {
id: string | null;
date: string;
focusLevel: QuickFocusLevel;
subject: string;
topic: string;
methods: string[];
quickAchievements: string[];
note: string;
favourite: boolean;
}
export interface DailyFormState {
id: string | null;
type: 'daily';
date: string;
status: EntryStatus;
favourite: boolean;
mood: number | null;
emotions: string[];
ratings: DailyRatings;
studySummary: StudySummary;
goalAchievement: string;
methods: string[];
bestMethod: string;
bestSubject: string;
revisionTopic: string;
achievements: string;
challenges: string;
learnings: string;
improvements: string[];
tomorrowPriority: string;
diary: string;
createdAt?: string;
updatedAt?: string;
}
export interface StudyJournalModuleProps {
/* Optional React Navigation callback when pressing Back on Study Journal Home. */
onExitJournal?: () => void;
/* Optional override to sync with Study Sakha's global ThemeProvider. */
externalTheme?: ThemeMode;
onThemeChange?: (theme: ThemeMode) => void;
/* Optional live Planner/Focus stats from Study Sakha's StoreProvider. */
todayStats?: StudySummary;
/* Optional initial screen override */
initialScreen?: JournalScreenName;
}
/* ============================================================================
2. DESIGN TOKENS — LIGHT & DARK THEMES (Exact Hex/RGBA Match)
============================================================================ */
export interface ThemeTokens {
primary: string;
primaryLight: string;
secondary: string;
secondaryLight: string;
accent: string;
accentLight: string;
bg: string;
surface: string;
surfaceSubtle: string;
text: string;
textMuted: string;
border: string;
success: string;
successLight: string;
warning: string;
warningLight: string;
danger: string;
dangerLight: string;
white: string;
}
export const LIGHT_THEME: ThemeTokens = {
primary: '#2B4C7E',
primaryLight: '#EBF1FA',
secondary: '#2E6F6B',
secondaryLight: '#E8F4F3',
accent: '#B87314',
accentLight: '#FDF4E7',
bg: '#F7F8FA',
surface: '#FFFFFF',
surfaceSubtle: '#F1F4F8',
text: '#111827',
textMuted: '#64748B',
border: '#E2E7EF',
success: '#1E7E4E',
successLight: '#EAF7F0',
warning: '#B4690E',
warningLight: '#FEF6E8',
danger: '#B54747',
dangerLight: '#FDF0F0',
white: '#FFFFFF',
};
export const DARK_THEME: ThemeTokens = {
primary: '#5B86C5',
primaryLight: 'rgba(91, 134, 197, 0.16)',
secondary: '#48A39D',
secondaryLight: 'rgba(72, 163, 157, 0.15)',
accent: '#E09A3E',
accentLight: 'rgba(224, 154, 62, 0.15)',
bg: '#0D131F',
surface: '#151E2E',
surfaceSubtle: '#1D283B',
text: '#F1F5F9',
textMuted: '#94A3B8',
border: '#253349',
success: '#34B374',
successLight: 'rgba(52, 179, 116, 0.15)',
warning: '#E59A38',
warningLight: 'rgba(229, 154, 56, 0.15)',
danger: '#E06C6C',
dangerLight: 'rgba(224, 108, 108, 0.15)',
white: '#FFFFFF',
};
/* ============================================================================
3. CONSTANTS & REFERENCE DATA (Exact 1:1 Prototype Copy)
============================================================================ */
const STORAGE_KEYS = {
ENTRIES: 'study_sakha_journal_entries_v1',
SETTINGS: 'study_sakha_journal_settings_v1',
};
const MOODS = [
{ id: 1, key: 'very_bad', label: 'Very Bad', emoji: '😞', color: '#B54747', bg: 'rgba(181,71,71,0.12)' },
{ id: 2, key: 'bad', label: 'Bad', emoji: '😕', color: '#B4690E', bg: 'rgba(180,105,14,0.12)' },
{ id: 3, key: 'normal', label: 'Normal', emoji: '😐', color: '#64748B', bg: 'rgba(100,116,139,0.12)' },
{ id: 4, key: 'good', label: 'Good', emoji: '🙂', color: '#2E6F6B', bg: 'rgba(46,111,107,0.12)' },
{ id: 5, key: 'excellent', label: 'Excellent', emoji: '🤩', color: '#1E7E4E', bg: 'rgba(30,126,78,0.12)' },
] as const;
const EMOTION_TAGS = [
'Motivated', 'Focused', 'Confident', 'Happy', 'Tired',
'Stressed', 'Distracted', 'Frustrated', 'Peaceful', 'Productive',
];
const GOAL_OPTIONS = [
'Yes, completely',
'Mostly completed',
'Partially completed',
'Could not complete',
'I had no specific goal',
];
const DAILY_METHODS = [
'Book Reading', 'Handwritten Notes', 'Digital Notes', 'Active Recall',
'Revision', 'PYQ Practice', 'Mock Test', 'Video Lectures',
'NCERT Reading', 'Answer Writing', 'Group Study', 'Teaching / Explaining Concepts',
];
const QUICK_METHODS = [
'Reading', 'Revision', 'Active Recall', 'PYQ Practice',
'Mock Test', 'Note Making', 'Video Lecture', 'Answer Writing', 'Other',
];
const QUICK_ACHIEVEMENTS = [
'Learned something new', 'Completed a topic', 'Solved questions',
'Revised previous topics', 'Need more practice',
];
const QUICK_FOCUS_LEVELS: QuickFocusLevel[] = ['Poor', 'Average', 'Good', 'Excellent'];
const TOMORROW_SUGGESTIONS = [
'Wake up earlier', 'Avoid distractions', 'Complete pending tasks',
'Revise difficult topics', 'Improve concentration', 'Increase study time',
'Practice more questions',
];
const QUICK_SUBJECTS = [
'Indian Polity', 'Modern History', 'Mathematics', 'Physics',
'Organic Chemistry', 'Economics', 'Geography', 'Biology',
];
const EMPTY_TODAY_STATS: StudySummary = {
plannedTasks: 0,
completedTasks: 0,
pendingTasks: 0,
studyMinutes: 0,
focusSessions: 0,
goalPercent: 0,
};
const DEFAULT_SETTINGS: JournalSettings = {
theme: 'light',
dailyReminder: true,
reminderTime: '21:00',
quickPrompts: true,
defaultView: 'home',
diaryLockEnabled: false,
diaryPin: '1234',
biometricEnabled: false,
};
/* ============================================================================
4. DATE, FORMAT & SEED UTILITIES
============================================================================ */
function formatDateKey(dateObj: Date): string {
const y = dateObj.getFullYear();
const m = String(dateObj.getMonth() + 1).padStart(2, '0');
const d = String(dateObj.getDate()).padStart(2, '0');
return `${y}-${m}-${d}`;
}
function parseDateKey(dateStr: string): Date {
const [y, m, d] = dateStr.split('-').map(Number);
return new Date(y, m - 1, d);
}
function getTodayKey(): string {
return formatDateKey(new Date());
}
function getRelativeDateKey(daysOffset: number): string {
const d = new Date();
d.setDate(d.getDate() + daysOffset);
return formatDateKey(d);
}
function formatReadableDate(dateStr: string, includeWeekday = true): string {
const d = parseDateKey(dateStr);
const options: Intl.DateTimeFormatOptions = includeWeekday
? { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }
: { day: 'numeric', month: 'short', year: 'numeric' };
return d.toLocaleDateString('en-IN', options);
}
function formatMinutes(mins?: number): string {
if (!mins || mins <= 0) return '0m';
const h = Math.floor(mins / 60);
const m = mins % 60;
if (h === 0) return `${m}m`;
if (m === 0) return `${h}h`;
return `${h}h ${m}m`;
}
function getMoodById(id: number | null | undefined) {
return MOODS.find((m) => m.id === Number(id)) || MOODS[2];
}
export function createSeedEntries(): JournalEntry[] {
return [
{
id: 'entry_seed_1',
type: 'daily',
date: getRelativeDateKey(-1),
status: 'completed',
favourite: true,
mood: 5,
emotions: ['Focused', 'Motivated', 'Productive'],
ratings: { energy: 4, concentration: 5, satisfaction: 5 },
studySummary: { plannedTasks: 5, completedTasks: 5, pendingTasks: 0, studyMinutes: 310, focusSessions: 7 },
goalAchievement: 'Yes, completely',
methods: ['NCERT Reading', 'Active Recall', 'PYQ Practice', 'Handwritten Notes'],
bestMethod: 'Active Recall',
bestSubject: 'Indian Polity',
revisionTopic: 'Fundamental Rights Articles 19-22',
achievements:
'Finished the entire Fundamental Rights chapter and solved 45 previous year MCQs with 88% accuracy. Felt genuinely confident about constitutional remedies.',
challenges: 'Afternoon slump around 3 PM slowed down my speed slightly, had to take a 15-minute walk.',
learnings:
'Connecting each Article with a landmark Supreme Court judgment makes recall effortless compared to rote memorization.',
improvements: ['Wake up earlier', 'Revise difficult topics'],
tomorrowPriority: 'Complete Directive Principles (DPSP) & compare with Fundamental Rights',
diary:
'Today felt really steady and calm. I kept my phone in another room during the morning Pomodoro blocks and it made a huge difference. Proud of staying consistent.',
createdAt: new Date(Date.now() - 86400000).toISOString(),
updatedAt: new Date(Date.now() - 86400000).toISOString(),
},
{
id: 'entry_seed_2',
type: 'quick',
date: getRelativeDateKey(-1),
status: 'completed',
favourite: false,
mood: 4,
focusLevel: 'Excellent',
subject: 'Indian Polity',
topic: 'Writ Jurisdiction (Art. 32 & 226)',
methods: ['Active Recall', 'PYQ Practice'],
quickAchievements: ['Completed a topic', 'Solved questions'],
note: 'Cleared up the exact difference between Habeas Corpus and Mandamus using quick flashcards.',
studySummary: { studyMinutes: 55, focusSessions: 2 },
createdAt: new Date(Date.now() - 95000000).toISOString(),
updatedAt: new Date(Date.now() - 95000000).toISOString(),
},
{
id: 'entry_seed_3',
type: 'daily',
date: getRelativeDateKey(-2),
status: 'completed',
favourite: false,
mood: 4,
emotions: ['Peaceful', 'Focused', 'Tired'],
ratings: { energy: 3, concentration: 4, satisfaction: 4 },
studySummary: { plannedTasks: 4, completedTasks: 3, pendingTasks: 1, studyMinutes: 235, focusSessions: 5 },
goalAchievement: 'Mostly completed',
methods: ['Book Reading', 'Revision', 'Answer Writing'],
bestMethod: 'Answer Writing',
bestSubject: 'Modern History',
revisionTopic: '1857 Revolt causes & regional leaders',
achievements: 'Wrote 3 timed mains practice answers within word limits and revised Spectrum Chapter 7.',
challenges: 'Took longer than expected to structure the introduction for the 1857 question.',
learnings: 'Spending 90 seconds outlining bullet points before writing saves 3 minutes during the actual answer.',
improvements: ['Complete pending tasks', 'Practice more questions'],
tomorrowPriority: 'Finish Indian Polity Fundamental Rights revision',
diary: 'A little tired by evening, but happy I did not skip my answer writing practice. Small steps add up.',
createdAt: new Date(Date.now() - 86400000 * 2).toISOString(),
updatedAt: new Date(Date.now() - 86400000 * 2).toISOString(),
},
{
id: 'entry_seed_4',
type: 'daily',
date: getRelativeDateKey(-3),
status: 'completed',
favourite: false,
mood: 3,
emotions: ['Distracted', 'Tired'],
ratings: { energy: 2, concentration: 3, satisfaction: 3 },
studySummary: { plannedTasks: 5, completedTasks: 3, pendingTasks: 2, studyMinutes: 165, focusSessions: 3 },
goalAchievement: 'Partially completed',
methods: ['Video Lectures', 'Digital Notes'],
bestMethod: 'Video Lectures',
bestSubject: 'Economics',
revisionTopic: 'Monetary Policy Tools (Repo, CRR, SLR)',
achievements: 'Completed two video lectures on RBI monetary policy and cleaned up my formula sheet.',
challenges: 'Checked phone notifications too frequently during the evening session.',
learnings: 'Passive video watching without pausing to summarize leads to lower retention.',
improvements: ['Avoid distractions', 'Improve concentration'],
tomorrowPriority: 'Use Focus Lock for at least 3 uninterrupted sessions',
diary: 'Not my sharpest day, and that is okay. Showing up for 2.5 hours still kept the momentum alive.',
createdAt: new Date(Date.now() - 86400000 * 3).toISOString(),
updatedAt: new Date(Date.now() - 86400000 * 3).toISOString(),
},
{
id: 'entry_seed_5',
type: 'daily',
date: getRelativeDateKey(-5),
status: 'completed',
favourite: true,
mood: 4,
emotions: ['Confident', 'Happy', 'Productive'],
ratings: { energy: 4, concentration: 4, satisfaction: 5 },
studySummary: { plannedTasks: 4, completedTasks: 4, pendingTasks: 0, studyMinutes: 280, focusSessions: 6 },
goalAchievement: 'Yes, completely',
methods: ['Mock Test', 'Revision', 'PYQ Practice'],
bestMethod: 'Mock Test',
bestSubject: 'Geography',
revisionTopic: 'Indian Monsoon Mechanism',
achievements: 'Scored 76% in the sectional Geography mock test and analyzed every incorrect option.',
challenges: 'Confused two Himalayan river tributaries under time pressure.',
learnings: 'Drawing a rough 30-second river basin map clears up tributary confusion instantly.',
improvements: ['Revise difficult topics', 'Practice more questions'],
tomorrowPriority: 'Map practice for Peninsular Rivers',
diary: 'Mock test analysis is honestly where the real learning happens. Feeling encouraged!',
createdAt: new Date(Date.now() - 86400000 * 5).toISOString(),
updatedAt: new Date(Date.now() - 86400000 * 5).toISOString(),
},
{
id: 'entry_seed_6',
type: 'quick',
date: getRelativeDateKey(-6),
status: 'completed',
favourite: false,
mood: 2,
focusLevel: 'Average',
subject: 'Mathematics',
topic: 'Definite Integrals Properties',
methods: ['Revision', 'PYQ Practice'],
quickAchievements: ['Need more practice', 'Solved questions'],
note: 'Got stuck on King property substitutions—need to rework 10 solved examples tomorrow.',
studySummary: { studyMinutes: 45, focusSessions: 1 },
createdAt: new Date(Date.now() - 86400000 * 6).toISOString(),
updatedAt: new Date(Date.now() - 86400000 * 6).toISOString(),
},
];
}
/* ============================================================================
5. ANALYTICS & COMPUTATION ENGINE (1:1 Parity with HTML Prototype)
============================================================================ */
function computeStreak(entries: JournalEntry[]): number {
const datesSet = new Set(entries.filter((e) => e.status === 'completed').map((e) => e.date));
if (datesSet.size === 0) return 0;
let streak = 0;
const today = getTodayKey();
const yesterday = getRelativeDateKey(-1);
let cursorOffset: number | null = datesSet.has(today) ? 0 : datesSet.has(yesterday) ? -1 : null;
if (cursorOffset === null) return 0;
while (datesSet.has(getRelativeDateKey(cursorOffset))) {
streak++;
cursorOffset--;
}
return streak;
}
function computeInsightsData(entries: JournalEntry[]) {
const completed = entries.filter((e) => e.status === 'completed');
const dailyEntries = completed.filter((e) => e.type === 'daily');
const quickEntries = completed.filter((e) => e.type === 'quick');
const last7Keys: string[] = [];
for (let i = 6; i >= 0; i--) {
last7Keys.push(getRelativeDateKey(-i));
}
const weekEntries = completed.filter((e) => last7Keys.includes(e.date));
let totalStudyMins = 0;
const byDate: Record<string, JournalEntry[]> = {};
completed.forEach((e) => {
if (!byDate[e.date]) byDate[e.date] = [];
byDate[e.date].push(e);
});
Object.keys(byDate).forEach((date) => {
const dayEntries = byDate[date];
const daily = dayEntries.find((x) => x.type === 'daily');
if (daily?.studySummary) {
totalStudyMins += daily.studySummary.studyMinutes;
} else {
dayEntries.forEach((entry) => {
totalStudyMins += entry.studySummary?.studyMinutes ?? 0;
});
}
});
const uniqueDaysCount = Object.keys(byDate).length || 1;
const avgDailyStudyMins = Math.round(totalStudyMins / uniqueDaysCount);
let weekStudyMins = 0;
last7Keys.forEach((dk) => {
if (!byDate[dk]) return;
const daily = byDate[dk].find((x) => x.type === 'daily');
if (daily?.studySummary) weekStudyMins += daily.studySummary.studyMinutes;
else byDate[dk].forEach((entry) => (weekStudyMins += entry.studySummary?.studyMinutes ?? 0));
});
const goalsHit = dailyEntries.filter(
(e) => e.goalAchievement === 'Yes, completely' || e.goalAchievement === 'Mostly completed'
).length;
const goalRate = dailyEntries.length ? Math.round((goalsHit / dailyEntries.length) * 100) : 0;
const moodValues = completed.filter((e) => e.mood).map((e) => Number(e.mood));
const avgMood = moodValues.length ? moodValues.reduce((a, b) => a + b, 0) / moodValues.length : 0;
const weeklyMoodSeries = last7Keys.map((dk) => {
const dayItems = byDate[dk] || [];
const dayDaily = dayItems.find((x) => x.type === 'daily') || dayItems[0];
const dObj = parseDateKey(dk);
return {
date: dk,
label: dObj.toLocaleDateString('en-IN', { weekday: 'short' }).slice(0, 2),
mood: dayDaily ? Number(dayDaily.mood || 3) : null,
};
});
const moodDist = MOODS.map((m) => ({
...m,
count: completed.filter((e) => Number(e.mood) === m.id).length,
}));
const methodCounts: Record<string, number> = {};
completed.forEach((e) => {
(e.methods || []).forEach((m) => {
methodCounts[m] = (methodCounts[m] || 0) + 1;
});
});
const topMethods = Object.entries(methodCounts)
.sort((a, b) => b[1] - a[1])
.slice(0, 6);
const emotionCounts: Record<string, number> = {};
dailyEntries.forEach((e) => {
(e.emotions || []).forEach((em) => {
emotionCounts[em] = (emotionCounts[em] || 0) + 1;
});
});
const topEmotions = Object.entries(emotionCounts)
.sort((a, b) => b[1] - a[1])
.slice(0, 5);
const impCounts: Record<string, number> = {};
dailyEntries.forEach((e) => {
(e.improvements || []).forEach((im) => {
impCounts[im] = (impCounts[im] || 0) + 1;
});
});
const topImprovements = Object.entries(impCounts)
.sort((a, b) => b[1] - a[1])
.slice(0, 4);
const weekdayMins: Record<string, number> = {};
Object.keys(byDate).forEach((dk) => {
const wd = parseDateKey(dk).toLocaleDateString('en-IN', { weekday: 'long' });
const daily = byDate[dk].find((x) => x.type === 'daily');
const mins = daily?.studySummary
? daily.studySummary.studyMinutes
: byDate[dk].reduce((total, entry) => total + (entry.studySummary?.studyMinutes ?? 0), 0);
weekdayMins[wd] = (weekdayMins[wd] || 0) + mins;
});
const bestStudyDay = Object.entries(weekdayMins).sort((a, b) => b[1] - a[1])[0]?.[0] || 'Not enough data yet';
const weekDaysWithEntry = last7Keys.filter((dk) => Boolean(byDate[dk])).length;
const reflectionRate = Math.round((weekDaysWithEntry / 7) * 100);
const weekDaily = weekEntries.filter((e) => e.type === 'daily');
const weekAchievements = weekDaily.map((e) => e.achievements).filter(Boolean) as string[];
const weekChallenges = weekDaily.map((e) => e.challenges).filter(Boolean) as string[];
const weekPriorities = weekDaily.map((e) => e.tomorrowPriority).filter(Boolean) as string[];
return {
totalEntries: completed.length,
dailyCount: dailyEntries.length,
quickCount: quickEntries.length,
streak: computeStreak(entries),
totalStudyMins,
avgDailyStudyMins,
weekStudyMins,
goalsHit,
goalRate,
avgMood,
weeklyMoodSeries,
moodDist,
topMethods,
topEmotions,
topImprovements,
bestStudyDay,
reflectionRate,
weekEntryCount: weekEntries.length,
weekGoalsHit: weekDaily.filter(
(e) => e.goalAchievement === 'Yes, completely' || e.goalAchievement === 'Mostly completed'
).length,
weekAchievements: weekAchievements.slice(0, 2),
weekChallenges: weekChallenges.slice(0, 2),
weekPriorities: weekPriorities.slice(0, 2),
};
}
function computeDailyProgress(f: DailyFormState) {
let filled = 0;
if (f.mood) filled++;
if (f.goalAchievement) filled++;
if (f.methods.length) filled++;
if (f.achievements.trim()) filled++;
if (f.challenges.trim()) filled++;
if (f.learnings.trim()) filled++;
if (f.improvements.length || f.tomorrowPriority.trim()) filled++;
if (f.diary.trim()) filled++;
return { filled, total: 8, pct: Math.round((filled / 8) * 100) };
}
/* ============================================================================
6. REDUCER + CONTEXT STORE (Aligns with Study Sakha StoreProvider Pattern)
============================================================================ */
interface JournalStoreState {
hydrated: boolean;
entries: JournalEntry[];
settings: JournalSettings;
}
type JournalAction =
| { type: 'HYDRATE'; entries: JournalEntry[]; settings: JournalSettings }
| { type: 'UPSERT_ENTRY'; entry: JournalEntry }
| { type: 'DELETE_ENTRY'; id: string }
| { type: 'TOGGLE_FAVOURITE'; id: string }
| { type: 'SET_ENTRIES'; entries: JournalEntry[] }
| { type: 'UPDATE_SETTINGS'; partial: Partial<JournalSettings> };
export function journalReducer(state: JournalStoreState, action: JournalAction): JournalStoreState {
switch (action.type) {
case 'HYDRATE':
return { hydrated: true, entries: action.entries, settings: action.settings };
case 'UPSERT_ENTRY': {
const idx = state.entries.findIndex((e) => e.id === action.entry.id);
if (idx !== -1) {
const next = [...state.entries];
next[idx] = action.entry;
return { ...state, entries: next };
}
return { ...state, entries: [action.entry, ...state.entries] };
}
case 'DELETE_ENTRY':
return { ...state, entries: state.entries.filter((e) => e.id !== action.id) };
case 'TOGGLE_FAVOURITE':
return {
...state,
entries: state.entries.map((e) => (e.id === action.id ? { ...e, favourite: !e.favourite } : e)),
};
case 'SET_ENTRIES':
return { ...state, entries: action.entries };
case 'UPDATE_SETTINGS':
return { ...state, settings: { ...state.settings, ...action.partial } };
default:
return state;
}
}
interface JournalContextValue {
state: JournalStoreState;
dispatch: React.Dispatch<JournalAction>;
}
const JournalContext = createContext<JournalContextValue | null>(null);
export const JournalStoreProvider: React.FC<{
  children: React.ReactNode;
  userId: string;
  syncedEntries?: unknown[];
  syncedSettings?: Record<string, unknown>;
  onPersist?: (entries: JournalEntry[], settings: JournalSettings) => void;
}> = ({ children, userId, syncedEntries, syncedSettings, onPersist }) => {
const [state, dispatch] = useReducer(journalReducer, {
hydrated: false,
entries: [],
settings: DEFAULT_SETTINGS,
});
const didHydrateRef = React.useRef(false);
const entriesKey = getUserScopedStorageKey(STORAGE_KEYS.ENTRIES, userId);
const settingsKey = getUserScopedStorageKey(STORAGE_KEYS.SETTINGS, userId);
// Load persisted AsyncStorage data on mount
useEffect(() => {
let mounted = true;
(async () => {
try {
let [rawEntries, rawSettings] = await AsyncStorage.multiGet([entriesKey, settingsKey]).then((values) => values.map(([, value]) => value));
if (userId !== 'anonymous' && (!rawEntries || !rawSettings) && !(await AsyncStorage.getItem('study_sakha_journal_legacy_migrated_v1'))) {
const [legacyEntries, legacySettings] = await AsyncStorage.multiGet([STORAGE_KEYS.ENTRIES, STORAGE_KEYS.SETTINGS]).then((values) => values.map(([, value]) => value));
if (legacyEntries || legacySettings) {
rawEntries ||= legacyEntries;
rawSettings ||= legacySettings;
const migratedValues: [string, string][] = [];
if (rawEntries) migratedValues.push([entriesKey, rawEntries]);
if (rawSettings) migratedValues.push([settingsKey, rawSettings]);
await AsyncStorage.multiSet(migratedValues);
await AsyncStorage.setItem('study_sakha_journal_legacy_migrated_v1', userId);
await AsyncStorage.multiRemove([STORAGE_KEYS.ENTRIES, STORAGE_KEYS.SETTINGS]);
}
}
const settings: JournalSettings = rawSettings
? { ...DEFAULT_SETTINGS, ...JSON.parse(rawSettings) }
: syncedSettings
? { ...DEFAULT_SETTINGS, ...(syncedSettings as Partial<JournalSettings>) }
: DEFAULT_SETTINGS;
let entries: JournalEntry[];
if (rawEntries) {
entries = JSON.parse(rawEntries);
} else if (Array.isArray(syncedEntries) && syncedEntries.length > 0) {
entries = syncedEntries as JournalEntry[];
} else {
entries = [];
}
if (mounted) {
didHydrateRef.current = false;
dispatch({ type: 'HYDRATE', entries, settings });
}
} catch (err) {
console.error('StudyJournal AsyncStorage load error:', err);
}
})();
return () => {
mounted = false;
};
}, [entriesKey, settingsKey, userId]);
// Persist entries when changed after hydration
useEffect(() => {
if (!state.hydrated) return;
AsyncStorage.setItem(entriesKey, JSON.stringify(state.entries)).catch((err) =>
console.error('StudyJournal save entries error:', err)
);
if (!didHydrateRef.current) {
didHydrateRef.current = true;
return;
}
onPersist?.(state.entries, state.settings);
}, [entriesKey, onPersist, state.entries, state.hydrated, state.settings]);
// Persist settings when changed after hydration
useEffect(() => {
if (!state.hydrated) return;
AsyncStorage.setItem(settingsKey, JSON.stringify(state.settings)).catch((err) =>
console.error('StudyJournal save settings error:', err)
);
if (!didHydrateRef.current) return;
onPersist?.(state.entries, state.settings);
}, [onPersist, settingsKey, state.entries, state.hydrated, state.settings]);
const journalContextValue = useMemo(() => ({ state, dispatch }), [state]);
return <JournalContext.Provider value={journalContextValue}>{children}</JournalContext.Provider>;
};
function useJournalStore() {
const ctx = useContext(JournalContext);
if (!ctx) throw new Error('useJournalStore must be used inside JournalStoreProvider');
return ctx;
}
/* ============================================================================
7. NATIVE CHART COMPONENT (Pure React Native Views — Zero Extra Dependencies)
============================================================================ */
interface MoodLineChartProps {
series: { date: string; label: string; mood: number | null }[];
colors: ThemeTokens;
}
const NativeMoodLineChart: React.FC<MoodLineChartProps> = ({ series, colors }) => {
const [chartWidth, setChartWidth] = useState(280);
const chartHeight = 90;
const padX = 18;
const padY = 14;
const usableW = Math.max(120, chartWidth - padX * 2);
const stepX = series.length > 1 ? usableW / (series.length - 1) : 0;
const coords = series.map((p, i) => {
const x = padX + i * stepX;
const y = p.mood !== null ? chartHeight - padY - ((p.mood - 1) / 4) * (chartHeight - padY * 2) : null;
return { ...p, x, y };
});
const validCoords = coords.filter((c): c is typeof c & { y: number } => c.y !== null);
return (
<View
style={[styles.chartBox, { backgroundColor: colors.surfaceSubtle }]}
onLayout={(e) => setChartWidth(e.nativeEvent.layout.width - 24)}
>
<View style={{ height: chartHeight + 20, position: 'relative' }}>
{/* Horizontal dashed reference lines (levels 1, 3, 5) */}
{[1, 3, 5].map((lvl) => {
const gy = chartHeight - padY - ((lvl - 1) / 4) * (chartHeight - padY * 2);
return (
<View
key={lvl}
style={{
position: 'absolute',
left: padX,
right: padX,
top: gy,
borderTopWidth: 1,
borderStyle: 'dashed',
borderColor: colors.border,
}}
/>
);
})}
{/* Connecting line segments between consecutive valid points */}
{validCoords.map((pt, idx) => {
if (idx === 0) return null;
const prev = validCoords[idx - 1];
const dx = pt.x - prev.x;
const dy = pt.y - prev.y;
const len = Math.sqrt(dx * dx + dy * dy);
const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
const midX = (prev.x + pt.x) / 2;
const midY = (prev.y + pt.y) / 2;
return (
<View
key={`seg_${idx}`}
style={{
position: 'absolute',
left: midX - len / 2,
top: midY - 1.25,
width: len,
height: 2.5,
borderRadius: 2,
backgroundColor: colors.primary,
transform: [{ rotate: `${angle}deg` }],
}}
/>
);
})}
{/* Data points & X-axis labels */}
{coords.map((c) => (
<React.Fragment key={c.date}>
{c.y !== null ? (
<View
style={{
position: 'absolute',
left: c.x - 5,
top: c.y - 5,
width: 10,
height: 10,
borderRadius: 5,
backgroundColor: colors.surface,
borderWidth: 2.5,
borderColor: colors.primary,
}}
/>
) : (
<View
style={{
position: 'absolute',
left: c.x - 2.5,
top: chartHeight - padY - 2.5,
width: 5,
height: 5,
borderRadius: 2.5,
backgroundColor: colors.border,
}}
/>
)}
<Text
style={{
position: 'absolute',
left: c.x - 14,
top: chartHeight + 2,
width: 28,
textAlign: 'center',
fontSize: 10,
color: colors.textMuted,
}}
>
{c.label}
</Text>
</React.Fragment>
))}
</View>
</View>
);
};
/* ============================================================================
8. MAIN INNER APPLICATION (All 8 Screens + Modals + Lock Screen)
============================================================================ */
const StudyJournalInner: React.FC<StudyJournalModuleProps> = ({
onExitJournal,
externalTheme,
onThemeChange,
todayStats = EMPTY_TODAY_STATS,
initialScreen,
}) => {
const { isTabletOrLarger, isExpandedOrLarger, isLarge, isShortViewport } = useResponsiveLayout();
const { state, dispatch } = useJournalStore();
const { tokens } = useSSDSTheme();
const { entries, settings, hydrated } = state;
const activeTheme: ThemeMode = externalTheme || settings.theme;
const colors: ThemeTokens = useMemo(() => ({
primary: tokens.colors.primary,
primaryLight: tokens.colors.primaryLight,
secondary: tokens.colors.secondary,
secondaryLight: tokens.colors.secondaryLight,
accent: tokens.colors.accent,
accentLight: tokens.colors.accentSoft,
bg: tokens.colors.background,
surface: tokens.colors.surface,
surfaceSubtle: tokens.colors.surfaceTertiary,
text: tokens.colors.textPrimary,
textMuted: tokens.colors.textSecondary,
border: tokens.colors.border,
success: tokens.colors.success,
successLight: tokens.colors.successBackground,
warning: tokens.colors.warning,
warningLight: tokens.colors.warningBackground,
danger: tokens.colors.danger,
dangerLight: tokens.colors.dangerBackground,
white: tokens.colors.textInverse,
}), [tokens.colors]);
const moodColors = (moodId: number) => {
switch (moodId) {
case 1:
return { color: colors.danger, bg: colors.dangerLight };
case 2:
return { color: colors.warning, bg: colors.warningLight };
case 3:
return { color: colors.textMuted, bg: colors.surfaceSubtle };
case 4:
return { color: colors.secondary, bg: colors.secondaryLight };
default:
return { color: colors.success, bg: colors.successLight };
}
};
// Navigation & UI state
const [screen, setScreen] = useState<JournalScreenName>(initialScreen || 'home');
const [homeFilter, setHomeFilter] = useState<HomeFilter>('all');
const [searchQuery, setSearchQuery] = useState('');
const [selectedEntryId, setSelectedEntryId] = useState<string | null>(null);
const [calendarMonth, setCalendarMonth] = useState(new Date().getMonth());
const [calendarYear, setCalendarYear] = useState(new Date().getFullYear());
const [selectedCalendarDate, setSelectedCalendarDate] = useState(getTodayKey());
// Active forms
const [quickForm, setQuickForm] = useState<QuickFormState | null>(null);
const [dailyForm, setDailyForm] = useState<DailyFormState | null>(null);
const [dailyOpenSection, setDailyOpenSection] = useState<DailySectionId | null>('A');
const [dailyAutoSaveStatus, setDailyAutoSaveStatus] = useState('Auto-save ready');
const [diaryFullscreen, setDiaryFullscreen] = useState(false);
// Confirmation & Modals
const [lastSavedEntryId, setLastSavedEntryId] = useState<string | null>(null);
const [confirmModal, setConfirmModal] = useState<{
visible: boolean;
title: string;
message: string;
confirmLabel: string;
destructive?: boolean;
onConfirm: () => void;
}>({ visible: false, title: '', message: '', confirmLabel: 'Confirm', onConfirm: () => {} });
const [pinModalVisible, setPinModalVisible] = useState(false);
const [newPinDraft, setNewPinDraft] = useState('');
const [timeModalVisible, setTimeModalVisible] = useState(false);
const [timeDraft, setTimeDraft] = useState(settings.reminderTime);
// Lock screen
const [isLocked, setIsLocked] = useState(false);
const [pinInput, setPinInput] = useState('');
// Toast
const [toast, setToast] = useState<{ message: string; tone: 'default' | 'warning' | 'danger' } | null>(null);
const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
const fadeAnim = useMemo(() => new Animated.Value(1), []);
useEffect(() => () => {
if (toastTimer.current) clearTimeout(toastTimer.current);
}, []);
// Sync defaultView once hydrated
const didApplyDefaultView = useRef(false);
useEffect(() => {
if (hydrated && !didApplyDefaultView.current && !initialScreen) {
didApplyDefaultView.current = true;
setScreen(settings.defaultView || 'home');
}
}, [hydrated, initialScreen, settings.defaultView]);
const showToast = useCallback((message: string, tone: 'default' | 'warning' | 'danger' = 'default') => {
setToast({ message, tone });
if (toastTimer.current) clearTimeout(toastTimer.current);
toastTimer.current = setTimeout(() => setToast(null), 2400);
}, []);
const navigate = useCallback((target: JournalScreenName) => {
setDiaryFullscreen(false);
setScreen(target);
fadeAnim.setValue(0.85);
Animated.timing(fadeAnim, { toValue: 1, duration: 180, useNativeDriver: true }).start();
}, [fadeAnim]);
// Android Hardware Back Button Handling
useEffect(() => {
if (Platform.OS !== 'android') return;
const sub = BackHandler.addEventListener('hardwareBackPress', () => {
if (isLocked) return true;
if (diaryFullscreen) {
setDiaryFullscreen(false);
return true;
}
if (confirmModal.visible) {
setConfirmModal((prev) => ({ ...prev, visible: false }));
return true;
}
if (pinModalVisible) {
setPinModalVisible(false);
return true;
}
if (timeModalVisible) {
setTimeModalVisible(false);
return true;
}
if (screen !== 'home' && screen !== 'sakha_home') {
navigate('home');
return true;
}
if (screen === 'home' && onExitJournal) {
onExitJournal();
return true;
}
return false;
});
return () => sub.remove();
}, [isLocked, diaryFullscreen, confirmModal.visible, pinModalVisible, timeModalVisible, screen, navigate, onExitJournal]);
const insights = useMemo(() => computeInsightsData(entries), [entries]);
const todayKey = getTodayKey();
const todayDaily = useMemo(
() => entries.find((e) => e.type === 'daily' && e.date === todayKey) || null,
[entries, todayKey]
);
const toggleTheme = () => {
const next: ThemeMode = activeTheme === 'dark' ? 'light' : 'dark';
dispatch({ type: 'UPDATE_SETTINGS', partial: { theme: next } });
onThemeChange?.(next);
showToast(`Switched to ${next === 'dark' ? 'Dark' : 'Light'} theme`);
};
const setThemeExplicit = (next: ThemeMode) => {
dispatch({ type: 'UPDATE_SETTINGS', partial: { theme: next } });
onThemeChange?.(next);
};
/* --------------------------------------------------------------------------
FORM INITIALIZERS & AUTO-SAVE LOGIC
-------------------------------------------------------------------------- */
const initQuickForm = (existing?: JournalEntry) => {
if (existing) {
setQuickForm({
id: existing.id,
date: existing.date,
focusLevel: existing.focusLevel || 'Good',
subject: existing.subject || '',
topic: existing.topic || '',
methods: [...(existing.methods || [])],
quickAchievements: [...(existing.quickAchievements || [])],
note: existing.note || '',
favourite: !!existing.favourite,
});
} else {
setQuickForm({
id: null,
date: getTodayKey(),
focusLevel: 'Good',
subject: '',
topic: '',
methods: [],
quickAchievements: [],
note: '',
favourite: false,
});
}
navigate('quick');
};
const initDailyForm = (dateKey = getTodayKey(), existing?: JournalEntry) => {
const target = existing || entries.find((e) => e.type === 'daily' && e.date === dateKey);
if (target) {
setDailyForm({
id: target.id,
type: 'daily',
date: target.date,
status: target.status,
favourite: !!target.favourite,
mood: target.mood ?? null,
emotions: [...(target.emotions || [])],
ratings: {
energy: target.ratings?.energy || 0,
concentration: target.ratings?.concentration || 0,
satisfaction: target.ratings?.satisfaction || 0,
},
studySummary: target.studySummary || { ...todayStats },
goalAchievement: target.goalAchievement || '',
methods: [...(target.methods || [])],
bestMethod: target.bestMethod || '',
bestSubject: target.bestSubject || '',
revisionTopic: target.revisionTopic || '',
achievements: target.achievements || '',
challenges: target.challenges || '',
learnings: target.learnings || '',
improvements: [...(target.improvements || [])],
tomorrowPriority: target.tomorrowPriority || '',
diary: target.diary || '',
createdAt: target.createdAt,
updatedAt: target.updatedAt,
});
setDailyAutoSaveStatus('Loaded saved entry');
} else {
const isToday = dateKey === getTodayKey();
setDailyForm({
id: null,
type: 'daily',
date: dateKey,
status: 'draft',
favourite: false,
mood: null,
emotions: [],
ratings: { energy: 0, concentration: 0, satisfaction: 0 },
studySummary: isToday
? { ...todayStats }
: EMPTY_TODAY_STATS,
goalAchievement: '',
methods: [],
bestMethod: '',
bestSubject: '',
revisionTopic: '',
achievements: '',
challenges: '',
learnings: '',
improvements: [],
tomorrowPriority: '',
diary: '',
});
setDailyAutoSaveStatus('Auto-save ready');
}
setDailyOpenSection('A');
navigate('daily');
};
const persistDailyDraft = useCallback(
(form: DailyFormState): DailyFormState => {
const hasInput = Boolean(
form.mood ||
form.emotions.length ||
form.methods.length ||
form.achievements.trim() ||
form.challenges.trim() ||
form.learnings.trim() ||
form.diary.trim() ||
form.tomorrowPriority.trim() ||
form.goalAchievement
);
if (!hasInput) return form;
const nowIso = new Date().toISOString();
const id = form.id || `entry_${Date.now()}`;
const updatedForm: DailyFormState = {
...form,
id,
createdAt: form.createdAt || nowIso,
updatedAt: nowIso,
};
dispatch({
type: 'UPSERT_ENTRY',
entry: {
...updatedForm,
id,
createdAt: updatedForm.createdAt || nowIso,
updatedAt: nowIso,
},
});
setDailyAutoSaveStatus('Draft auto-saved');
return updatedForm;
},
[dispatch]
);
const updateDailyForm = (updater: (prev: DailyFormState) => DailyFormState) => {
if (!dailyForm) return;
setDailyForm(persistDailyDraft(updater(dailyForm)));
};
const saveQuickReflection = () => {
if (!quickForm) return;
const nowIso = new Date().toISOString();
const moodMap: Record<QuickFocusLevel, number> = { Poor: 2, Average: 3, Good: 4, Excellent: 5 };
const existing = quickForm.id ? entries.find((e) => e.id === quickForm.id) : undefined;
const payload: JournalEntry = {
id: quickForm.id || `quick_${Date.now()}`,
type: 'quick',
date: quickForm.date || getTodayKey(),
status: 'completed',
favourite: !!quickForm.favourite,
mood: moodMap[quickForm.focusLevel] || 4,
focusLevel: quickForm.focusLevel,
subject: quickForm.subject.trim() || 'General Study',
topic: quickForm.topic.trim(),
methods: [...quickForm.methods],
quickAchievements: [...quickForm.quickAchievements],
note: quickForm.note.trim(),
studySummary: existing?.studySummary || { studyMinutes: 0, focusSessions: 0 },
createdAt: existing?.createdAt || nowIso,
updatedAt: nowIso,
};
dispatch({ type: 'UPSERT_ENTRY', entry: payload });
showToast('Quick reflection saved ✓');
navigate('home');
};
const saveDailyReflection = (targetStatus: EntryStatus) => {
if (!dailyForm) return;
if (targetStatus === 'completed' && !dailyForm.mood) {
setDailyOpenSection('A');
showToast('Select your mood for today to complete', 'warning');
return;
}
const nowIso = new Date().toISOString();
const id = dailyForm.id || `daily_${Date.now()}`;
const entry: JournalEntry = {
...dailyForm,
id,
status: targetStatus,
createdAt: dailyForm.createdAt || nowIso,
updatedAt: nowIso,
};
dispatch({ type: 'UPSERT_ENTRY', entry });
setLastSavedEntryId(id);
if (targetStatus === 'draft') {
showToast('Draft saved safely');
navigate('home');
} else {
navigate('confirmation');
}
};
const openDetail = (id: string) => {
setSelectedEntryId(id);
navigate('detail');
};
const shareEntry = async (entry: JournalEntry) => {
const lines = [
`Study Sakha — ${entry.type === 'daily' ? 'Daily' : 'Quick'} Reflection (${formatReadableDate(entry.date)})`,
entry.mood ? `Mood: ${getMoodById(entry.mood).label} ${getMoodById(entry.mood).emoji}` : '',
entry.subject ? `Subject: ${entry.subject}${entry.topic ? ' — ' + entry.topic : ''}` : '',
entry.achievements ? `Achievements: ${entry.achievements}` : '',
entry.learnings ? `Learned: ${entry.learnings}` : '',
entry.tomorrowPriority ? `Tomorrow's Priority: ${entry.tomorrowPriority}` : '',
]
.filter(Boolean)
.join('\n');
try {
await Share.share({ message: lines, title: 'Study Sakha Reflection' });
} catch {
showToast('Export cancelled', 'warning');
}
};
const exportAllData = async () => {
const payload = JSON.stringify({ exportedAt: new Date().toISOString(), entries }, null, 2);
try {
await Share.share({ message: payload, title: `study-sakha-journal-${getTodayKey()}.json` });
showToast('Journal data exported (.json)');
} catch {
showToast('Export cancelled', 'warning');
}
};
/* --------------------------------------------------------------------------
HEADER & BOTTOM NAVIGATION
-------------------------------------------------------------------------- */
const renderHeader = () => {
if (screen === 'sakha_home') {
return (
<View style={[styles.header, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
<View style={styles.rowCenter}>
<View style={[styles.logoCircle, { backgroundColor: colors.primaryLight, borderColor: colors.border }]}>
<SSDSIcon icon={BookOpen} size={18} color="primary" />
</View>
<Text style={[styles.brandText, { color: colors.text }]}>
Study <Text style={{ color: colors.secondary }}>Sakha</Text>
</Text>
</View>
<SSDSIconButton
icon={activeTheme === 'dark' ? Sun : Moon}
label="Toggle theme"
onPress={toggleTheme}
/>
</View>
);
}
if (screen === 'home') {
return (
<View style={[styles.header, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
<View style={styles.rowCenter}>
<SSDSIconButton
icon={ArrowLeft}
label="Back to Study Sakha"
onPress={() => (onExitJournal ? onExitJournal() : navigate('sakha_home'))}
/>
<View>
<Text style={[styles.headerTitle, { color: colors.text }]}>
Study <Text style={{ color: colors.secondary }}>Journal</Text>
</Text>
<Text style={[styles.headerSub, { color: colors.textMuted }]}>Study Sakha</Text>
</View>
</View>
<View style={styles.rowCenter}>
<SSDSIconButton icon={activeTheme === 'dark' ? Sun : Moon} label="Toggle theme" onPress={toggleTheme} />
<SSDSIconButton icon={Calendar} label="Calendar" onPress={() => navigate('calendar')} />
<SSDSIconButton icon={Settings} label="Settings" onPress={() => navigate('settings')} />
</View>
</View>
);
}
const headerMeta: Record<JournalScreenName, { title: string; sub: string; back: JournalScreenName }> = {
sakha_home: { title: 'Study Sakha', sub: '', back: 'sakha_home' },
home: { title: 'Study Journal', sub: 'Study Sakha', back: 'sakha_home' },
quick: { title: 'Quick Reflection', sub: 'Takes ~30 seconds', back: 'home' },
daily: { title: 'Daily Reflection', sub: dailyForm ? formatReadableDate(dailyForm.date) : '', back: 'home' },
detail: { title: 'Journal Entry', sub: 'Private reflection', back: 'home' },
calendar: { title: 'Mood Calendar', sub: 'Your learning timeline', back: 'home' },
insights: { title: 'My Insights', sub: 'Patterns & weekly summary', back: 'home' },
settings: { title: 'Journal Settings', sub: 'Privacy & reminders', back: 'home' },
confirmation: { title: 'Reflection Saved', sub: 'Study Journal', back: 'home' },
};
const meta = headerMeta[screen];
const currentDetailEntry = screen === 'detail' ? entries.find((e) => e.id === selectedEntryId) : null;
return (
<View style={[styles.header, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
<View style={styles.rowCenter}>
<SSDSIconButton icon={ArrowLeft} label="Go back" onPress={() => navigate(meta.back)} />
<View>
<Text style={[styles.headerTitle, { color: colors.text }]}>{meta.title}</Text>
{!!meta.sub && <Text style={[styles.headerSub, { color: colors.textMuted }]}>{meta.sub}</Text>}
</View>
</View>
{screen === 'daily' && dailyForm ? (
<SSDSIconButton
icon={Star}
label="Favourite"
active={dailyForm.favourite}
onPress={() => updateDailyForm((prev) => ({ ...prev, favourite: !prev.favourite }))}
/>
) : currentDetailEntry ? (
<View style={styles.rowCenter}>
<SSDSIconButton
icon={Star}
label={currentDetailEntry.favourite ? 'Remove favourite' : 'Add favourite'}
active={currentDetailEntry.favourite}
onPress={() => {
dispatch({ type: 'TOGGLE_FAVOURITE', id: currentDetailEntry.id });
showToast(currentDetailEntry.favourite ? 'Removed from Favourites' : 'Added to Favourites');
}}
/>
<SSDSIconButton icon={Share2} label="Share entry" onPress={() => shareEntry(currentDetailEntry)} />
</View>
) : (
<SSDSIconButton icon={activeTheme === 'dark' ? Sun : Moon} label="Toggle theme" onPress={toggleTheme} />
)}
</View>
);
};
const renderBottomNav = () => {
if (screen === 'quick' || screen === 'daily' || screen === 'confirmation') return null;
const tabs: { id: JournalScreenName; label: string; icon: LucideIcon }[] =
screen === 'sakha_home'
? [
{ id: 'sakha_home', label: 'Home', icon: Home },
{ id: 'home', label: 'Journal', icon: BookOpen },
{ id: 'calendar', label: 'Calendar', icon: Calendar },
{ id: 'insights', label: 'Insights', icon: BarChart3 },
]
: [
{ id: 'home', label: 'Journal', icon: BookOpen },
{ id: 'calendar', label: 'Calendar', icon: Calendar },
{ id: 'insights', label: 'Insights', icon: BarChart3 },
{ id: 'settings', label: 'Settings', icon: Settings },
];
return (
<View style={[styles.bottomNav, { backgroundColor: colors.surface, borderTopColor: colors.border }]}>
{tabs.map((t) => {
const active = screen === t.id || (t.id === 'home' && screen === 'detail');
return (
<Pressable key={t.id} onPress={() => navigate(t.id)} style={styles.navItem}>
<SSDSIcon icon={t.icon} size={18} color={active ? 'primary' : 'textTertiary'} />
<Text
style={[
styles.navLabel,
{ color: active ? colors.primary : colors.textMuted, fontWeight: active ? '700' : '500' },
]}
>
{t.label}
</Text>
</Pressable>
);
})}
</View>
);
};
/* --------------------------------------------------------------------------
SHARED ENTRY TIMELINE CARD
-------------------------------------------------------------------------- */
const renderEntryCard = (entry: JournalEntry) => {
const moodObj = entry.mood ? getMoodById(entry.mood) : null;
const isDaily = entry.type === 'daily';
const summaryText = isDaily
? entry.achievements || entry.learnings || entry.diary || 'Daily study reflection recorded.'
: `${entry.subject ? entry.subject + (entry.topic ? ' · ' + entry.topic : '') : 'Quick session'}${ entry.note ? ' — ' + entry.note : ''}`;
const duration = entry.studySummary?.studyMinutes
? formatMinutes(entry.studySummary.studyMinutes)
: isDaily
? '—'
: 'Quick';
return (
<Pressable
key={entry.id}
onPress={() => openDetail(entry.id)}
style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
>
<View style={styles.rowBetween}>
<View style={[styles.rowCenter, { flex: 1, gap: 10 }]}>
<View
style={[
styles.entryIconBox,
{ backgroundColor: moodObj ? moodColors(moodObj.id).bg : colors.surfaceSubtle },
]}
>
{moodObj ? (
<Text style={{ fontSize: 20 }}>{moodObj.emoji}</Text>
) : (
<SSDSIcon icon={isDaily ? BookOpen : Zap} size={19} color="textSecondary" />
)}
</View>
<View style={{ flex: 1 }}>
<View style={[styles.rowCenter, { gap: 6, flexWrap: 'wrap' }]}>
<Text style={[styles.entryDate, { color: colors.text }]}>{formatReadableDate(entry.date)}</Text>
<View
style={[
styles.pillSm,
{
backgroundColor:
entry.status === 'draft'
? colors.warningLight
: isDaily
? colors.primaryLight
: colors.secondaryLight,
},
]}
>
<Text
style={{
fontSize: 10,
fontWeight: '600',
color:
entry.status === 'draft'
? colors.warning
: isDaily
? colors.primary
: colors.secondary,
}}
>
{entry.status === 'draft' ? 'Draft' : isDaily ? 'Daily' : 'Quick'}
</Text>
</View>
</View>
<Text numberOfLines={1} style={[styles.metaSmall, { color: colors.textMuted, marginTop: 2 }]}>
{duration}
{entry.focusLevel ? ` · Focus: ${entry.focusLevel}` : ''}
{entry.goalAchievement ? ` · ${entry.goalAchievement}` : ''}
</Text>
</View>
</View>
<SSDSIconButton
icon={Star}
label={entry.favourite ? 'Remove favourite' : 'Add favourite'}
active={entry.favourite}
onPress={() => {
dispatch({ type: 'TOGGLE_FAVOURITE', id: entry.id });
showToast(entry.favourite ? 'Removed from Favourites' : 'Added to Favourites');
}}
size="small"
/>
</View>
<Text numberOfLines={2} style={[styles.bodySmall, { color: colors.textMuted, marginTop: 8 }]}>
{summaryText}
</Text>
</Pressable>
);
};
/* --------------------------------------------------------------------------
SCREEN 0: STUDY SAKHA HOME LAUNCHER
-------------------------------------------------------------------------- */
const renderSakhaHome = () => (
<View style={styles.screenPad}>
<View style={styles.rowBetween}>
<View>
<Text style={{ fontSize: 22, color: colors.textMuted }}>Good evening,</Text>
<Text style={{ fontSize: 26, fontWeight: '700', color: colors.text }}>kamlesh</Text>
</View>
<View
style={[
styles.goalBadge,
{ borderColor: colors.secondary, backgroundColor: colors.surface },
]}
>
<Text style={{ fontSize: 13, fontWeight: '700', color: colors.text }}>
{todayStats.goalPercent ?? 80}%
</Text>
<Text style={{ fontSize: 8, fontWeight: '700', color: colors.textMuted }}>GOAL</Text>
</View>
</View>
<View
style={[
styles.card,
styles.rowBetween,
{ backgroundColor: colors.surface, borderColor: colors.border },
]}
>
<View style={[styles.rowCenter, { flex: 1, gap: 10 }]}>
<View style={[styles.circle36, { backgroundColor: colors.surfaceSubtle }]}>
<SSDSIcon icon={Clock} size={17} color="textSecondary" />
</View>
<View>
<Text style={[styles.bold14, { color: colors.text }]}>{formatMinutes(todayStats.studyMinutes)}</Text>
<Text style={[styles.metaSmall, { color: colors.textMuted }]}>Studied today</Text>
</View>
</View>
<View style={{ width: 1, height: 32, backgroundColor: colors.border, marginHorizontal: 10 }} />
<View style={[styles.rowCenter, { flex: 1, gap: 10 }]}>
<View style={[styles.circle36, { backgroundColor: colors.accentLight }]}>
<SSDSIcon icon={Flame} size={17} color="accent" />
</View>
<View>
<Text style={[styles.bold14, { color: colors.text }]}>
{insights.streak} {insights.streak === 1 ? 'day' : 'days'}
</Text>
<Text style={[styles.metaSmall, { color: colors.textMuted }]}>Study streak</Text>
</View>
</View>
</View>
<Pressable
onPress={() => navigate('home')}
style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.primary }]}
>
<View style={styles.rowBetween}>
<View style={[styles.rowCenter, { gap: 12, flex: 1 }]}>
<View style={[styles.iconBox44, { backgroundColor: colors.primaryLight }]}>
<SSDSIcon icon={BookOpen} size={20} color="primary" />
</View>
<View style={{ flex: 1 }}>
<View style={[styles.rowCenter, { gap: 8 }]}>
<Text style={[styles.bold15, { color: colors.text }]}>Study Journal</Text>
<View style={[styles.pillSm, { backgroundColor: colors.secondaryLight }]}>
<Text style={{ fontSize: 10, fontWeight: '700', color: colors.secondary }}>NEW</Text>
</View>
</View>
<Text style={[styles.metaSmall, { color: colors.textMuted, marginTop: 2 }]}>
Plan → Study → Reflect → Improve
</Text>
</View>
</View>
<SSDSIcon icon={ChevronRight} size={18} color="textTertiary" />
</View>
<View style={[styles.rowBetween, { marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.border }]}>
<Text style={[styles.metaSmall, { color: colors.textMuted }]}>Today&apos;s Reflection:</Text>
<Text
style={{
fontSize: 12,
fontWeight: '700',
color:
todayDaily?.status === 'completed'
? colors.success
: todayDaily?.status === 'draft'
? colors.warning
: colors.primary,
}}
>
{todayDaily?.status === 'completed'
? 'Completed ✓'
: todayDaily?.status === 'draft'
? 'Draft Saved'
: 'Write Now →'}
</Text>
</View>
</Pressable>
<View style={styles.grid2}>
<Pressable
onPress={() => showToast('Planner has 4 of 5 tasks completed today')}
style={[styles.gridCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
>
<Text style={[styles.bold14, { color: colors.text }]}>+ Tasks (4/5)</Text>
<Text style={[styles.metaSmall, { color: colors.textMuted, marginTop: 4 }]}>1 pending today</Text>
</Pressable>
<Pressable
onPress={() => showToast('Focus Lock shield is ready')}
style={[styles.gridCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
>
<View style={[styles.rowCenter, { gap: 6 }]}>
<SSDSIcon icon={Lock} size={15} color="textSecondary" />
<Text style={[styles.bold14, { color: colors.text }]}>Focus Lock</Text>
</View>
<Text style={[styles.metaSmall, { color: colors.textMuted, marginTop: 4 }]}>OFF · Tap to shield</Text>
</Pressable>
<Pressable
onPress={() => initQuickForm()}
style={[styles.gridCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
>
<View style={[styles.rowCenter, { gap: 6 }]}>
<SSDSIcon icon={Zap} size={15} color="primary" />
<Text style={[styles.bold14, { color: colors.text }]}>Quick Reflect</Text>
</View>
<Text style={[styles.metaSmall, { color: colors.textMuted, marginTop: 4 }]}>Log a session</Text>
</Pressable>
<Pressable
onPress={() => navigate('settings')}
style={[styles.gridCard, { backgroundColor: colors.accentLight, borderColor: colors.accent }]}
>
<View style={[styles.rowCenter, { gap: 6 }]}>
<SSDSIcon icon={Clock} size={15} color="accent" />
<Text style={[styles.bold14, { color: colors.text }]}>Reminder</Text>
</View>
<Text style={[styles.metaSmall, { color: colors.textMuted, marginTop: 4 }]}>
{settings.dailyReminder ? `${settings.reminderTime} daily` : 'OFF'}
</Text>
</Pressable>
</View>
</View>
);
/* --------------------------------------------------------------------------
SCREEN 1: STUDY JOURNAL HOME
-------------------------------------------------------------------------- */
const renderHome = () => {
let statusLabel = 'Not Started';
let statusBg = colors.surfaceSubtle;
let statusText = colors.textMuted;
let ctaText = "Write Today's Reflection";
let todayMoodObj = null;
if (todayDaily) {
todayMoodObj = todayDaily.mood ? getMoodById(todayDaily.mood) : null;
if (todayDaily.status === 'completed') {
statusLabel = 'Completed';
statusBg = colors.successLight;
statusText = colors.success;
ctaText = "View Today's Reflection";
} else {
statusLabel = 'Draft';
statusBg = colors.warningLight;
statusText = colors.warning;
ctaText = 'Continue Draft';
}
}
const filteredEntries = entries
.filter((e) => {
if (homeFilter === 'daily' && e.type !== 'daily') return false;
if (homeFilter === 'quick' && e.type !== 'quick') return false;
if (homeFilter === 'favourites' && !e.favourite) return false;
if (searchQuery.trim()) {
const q = searchQuery.toLowerCase();
const hay = [
e.subject,
e.topic,
e.achievements,
e.learnings,
e.challenges,
e.diary,
e.note,
e.bestSubject,
...(e.methods || []),
...(e.emotions || []),
]
.join(' ')
.toLowerCase();
return hay.includes(q);
}
return true;
})
.sort((a, b) => b.date.localeCompare(a.date) || (b.updatedAt || '').localeCompare(a.updatedAt || ''));
const avgMoodObj = insights.avgMood ? getMoodById(Math.round(insights.avgMood)) : null;
return (
<View style={styles.screenPad}>
{/* Intro */}
<View>
<View style={[styles.philosophyBadge, { backgroundColor: colors.secondaryLight }]}>
<Text style={{ fontSize: 11, fontWeight: '600', color: colors.secondary }}>
Plan → Study → Reflect → Improve
</Text>
</View>
<Text style={[styles.pageTitle, { color: colors.text }]}>My Learning Journey</Text>
<Text style={[styles.bodySmall, { color: colors.textMuted, marginTop: 4 }]}>
Reflect on your day. Understand your progress. Become better every day.
</Text>
</View>
{/* A. Today's Reflection Card */}
<View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, gap: 12 }]}>
<View style={styles.rowBetween}>
<View>
<Text style={[styles.overline, { color: colors.textMuted }]}>TODAY&apos;S REFLECTION</Text>
<Text style={[styles.bold15, { color: colors.text, marginTop: 2 }]}>{formatReadableDate(todayKey)}</Text>
</View>
<View style={[styles.pillMd, { backgroundColor: statusBg }]}>
<Text style={{ fontSize: 11, fontWeight: '600', color: statusText }}>{statusLabel}</Text>
</View>
</View>
{todayMoodObj ? (
<View style={[styles.rowCenter, { backgroundColor: colors.surfaceSubtle, borderRadius: 12, padding: 10, gap: 10 }]}>
<Text style={{ fontSize: 22 }}>{todayMoodObj.emoji}</Text>
<Text style={{ fontSize: 12, color: colors.textMuted }}>
Today&apos;s mood: <Text style={{ fontWeight: '700', color: colors.text }}>{todayMoodObj.label}</Text>
</Text>
</View>
) : (
<Text style={[styles.bodySmall, { color: colors.textMuted }]}>
Take 2 quiet minutes to capture what went well, what challenged you, and your single focus for tomorrow.
</Text>
)}
<SSDSButton
onPress={() =>
todayDaily && todayDaily.status === 'completed'
? openDetail(todayDaily.id)
: initDailyForm(todayKey)
}
leadingIcon={Pencil}
fullWidth
>
{ctaText}
</SSDSButton>
</View>
{/* B. Today's Study Snapshot */}
<View style={{ gap: 10 }}>
<View style={styles.rowBetween}>
<Text style={[styles.sectionTitle, { color: colors.text }]}>Today&apos;s Study Snapshot</Text>
<Text style={[styles.metaSmall, { color: colors.textMuted }]}>Synced from Planner</Text>
</View>
<View style={styles.grid2}>
<View style={[styles.metricCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
<View style={[styles.iconBox36, { backgroundColor: colors.primaryLight }]}>
<SSDSIcon icon={Clock} size={17} color="primary" />
</View>
<View>
<Text style={[styles.bold15, { color: colors.text }]}>{formatMinutes(todayStats.studyMinutes)}</Text>
<Text style={[styles.metaSmall, { color: colors.textMuted }]}>Study Time</Text>
</View>
</View>
<View style={[styles.metricCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
<View style={[styles.iconBox36, { backgroundColor: colors.successLight }]}>
<SSDSIcon icon={Check} size={17} color="success" />
</View>
<View>
<Text style={[styles.bold15, { color: colors.text }]}>
{todayStats.completedTasks ?? 0}/{todayStats.plannedTasks ?? 0}
</Text>
<Text style={[styles.metaSmall, { color: colors.textMuted }]}>Tasks Done</Text>
</View>
</View>
<View style={[styles.metricCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
<View style={[styles.iconBox36, { backgroundColor: colors.secondaryLight }]}>
<SSDSIcon icon={Target} size={17} color="secondary" />
</View>
<View>
<Text style={[styles.bold15, { color: colors.text }]}>
{todayStats.focusSessions} ({todayStats.goalPercent ?? 80}%)
</Text>
<Text style={[styles.metaSmall, { color: colors.textMuted }]}>Focus & Goal</Text>
</View>
</View>
<View style={[styles.metricCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
<View style={[styles.iconBox36, { backgroundColor: colors.accentLight }]}>
<SSDSIcon icon={Flame} size={17} color="accent" />
</View>
<View>
<Text style={[styles.bold15, { color: colors.text }]}>
{insights.streak} {insights.streak === 1 ? 'Day' : 'Days'}
</Text>
<Text style={[styles.metaSmall, { color: colors.textMuted }]}>Journal Streak</Text>
</View>
</View>
</View>
</View>
{/* C. Quick Actions */}
<View style={{ gap: 10 }}>
<Text style={[styles.sectionTitle, { color: colors.text }]}>Quick Actions</Text>
<View style={styles.grid2}>
<Pressable
onPress={() => initQuickForm()}
style={[styles.gridCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
>
<View style={[styles.iconBox32, { backgroundColor: colors.secondaryLight, marginBottom: 8 }]}>
<SSDSIcon icon={Zap} size={17} color="secondary" />
</View>
<Text style={[styles.bold13, { color: colors.text }]}>Quick Reflection</Text>
<Text style={[styles.metaSmall, { color: colors.textMuted, marginTop: 2 }]}>After a session (~30s)</Text>
</Pressable>
<Pressable
onPress={() => initDailyForm(todayKey)}
style={[styles.gridCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
>
<View style={[styles.iconBox32, { backgroundColor: colors.primaryLight, marginBottom: 8 }]}>
<SSDSIcon icon={Pencil} size={17} color="primary" />
</View>
<Text style={[styles.bold13, { color: colors.text }]}>Daily Reflection</Text>
<Text style={[styles.metaSmall, { color: colors.textMuted, marginTop: 2 }]}>Guided evening diary</Text>
</Pressable>
<Pressable
onPress={() => navigate('calendar')}
style={[styles.gridCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
>
<View style={[styles.iconBox32, { backgroundColor: colors.accentLight, marginBottom: 8 }]}>
<SSDSIcon icon={Calendar} size={17} color="accent" />
</View>
<Text style={[styles.bold13, { color: colors.text }]}>View Calendar</Text>
<Text style={[styles.metaSmall, { color: colors.textMuted, marginTop: 2 }]}>Mood & past dates</Text>
</Pressable>
<Pressable
onPress={() => navigate('insights')}
style={[styles.gridCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
>
<View style={[styles.iconBox32, { backgroundColor: colors.successLight, marginBottom: 8 }]}>
<SSDSIcon icon={BarChart3} size={17} color="success" />
</View>
<Text style={[styles.bold13, { color: colors.text }]}>View Insights</Text>
<Text style={[styles.metaSmall, { color: colors.textMuted, marginTop: 2 }]}>Trends & patterns</Text>
</Pressable>
</View>
</View>
{/* E. Weekly Reflection Preview */}
<Pressable
onPress={() => navigate('insights')}
style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, gap: 12 }]}
>
<View style={styles.rowBetween}>
<View>
<Text style={[styles.sectionTitle, { color: colors.text }]}>Weekly Reflection Preview</Text>
<Text style={[styles.metaSmall, { color: colors.textMuted }]}>Last 7 days summary</Text>
</View>
<View style={[styles.rowCenter, { gap: 3 }]}>
<Text style={{ fontSize: 12, fontWeight: '700', color: colors.primary }}>Insights</Text>
<SSDSIcon icon={ChevronRight} size={14} color="primary" />
</View>
</View>
<View style={styles.grid4}>
{[
{ val: formatMinutes(insights.weekStudyMins), lbl: 'Study' },
{ val: String(insights.weekGoalsHit), lbl: 'Goals Hit' },
{ val: avgMoodObj ? avgMoodObj.emoji : '—', lbl: 'Avg Mood' },
{ val: String(insights.weekEntryCount), lbl: 'Entries' },
].map((item) => (
<View key={item.lbl} style={[styles.miniStat, { backgroundColor: colors.surfaceSubtle }]}>
<Text style={[styles.bold13, { color: colors.text }]}>{item.val}</Text>
<Text style={{ fontSize: 10, color: colors.textMuted, marginTop: 2 }}>{item.lbl}</Text>
</View>
))}
</View>
</Pressable>
{/* D. Recent Journal Entries */}
<View style={{ gap: 10 }}>
<View style={styles.rowBetween}>
<Text style={[styles.sectionTitle, { color: colors.text }]}>Recent Journal Entries</Text>
<Text style={[styles.metaSmall, { color: colors.textMuted }]}>
{filteredEntries.length} {filteredEntries.length === 1 ? 'entry' : 'entries'}
</Text>
</View>
<View style={[styles.searchInputWrap, { backgroundColor: colors.surface, borderColor: colors.border }]}>
<SSDSIcon icon={Search} size={17} color="textTertiary" />
<TextInput
value={searchQuery}
onChangeText={setSearchQuery}
placeholder="Search subjects, notes, methods..."
placeholderTextColor={colors.textMuted}
style={[styles.searchInput, { color: colors.text }]}
/>
</View>
<ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
{(
[
{ id: 'all', label: 'All' },
{ id: 'daily', label: 'Daily' },
{ id: 'quick', label: 'Quick' },
{ id: 'favourites', label: 'Favourites' },
] as { id: HomeFilter; label: string }[]
).map((f) => {
const active = homeFilter === f.id;
return (
<SSDSButton
key={f.id}
onPress={() => setHomeFilter(f.id)}
variant={active ? 'secondary' : 'outline'}
size="small"
>
{f.label}
</SSDSButton>
);
})}
</ScrollView>
{filteredEntries.length === 0 ? (
<View
style={[
styles.emptyBox,
{ backgroundColor: colors.surface, borderColor: colors.border },
]}
>
<SSDSIcon icon={BookOpen} size={30} color="textTertiary" />
<Text style={[styles.bold14, { color: colors.text }]}>No matching reflections yet</Text>
<Text style={[styles.bodySmall, { color: colors.textMuted, textAlign: 'center', marginTop: 4 }]}>
Start with a 30-second Quick Reflection or write your Daily Study Journal.
</Text>
<SSDSButton
onPress={() => initDailyForm(todayKey)}
variant="secondary"
size="small"
leadingIcon={Pencil}
style={{ marginTop: 14 }}
>
Write First Entry
</SSDSButton>
</View>
) : (
<View style={{ gap: 10 }}>{filteredEntries.map(renderEntryCard)}</View>
)}
</View>
</View>
);
};
/* --------------------------------------------------------------------------
SCREEN 2: QUICK STUDY REFLECTION
-------------------------------------------------------------------------- */
const renderQuickReflection = () => {
if (!quickForm) return null;
const toggleQuickArr = (key: 'methods' | 'quickAchievements', item: string) => {
setQuickForm((prev) => {
if (!prev) return prev;
const exists = prev[key].includes(item);
return {
...prev,
[key]: exists ? prev[key].filter((x) => x !== item) : [...prev[key], item],
};
});
};
return (
<View style={styles.screenPad}>
<View
style={[
styles.banner,
{ backgroundColor: colors.secondaryLight, borderColor: colors.secondary },
]}
>
<View style={[styles.iconBox36, { backgroundColor: colors.secondary }]}>
<SSDSIcon icon={Zap} size={17} color="textInverse" />
</View>
<View style={{ flex: 1 }}>
<Text style={[styles.bold13, { color: colors.text }]}>Post-Session Check-in</Text>
<Text style={[styles.metaSmall, { color: colors.textMuted }]}>
Capture what you just studied while it&apos;s fresh.
</Text>
</View>
</View>
{/* 1. Focus Level */}
<View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, gap: 10 }]}>
<Text style={[styles.sectionTitle, { color: colors.text }]}>1. How was your focus?</Text>
<View style={styles.grid2}>
{QUICK_FOCUS_LEVELS.map((lvl) => {
const selected = quickForm.focusLevel === lvl;
return (
<Pressable
key={lvl}
onPress={() => setQuickForm({ ...quickForm, focusLevel: lvl })}
style={[
styles.selectBtn,
{
backgroundColor: selected ? colors.primary : colors.surfaceSubtle,
borderColor: selected ? colors.primary : colors.border,
},
]}
>
<Text style={{ fontSize: 12, fontWeight: '600', color: selected ? colors.white : colors.text }}>
{lvl}
</Text>
</Pressable>
);
})}
</View>
</View>
{/* 2. Subject & Topic */}
<View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, gap: 10 }]}>
<Text style={[styles.sectionTitle, { color: colors.text }]}>2. What did you study?</Text>
<View style={styles.wrapRow}>
{QUICK_SUBJECTS.map((sub) => {
const active = quickForm.subject === sub;
return (
<Pressable
key={sub}
onPress={() => setQuickForm({ ...quickForm, subject: sub })}
style={[
styles.chipSm,
{
backgroundColor: active ? colors.primaryLight : colors.surfaceSubtle,
borderColor: active ? colors.primary : colors.border,
},
]}
>
<Text style={{ fontSize: 11, fontWeight: active ? '700' : '500', color: active ? colors.primary : colors.textMuted }}>
{sub}
</Text>
</Pressable>
);
})}
</View>
<TextInput
value={quickForm.subject}
onChangeText={(v) => setQuickForm({ ...quickForm, subject: v })}
placeholder="Subject (e.g., Indian Polity, Physics)"
placeholderTextColor={colors.textMuted}
style={[styles.input, { backgroundColor: colors.surfaceSubtle, borderColor: colors.border, color: colors.text }]}
/>
<TextInput
value={quickForm.topic}
onChangeText={(v) => setQuickForm({ ...quickForm, topic: v })}
placeholder="Topic (e.g., Fundamental Rights, Thermodynamics)"
placeholderTextColor={colors.textMuted}
style={[styles.input, { backgroundColor: colors.surfaceSubtle, borderColor: colors.border, color: colors.text }]}
/>
</View>
{/* 3. Study Method */}
<View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, gap: 10 }]}>
<Text style={[styles.sectionTitle, { color: colors.text }]}>3. What study method did you use?</Text>
<View style={styles.wrapRow}>
{QUICK_METHODS.map((m) => {
const active = quickForm.methods.includes(m);
return (
<Pressable
key={m}
onPress={() => toggleQuickArr('methods', m)}
style={[
styles.chipMd,
{
backgroundColor: active ? colors.primary : colors.surfaceSubtle,
borderColor: active ? colors.primary : colors.border,
},
]}
>
<Text style={{ fontSize: 12, fontWeight: '500', color: active ? colors.white : colors.text }}>
{m}
</Text>
</Pressable>
);
})}
</View>
</View>
{/* 4. Achieved */}
<View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, gap: 10 }]}>
<Text style={[styles.sectionTitle, { color: colors.text }]}>4. What did you achieve?</Text>
<View style={styles.wrapRow}>
{QUICK_ACHIEVEMENTS.map((a) => {
const active = quickForm.quickAchievements.includes(a);
return (
<Pressable
key={a}
onPress={() => toggleQuickArr('quickAchievements', a)}
style={[
styles.chipMd,
{
backgroundColor: active ? colors.secondary : colors.surfaceSubtle,
borderColor: active ? colors.secondary : colors.border,
},
]}
>
<Text style={{ fontSize: 12, fontWeight: '500', color: active ? colors.white : colors.text }}>
{a}
</Text>
</Pressable>
);
})}
</View>
</View>
{/* 5. Optional Note */}
<View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, gap: 8 }]}>
<Text style={[styles.sectionTitle, { color: colors.text }]}>
5. Short Note <Text style={{ fontWeight: '400', color: colors.textMuted, fontSize: 12 }}>(Optional)</Text>
</Text>
<TextInput
value={quickForm.note}
onChangeText={(v) => setQuickForm({ ...quickForm, note: v })}
placeholder="Any quick takeaway, doubt to revisit, or win from this session..."
placeholderTextColor={colors.textMuted}
multiline
numberOfLines={3}
textAlignVertical="top"
style={[
styles.textarea,
{ backgroundColor: colors.surfaceSubtle, borderColor: colors.border, color: colors.text, minHeight: 80 },
]}
/>
</View>
{/* Actions */}
<View style={[styles.rowCenter, { gap: 10, paddingBottom: 24 }]}>
<SSDSButton
onPress={() => navigate('home')}
variant="outline"
style={{ flex: 1 }}
>
Cancel
</SSDSButton>
<SSDSButton
onPress={saveQuickReflection}
style={{ flex: 2 }}
>
Save Reflection
</SSDSButton>
</View>
</View>
);
};
/* --------------------------------------------------------------------------
SCREEN 3: DAILY STUDY REFLECTION (Sections A - H)
-------------------------------------------------------------------------- */
const renderDailyReflection = () => {
if (!dailyForm) return null;
const prog = computeDailyProgress(dailyForm);
const toggleArr = (key: 'emotions' | 'methods' | 'improvements', item: string) => {
updateDailyForm((prev) => {
const exists = prev[key].includes(item);
return {
...prev,
[key]: exists ? prev[key].filter((x) => x !== item) : [...prev[key], item],
};
});
};
const sections: { id: DailySectionId; title: string; done: boolean }[] = [
{ id: 'A', title: 'How was your day?', done: !!dailyForm.mood },
{ id: 'B', title: "Today's Study Summary", done: !!dailyForm.goalAchievement },
{ id: 'C', title: 'How did you study?', done: dailyForm.methods.length > 0 },
{ id: 'D', title: 'What went well today?', done: dailyForm.achievements.trim().length > 0 },
{ id: 'E', title: 'What challenges did you face?', done: dailyForm.challenges.trim().length > 0 },
{ id: 'F', title: 'What did you learn today?', done: dailyForm.learnings.trim().length > 0 },
{
id: 'G',
title: 'How can tomorrow be better?',
done: dailyForm.improvements.length > 0 || dailyForm.tomorrowPriority.trim().length > 0,
},
{ id: 'H', title: 'Your Personal Diary', done: dailyForm.diary.trim().length > 0 },
];
const renderSectionBody = (id: DailySectionId) => {
if (dailyOpenSection !== id) return null;
switch (id) {
case 'A':
return (
<View style={{ marginTop: 14, gap: 16 }}>
<View style={styles.moodRow}>
{MOODS.map((m) => {
const active = dailyForm.mood === m.id;
return (
<Pressable
key={m.id}
onPress={() => updateDailyForm((p) => ({ ...p, mood: m.id }))}
style={[
styles.moodCard,
{
backgroundColor: active ? colors.primaryLight : colors.surfaceSubtle,
borderColor: active ? colors.primary : colors.border,
},
]}
>
<Text style={{ fontSize: 22 }}>{m.emoji}</Text>
<Text
numberOfLines={1}
style={{
fontSize: 10,
fontWeight: '600',
marginTop: 4,
color: active ? colors.primary : colors.textMuted,
}}
>
{m.label}
</Text>
</Pressable>
);
})}
</View>
<View style={{ gap: 8 }}>
<Text style={[styles.bold12, { color: colors.text }]}>
Emotion tags <Text style={{ fontWeight: '400', color: colors.textMuted }}>(Optional)</Text>
</Text>
<View style={styles.wrapRow}>
{EMOTION_TAGS.map((tag) => {
const active = dailyForm.emotions.includes(tag);
return (
<Pressable
key={tag}
onPress={() => toggleArr('emotions', tag)}
style={[
styles.chipPill,
{
backgroundColor: active ? colors.secondary : colors.surfaceSubtle,
borderColor: active ? colors.secondary : colors.border,
},
]}
>
<Text style={{ fontSize: 12, fontWeight: '500', color: active ? colors.white : colors.textMuted }}>
{tag}
</Text>
</Pressable>
);
})}
</View>
</View>
<View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12, gap: 10 }}>
<Text style={[styles.bold12, { color: colors.text }]}>
Quick Check-in Ratings{' '}
<Text style={{ fontWeight: '400', color: colors.textMuted }}>(Optional, 1–5)</Text>
</Text>
{(
[
{ key: 'energy', label: 'Energy Level' },
{ key: 'concentration', label: 'Concentration' },
{ key: 'satisfaction', label: 'Study Satisfaction' },
] as { key: keyof DailyRatings; label: string }[]
).map((r) => (
<View key={r.key} style={styles.rowBetween}>
<Text style={{ fontSize: 12, color: colors.textMuted }}>{r.label}</Text>
<View style={[styles.rowCenter, { gap: 6 }]}>
{[1, 2, 3, 4, 5].map((num) => {
const active = dailyForm.ratings[r.key] === num;
return (
<Pressable
key={num}
onPress={() =>
updateDailyForm((p) => ({
...p,
ratings: {
...p.ratings,
[r.key]: p.ratings[r.key] === num ? 0 : num,
},
}))
}
style={[
styles.ratingBtn,
{
backgroundColor: active ? colors.primary : colors.surfaceSubtle,
borderColor: active ? colors.primary : colors.border,
},
]}
>
<Text style={{ fontSize: 12, fontWeight: '600', color: active ? colors.white : colors.textMuted }}>
{num}
</Text>
</Pressable>
);
})}
</View>
</View>
))}
</View>
</View>
);
case 'B':
return (
<View style={{ marginTop: 14, gap: 14 }}>
<View style={[styles.subCard, { backgroundColor: colors.surfaceSubtle, borderColor: colors.border }]}>
<View style={[styles.rowBetween, { marginBottom: 8 }]}>
<Text style={{ fontSize: 10, fontWeight: '700', color: colors.secondary }}>
AUTO-SYNCED FROM STUDY SAKHA
</Text>
<Text style={{ fontSize: 10, color: colors.textMuted }}>Read-only</Text>
</View>
<View style={styles.grid3}>
<View style={[styles.miniStat, { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }]}>
<Text style={[styles.bold13, { color: colors.text }]}>
{dailyForm.studySummary.completedTasks ?? 0}/{dailyForm.studySummary.plannedTasks ?? 0}
</Text>
<Text style={{ fontSize: 10, color: colors.textMuted }}>Tasks Done</Text>
</View>
<View style={[styles.miniStat, { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }]}>
<Text style={[styles.bold13, { color: colors.text }]}>
{formatMinutes(dailyForm.studySummary.studyMinutes)}
</Text>
<Text style={{ fontSize: 10, color: colors.textMuted }}>Study Time</Text>
</View>
<View style={[styles.miniStat, { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }]}>
<Text style={[styles.bold13, { color: colors.text }]}>{dailyForm.studySummary.focusSessions}</Text>
<Text style={{ fontSize: 10, color: colors.textMuted }}>Focus Blocks</Text>
</View>
</View>
<Text style={{ fontSize: 11, color: colors.textMuted, textAlign: 'center', marginTop: 8 }}>
Planned: {dailyForm.studySummary.plannedTasks ?? 0} · Completed:{' '}
{dailyForm.studySummary.completedTasks ?? 0} · Pending: {dailyForm.studySummary.pendingTasks ?? 0}
</Text>
</View>
<View style={{ gap: 6 }}>
<Text style={[styles.bold12, { color: colors.text, marginBottom: 2 }]}>
Did you achieve your study goal today?
</Text>
{GOAL_OPTIONS.map((opt) => {
const active = dailyForm.goalAchievement === opt;
return (
<Pressable
key={opt}
onPress={() => updateDailyForm((p) => ({ ...p, goalAchievement: opt }))}
style={[
styles.radioRow,
{
backgroundColor: active ? colors.primaryLight : colors.surface,
borderColor: active ? colors.primary : colors.border,
},
]}
>
<Text style={{ fontSize: 12, fontWeight: active ? '700' : '500', color: active ? colors.primary : colors.text }}>
{opt}
</Text>
<View
style={[
styles.radioDot,
{
borderColor: active ? colors.primary : colors.border,
backgroundColor: active ? colors.primary : 'transparent',
},
]}
>
{active && <SSDSIcon icon={Check} size={11} color="textInverse" />}
</View>
</Pressable>
);
})}
</View>
</View>
);
case 'C':
return (
<View style={{ marginTop: 14, gap: 12 }}>
<View style={styles.wrapRow}>
{DAILY_METHODS.map((m) => {
const active = dailyForm.methods.includes(m);
return (
<Pressable
key={m}
onPress={() => toggleArr('methods', m)}
style={[
styles.chipMd,
{
backgroundColor: active ? colors.primary : colors.surfaceSubtle,
borderColor: active ? colors.primary : colors.border,
},
]}
>
<Text style={{ fontSize: 12, fontWeight: '500', color: active ? colors.white : colors.textMuted }}>
{m}
</Text>
</Pressable>
);
})}
</View>
<View style={{ gap: 8 }}>
<Text style={[styles.metaSmall, { color: colors.textMuted }]}>Which study method worked best today?</Text>
<TextInput
value={dailyForm.bestMethod}
onChangeText={(v) => updateDailyForm((p) => ({ ...p, bestMethod: v }))}
placeholder="e.g., Active Recall, PYQ Practice"
placeholderTextColor={colors.textMuted}
style={[styles.input, { backgroundColor: colors.surfaceSubtle, borderColor: colors.border, color: colors.text }]}
/>
<Text style={[styles.metaSmall, { color: colors.textMuted }]}>Which subject did you understand best?</Text>
<TextInput
value={dailyForm.bestSubject}
onChangeText={(v) => updateDailyForm((p) => ({ ...p, bestSubject: v }))}
placeholder="e.g., Indian Polity, Organic Chemistry"
placeholderTextColor={colors.textMuted}
style={[styles.input, { backgroundColor: colors.surfaceSubtle, borderColor: colors.border, color: colors.text }]}
/>
<Text style={[styles.metaSmall, { color: colors.textMuted }]}>Which topic needs more revision?</Text>
<TextInput
value={dailyForm.revisionTopic}
onChangeText={(v) => updateDailyForm((p) => ({ ...p, revisionTopic: v }))}
placeholder="e.g., Monetary Policy, Rotational Motion"
placeholderTextColor={colors.textMuted}
style={[styles.input, { backgroundColor: colors.surfaceSubtle, borderColor: colors.border, color: colors.text }]}
/>
</View>
</View>
);
case 'D':
return (
<View style={{ marginTop: 12 }}>
<TextInput
value={dailyForm.achievements}
onChangeText={(v) => updateDailyForm((p) => ({ ...p, achievements: v }))}
placeholder="Write about your achievements, completed topics or something you are proud of..."
placeholderTextColor={colors.textMuted}
multiline
numberOfLines={4}
textAlignVertical="top"
style={[styles.textarea, { backgroundColor: colors.surfaceSubtle, borderColor: colors.border, color: colors.text, minHeight: 96 }]}
/>
</View>
);
case 'E':
return (
<View style={{ marginTop: 12 }}>
<TextInput
value={dailyForm.challenges}
onChangeText={(v) => updateDailyForm((p) => ({ ...p, challenges: v }))}
placeholder="What distracted you? What was difficult? What prevented you from achieving your goals?"
placeholderTextColor={colors.textMuted}
multiline
numberOfLines={4}
textAlignVertical="top"
style={[styles.textarea, { backgroundColor: colors.surfaceSubtle, borderColor: colors.border, color: colors.text, minHeight: 96 }]}
/>
</View>
);
case 'F':
return (
<View style={{ marginTop: 12, gap: 6 }}>
<Text style={[styles.metaSmall, { color: colors.textMuted }]}>
New concepts, important discoveries, mistakes corrected, or lessons learned.
</Text>
<TextInput
value={dailyForm.learnings}
onChangeText={(v) => updateDailyForm((p) => ({ ...p, learnings: v }))}
placeholder="Today I realized that..."
placeholderTextColor={colors.textMuted}
multiline
numberOfLines={4}
textAlignVertical="top"
style={[styles.textarea, { backgroundColor: colors.surfaceSubtle, borderColor: colors.border, color: colors.text, minHeight: 96 }]}
/>
</View>
);
case 'G':
return (
<View style={{ marginTop: 12, gap: 12 }}>
<View style={styles.wrapRow}>
{TOMORROW_SUGGESTIONS.map((s) => {
const active = dailyForm.improvements.includes(s);
return (
<Pressable
key={s}
onPress={() => toggleArr('improvements', s)}
style={[
styles.chipMd,
{
backgroundColor: active ? colors.accent : colors.surfaceSubtle,
borderColor: active ? colors.accent : colors.border,
},
]}
>
<Text style={{ fontSize: 12, fontWeight: '500', color: active ? colors.white : colors.textMuted }}>
{s}
</Text>
</Pressable>
);
})}
</View>
<View style={{ gap: 6 }}>
<Text style={[styles.bold12, { color: colors.text }]}>Tomorrow&apos;s One Priority</Text>
<TextInput
value={dailyForm.tomorrowPriority}
onChangeText={(v) => updateDailyForm((p) => ({ ...p, tomorrowPriority: v }))}
placeholder="The single most important thing to accomplish tomorrow..."
placeholderTextColor={colors.textMuted}
style={[styles.input, { backgroundColor: colors.accentLight, borderColor: colors.accent, color: colors.text }]}
/>
</View>
</View>
);
case 'H':
return (
<View style={{ marginTop: 12, gap: 10 }}>
<View style={styles.rowBetween}>
<Text style={[styles.metaSmall, { color: colors.textMuted, flex: 1 }]}>
Write anything you want. This space is completely yours.
</Text>
<SSDSButton variant="text" size="small" leadingIcon={Eye} onPress={() => setDiaryFullscreen(true)}>
Focus View
</SSDSButton>
</View>
<TextInput
value={dailyForm.diary}
onChangeText={(v) => updateDailyForm((p) => ({ ...p, diary: v }))}
placeholder="How are you feeling? What happened today? What is on your mind? Write freely without any restrictions..."
placeholderTextColor={colors.textMuted}
multiline
numberOfLines={7}
textAlignVertical="top"
style={[styles.textarea, { backgroundColor: colors.surfaceSubtle, borderColor: colors.border, color: colors.text, minHeight: 150 }]}
/>
<View style={styles.rowBetween}>
<View style={[styles.rowCenter, { gap: 4 }]}>
<SSDSIcon icon={Lock} size={13} color="textTertiary" />
<Text style={[styles.metaSmall, { color: colors.textMuted }]}>Private & local</Text>
</View>
<Text style={[styles.metaSmall, { color: colors.textMuted }]}>{dailyForm.diary.length} characters</Text>
</View>
</View>
);
}
};
return (
<View style={styles.screenPad}>
{/* Progress Card */}
<View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, gap: 8 }]}>
<View style={styles.rowBetween}>
<Text style={[styles.bold12, { color: colors.text }]}>Reflection Progress</Text>
<Text style={{ fontSize: 11, fontWeight: '600', color: colors.secondary }}>{dailyAutoSaveStatus}</Text>
</View>
<View style={[styles.progressTrack, { backgroundColor: colors.surfaceSubtle }]}>
<View style={[styles.progressFill, { backgroundColor: colors.primary, width: `${Math.max(8, prog.pct)}%` }]} />
</View>
<View style={styles.rowBetween}>
<Text style={[styles.metaSmall, { color: colors.textMuted }]}>
{prog.filled} of {prog.total} sections filled · All sections optional
</Text>
<Text style={{ fontSize: 11, fontWeight: '700', color: colors.primary }}>{prog.pct}%</Text>
</View>
</View>
{/* Accordion A-H */}
{sections.map((sec, idx) => {
const isOpen = dailyOpenSection === sec.id;
const nextSec = sections[idx + 1];
return (
<View
key={sec.id}
style={[
styles.card,
{
backgroundColor: colors.surface,
borderColor: isOpen ? colors.primary : colors.border,
},
]}
>
<Pressable
onPress={() => setDailyOpenSection(isOpen ? null : sec.id)}
style={styles.rowBetween}
>
<View style={[styles.rowCenter, { gap: 10, flex: 1 }]}>
<View
style={[
styles.stepBadge,
{
backgroundColor: sec.done
? colors.successLight
: isOpen
? colors.primary
: colors.surfaceSubtle,
},
]}
>
{sec.done ? (
<SSDSIcon icon={Check} size={13} color="success" />
) : (
<Text
style={{
fontSize: 11,
fontWeight: '700',
color: isOpen ? colors.white : colors.textMuted,
}}
>
{sec.id}
</Text>
)}
</View>
<Text style={[styles.bold13, { color: colors.text }]}>{sec.title}</Text>
</View>
<SSDSIcon icon={isOpen ? ChevronUp : ChevronDown} size={16} color="textTertiary" />
</Pressable>
{renderSectionBody(sec.id)}
{isOpen && nextSec && (
<View style={{ marginTop: 14, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.border, alignItems: 'flex-end' }}>
<Pressable onPress={() => setDailyOpenSection(nextSec.id)}>
<View style={[styles.rowCenter, { gap: 3 }]}>
<Text style={{ fontSize: 12, fontWeight: '700', color: colors.primary }}>Next: {nextSec.title}</Text>
<SSDSIcon icon={ChevronRight} size={14} color="primary" />
</View>
</Pressable>
</View>
)}
</View>
);
})}
{/* Final Actions */}
<View style={[styles.rowCenter, { gap: 10, paddingBottom: 28 }]}>
<SSDSButton
onPress={() => saveDailyReflection('draft')}
variant="outline"
style={{ flex: 1 }}
>
Save as Draft
</SSDSButton>
<SSDSButton
onPress={() => saveDailyReflection('completed')}
style={{ flex: 1.6 }}
>
Complete Reflection
</SSDSButton>
</View>
{/* Distraction-Free Fullscreen Personal Diary Modal */}
<Modal visible={diaryFullscreen} animationType="slide" onRequestClose={() => setDiaryFullscreen(false)}>
<SafeAreaView style={{ flex: 1, backgroundColor: colors.surface }}>
<KeyboardAvoidingView
style={{ flex: 1, padding: 18 }}
behavior={Platform.OS === 'ios' ? 'padding' : undefined}
>
<ResponsiveContainer variant="reading" padded={false} style={{ flex: 1 }} contentStyle={{ flex: 1 }}>
<View style={[styles.rowBetween, { paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: colors.border }]}>
<View>
<Text style={[styles.bold15, { color: colors.text }]}>Your Personal Diary</Text>
<Text style={[styles.metaSmall, { color: colors.textMuted }]}>Distraction-free writing · Auto-saved</Text>
</View>
<SSDSButton
onPress={() => setDiaryFullscreen(false)}
size="small"
>
Done
</SSDSButton>
</View>
<TextInput
value={dailyForm.diary}
onChangeText={(v) => updateDailyForm((p) => ({ ...p, diary: v }))}
placeholder="Write freely without any restrictions..."
placeholderTextColor={colors.textMuted}
multiline
autoFocus
textAlignVertical="top"
style={{ flex: 1, fontSize: 15, lineHeight: 23, color: colors.text, paddingVertical: 14 }}
/>
<View style={[styles.rowBetween, { paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.border }]}>
<View style={[styles.rowCenter, { gap: 4 }]}>
<SSDSIcon icon={Lock} size={13} color="textTertiary" />
<Text style={[styles.metaSmall, { color: colors.textMuted }]}>Private</Text>
</View>
<Text style={[styles.metaSmall, { color: colors.textMuted }]}>{dailyForm.diary.length} characters</Text>
</View>
</ResponsiveContainer>
</KeyboardAvoidingView>
</SafeAreaView>
</Modal>
</View>
);
};
/* --------------------------------------------------------------------------
CONFIRMATION SCREEN
-------------------------------------------------------------------------- */
const renderConfirmation = () => (
<View style={[styles.screenPad, { alignItems: 'center', justifyContent: 'center', paddingTop: 48 }]}>
<View style={[styles.confirmCircle, { backgroundColor: colors.successLight }]}>
<SSDSIcon icon={Check} size={34} color="success" />
</View>
<Text style={[styles.pageTitle, { color: colors.text, textAlign: 'center', marginTop: 16 }]}>
Another day, another step forward.
</Text>
<Text style={[styles.bodySmall, { color: colors.textMuted, textAlign: 'center', marginTop: 6, maxWidth: 270 }]}>
Your journey matters more than perfection.
</Text>
<View
style={[
styles.card,
styles.rowCenter,
{ backgroundColor: colors.surface, borderColor: colors.border, marginTop: 24, gap: 12, paddingHorizontal: 18 },
]}
>
<View style={[styles.iconBox36, { backgroundColor: colors.accentLight }]}>
<SSDSIcon icon={Flame} size={17} color="accent" />
</View>
<View>
<Text style={[styles.bold14, { color: colors.text }]}>
{insights.streak} {insights.streak === 1 ? 'Day' : 'Days'} Reflection Streak
</Text>
<Text style={[styles.metaSmall, { color: colors.textMuted }]}>Saved privately on your device</Text>
</View>
</View>
<View style={{ width: '100%', maxWidth: 300, gap: 10, marginTop: 28 }}>
{lastSavedEntryId && (
<SSDSButton
onPress={() => openDetail(lastSavedEntryId)}
fullWidth
leadingIcon={Eye}
>
View Saved Entry
</SSDSButton>
)}
<SSDSButton
onPress={() => navigate('home')}
variant="outline"
fullWidth
>
Back to Study Journal
</SSDSButton>
</View>
</View>
);
/* --------------------------------------------------------------------------
SCREEN 4: JOURNAL DETAIL
-------------------------------------------------------------------------- */
const renderDetail = () => {
const entry = entries.find((e) => e.id === selectedEntryId);
if (!entry) {
return (
<View style={[styles.screenPad, { alignItems: 'center', paddingTop: 40 }]}>
<Text style={{ color: colors.textMuted }}>Entry not found.</Text>
<SSDSButton onPress={() => navigate('home')} size="small" style={{ marginTop: 12 }}>
Go Home
</SSDSButton>
</View>
);
}
const isDaily = entry.type === 'daily';
const moodObj = entry.mood ? getMoodById(entry.mood) : null;
return (
<View style={styles.screenPad}>
<View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, gap: 12 }]}>
<View style={[styles.rowCenter, { gap: 12 }]}>
<View style={[styles.iconBox48, { backgroundColor: moodObj ? moodColors(moodObj.id).bg : colors.surfaceSubtle }]}>
{moodObj ? (
<Text style={{ fontSize: 24 }}>{moodObj.emoji}</Text>
) : (
<SSDSIcon icon={isDaily ? BookOpen : Zap} size={22} color="textSecondary" />
)}
</View>
<View style={{ flex: 1 }}>
<Text style={[styles.bold15, { color: colors.text }]}>{formatReadableDate(entry.date)}</Text>
<View style={[styles.rowCenter, { gap: 8, marginTop: 4 }]}>
<Text style={[styles.metaSmall, { color: colors.textMuted }]}>
{moodObj ? moodObj.label : entry.focusLevel ? `Focus: ${entry.focusLevel}` : 'Reflection'}
</Text>
<View
style={[
styles.pillSm,
{ backgroundColor: entry.status === 'draft' ? colors.warningLight : colors.successLight },
]}
>
<Text
style={{
fontSize: 10,
fontWeight: '700',
color: entry.status === 'draft' ? colors.warning : colors.success,
}}
>
{entry.status === 'draft' ? 'Draft' : isDaily ? 'Daily Reflection' : 'Quick Reflection'}
</Text>
</View>
</View>
</View>
</View>
{!!entry.emotions?.length && (
<View style={[styles.wrapRow, { paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.border }]}>
{entry.emotions.map((em) => (
<View key={em} style={[styles.pillMd, { backgroundColor: colors.secondaryLight }]}>
<Text style={{ fontSize: 11, fontWeight: '600', color: colors.secondary }}>{em}</Text>
</View>
))}
</View>
)}
{isDaily && entry.ratings && (entry.ratings.energy || entry.ratings.concentration || entry.ratings.satisfaction) ? (
<View style={[styles.grid3, { paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.border }]}>
<View style={[styles.miniStat, { backgroundColor: colors.surfaceSubtle }]}>
<Text style={[styles.bold13, { color: colors.text }]}>{entry.ratings.energy || '—'}/5</Text>
<Text style={{ fontSize: 10, color: colors.textMuted }}>Energy</Text>
</View>
<View style={[styles.miniStat, { backgroundColor: colors.surfaceSubtle }]}>
<Text style={[styles.bold13, { color: colors.text }]}>{entry.ratings.concentration || '—'}/5</Text>
<Text style={{ fontSize: 10, color: colors.textMuted }}>Focus</Text>
</View>
<View style={[styles.miniStat, { backgroundColor: colors.surfaceSubtle }]}>
<Text style={[styles.bold13, { color: colors.text }]}>{entry.ratings.satisfaction || '—'}/5</Text>
<Text style={{ fontSize: 10, color: colors.textMuted }}>Satisfaction</Text>
</View>
</View>
) : null}
</View>
{isDaily ? (
<>
{entry.studySummary && (
<View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, gap: 10 }]}>
<Text style={[styles.overline, { color: colors.textMuted }]}>STUDY SUMMARY</Text>
<View style={styles.grid3}>
<View style={[styles.miniStat, { backgroundColor: colors.surfaceSubtle }]}>
<Text style={[styles.bold14, { color: colors.text }]}>
{formatMinutes(entry.studySummary.studyMinutes)}
</Text>
<Text style={{ fontSize: 10, color: colors.textMuted }}>Study Time</Text>
</View>
<View style={[styles.miniStat, { backgroundColor: colors.surfaceSubtle }]}>
<Text style={[styles.bold14, { color: colors.text }]}>
{entry.studySummary.completedTasks ?? 0}/{entry.studySummary.plannedTasks ?? 0}
</Text>
<Text style={{ fontSize: 10, color: colors.textMuted }}>Tasks</Text>
</View>
<View style={[styles.miniStat, { backgroundColor: colors.surfaceSubtle }]}>
<Text style={[styles.bold14, { color: colors.text }]}>{entry.studySummary.focusSessions}</Text>
<Text style={{ fontSize: 10, color: colors.textMuted }}>Sessions</Text>
</View>
</View>
{!!entry.goalAchievement && (
<Text style={{ fontSize: 12, color: colors.textMuted }}>
Goal Status: <Text style={{ fontWeight: '700', color: colors.text }}>{entry.goalAchievement}</Text>
</Text>
)}
</View>
)}
{(entry.methods?.length || entry.bestMethod || entry.bestSubject || entry.revisionTopic) ? (
<View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, gap: 8 }]}>
<Text style={[styles.overline, { color: colors.textMuted }]}>STUDY METHODS</Text>
{!!entry.methods?.length && (
<View style={styles.wrapRow}>
{entry.methods.map((m) => (
<View key={m} style={[styles.pillMd, { backgroundColor: colors.primaryLight }]}>
<Text style={{ fontSize: 11, fontWeight: '600', color: colors.primary }}>{m}</Text>
</View>
))}
</View>
)}
{!!entry.bestMethod && (
<Text style={{ fontSize: 12, color: colors.textMuted }}>
Worked best: <Text style={{ color: colors.text, fontWeight: '600' }}>{entry.bestMethod}</Text>
</Text>
)}
{!!entry.bestSubject && (
<Text style={{ fontSize: 12, color: colors.textMuted }}>
Best understood: <Text style={{ color: colors.text, fontWeight: '600' }}>{entry.bestSubject}</Text>
</Text>
)}
{!!entry.revisionTopic && (
<Text style={{ fontSize: 12, color: colors.textMuted }}>
Needs revision: <Text style={{ color: colors.text, fontWeight: '600' }}>{entry.revisionTopic}</Text>
</Text>
)}
</View>
) : null}
{!!entry.achievements && (
<View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, gap: 6 }]}>
<Text style={[styles.overline, { color: colors.textMuted }]}>ACHIEVEMENTS</Text>
<Text style={[styles.bodySmall, { color: colors.text }]}>{entry.achievements}</Text>
</View>
)}
{!!entry.challenges && (
<View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, gap: 6 }]}>
<Text style={[styles.overline, { color: colors.textMuted }]}>CHALLENGES FACED</Text>
<Text style={[styles.bodySmall, { color: colors.text }]}>{entry.challenges}</Text>
</View>
)}
{!!entry.learnings && (
<View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, gap: 6 }]}>
<Text style={[styles.overline, { color: colors.textMuted }]}>WHAT I LEARNED</Text>
<Text style={[styles.bodySmall, { color: colors.text }]}>{entry.learnings}</Text>
</View>
)}
{(entry.tomorrowPriority || entry.improvements?.length) ? (
<View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.accent, gap: 10 }]}>
<Text style={[styles.overline, { color: colors.accent }]}>TOMORROW&apos;S IMPROVEMENT</Text>
{!!entry.tomorrowPriority && (
<View style={{ backgroundColor: colors.accentLight, padding: 10, borderRadius: 10 }}>
<View style={[styles.rowCenter, { gap: 6 }]}>
<SSDSIcon icon={Target} size={15} color="accent" />
<Text style={{ fontSize: 12, fontWeight: '700', color: colors.text }}>Priority: {entry.tomorrowPriority}</Text>
</View>
</View>
)}
{!!entry.improvements?.length && (
<View style={styles.wrapRow}>
{entry.improvements.map((im) => (
<View key={im} style={[styles.pillMd, { backgroundColor: colors.surfaceSubtle }]}>
<Text style={{ fontSize: 11, color: colors.text }}>{im}</Text>
</View>
))}
</View>
)}
</View>
) : null}
{!!entry.diary && (
<View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, gap: 8 }]}>
<View style={styles.rowBetween}>
<Text style={[styles.overline, { color: colors.textMuted }]}>PERSONAL DIARY</Text>
<View style={[styles.rowCenter, { gap: 4 }]}>
<SSDSIcon icon={Lock} size={12} color="textTertiary" />
<Text style={{ fontSize: 10, color: colors.textMuted }}>Private</Text>
</View>
</View>
<Text style={{ fontSize: 13, lineHeight: 20, color: colors.text }}>{entry.diary}</Text>
</View>
)}
</>
) : (
<View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, gap: 10 }]}>
<View style={styles.grid2}>
<View style={[styles.miniStat, { backgroundColor: colors.surfaceSubtle, alignItems: 'flex-start', padding: 10 }]}>
<Text style={{ fontSize: 10, color: colors.textMuted }}>Subject</Text>
<Text style={[styles.bold13, { color: colors.text, marginTop: 2 }]}>{entry.subject || 'General'}</Text>
</View>
<View style={[styles.miniStat, { backgroundColor: colors.surfaceSubtle, alignItems: 'flex-start', padding: 10 }]}>
<Text style={{ fontSize: 10, color: colors.textMuted }}>Focus Level</Text>
<Text style={[styles.bold13, { color: colors.text, marginTop: 2 }]}>{entry.focusLevel || 'Good'}</Text>
</View>
</View>
{!!entry.topic && (
<Text style={{ fontSize: 12, color: colors.textMuted }}>
Topic: <Text style={{ color: colors.text, fontWeight: '700' }}>{entry.topic}</Text>
</Text>
)}
{!!entry.methods?.length && (
<View style={{ gap: 6 }}>
<Text style={[styles.metaSmall, { color: colors.textMuted }]}>Study Methods</Text>
<View style={styles.wrapRow}>
{entry.methods.map((m) => (
<View key={m} style={[styles.pillMd, { backgroundColor: colors.primaryLight }]}>
<Text style={{ fontSize: 11, fontWeight: '600', color: colors.primary }}>{m}</Text>
</View>
))}
</View>
</View>
)}
{!!entry.quickAchievements?.length && (
<View style={{ gap: 6 }}>
<Text style={[styles.metaSmall, { color: colors.textMuted }]}>Achieved</Text>
<View style={styles.wrapRow}>
{entry.quickAchievements.map((a) => (
<View key={a} style={[styles.pillMd, { backgroundColor: colors.secondaryLight }]}>
<Text style={{ fontSize: 11, fontWeight: '600', color: colors.secondary }}>{a}</Text>
</View>
))}
</View>
</View>
)}
{!!entry.note && (
<View style={{ paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.border }}>
<Text style={[styles.metaSmall, { color: colors.textMuted, marginBottom: 4 }]}>Session Note</Text>
<Text style={[styles.bodySmall, { color: colors.text }]}>{entry.note}</Text>
</View>
)}
</View>
)}
{/* Action Buttons */}
<View style={[styles.rowCenter, { gap: 10 }]}>
<SSDSButton
onPress={() => (isDaily ? initDailyForm(entry.date, entry) : initQuickForm(entry))}
leadingIcon={Pencil}
style={{ flex: 1 }}
>
Edit Entry
</SSDSButton>
<SSDSButton
onPress={() =>
setConfirmModal({
visible: true,
title: 'Delete this reflection?',
message: 'This entry will be permanently removed from your Study Journal.',
confirmLabel: 'Delete',
destructive: true,
onConfirm: () => {
dispatch({ type: 'DELETE_ENTRY', id: entry.id });
setConfirmModal((p) => ({ ...p, visible: false }));
showToast('Journal entry deleted');
navigate('home');
},
})
}
variant="destructive"
leadingIcon={Trash2}
style={{ flex: 1 }}
>
Delete Entry
</SSDSButton>
</View>
</View>
);
};
/* --------------------------------------------------------------------------
SCREEN 5: MOOD CALENDAR
-------------------------------------------------------------------------- */
const renderCalendar = () => {
const firstDay = new Date(calendarYear, calendarMonth, 1);
const daysInMonth = new Date(calendarYear, calendarMonth + 1, 0).getDate();
const startWeekday = firstDay.getDay();
const monthLabel = firstDay.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
const entriesByDate: Record<string, JournalEntry[]> = {};
entries.forEach((e) => {
if (!entriesByDate[e.date]) entriesByDate[e.date] = [];
entriesByDate[e.date].push(e);
});
const shiftMonth = (delta: number) => {
let m = calendarMonth + delta;
let y = calendarYear;
if (m < 0) {
m = 11;
y--;
}
if (m > 11) {
m = 0;
y++;
}
setCalendarMonth(m);
setCalendarYear(y);
};
const gridCells: (number | null)[] = [
...Array(startWeekday).fill(null),
...Array.from({ length: daysInMonth }, (_, i) => i + 1),
];
const selectedEntries = entriesByDate[selectedCalendarDate] || [];
return (
<View style={styles.screenPad}>
<View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
<View style={[styles.rowBetween, { marginBottom: 14 }]}>
<SSDSIconButton icon={ChevronLeft} label="Previous month" onPress={() => shiftMonth(-1)} />
<Text style={[styles.bold14, { color: colors.text }]}>{monthLabel}</Text>
<SSDSIconButton icon={ChevronRight} label="Next month" onPress={() => shiftMonth(1)} />
</View>
<View style={styles.calRow}>
{['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((wd) => (
<Text key={wd} style={[styles.calHeadCell, { color: colors.textMuted }]}>
{wd}
</Text>
))}
</View>
<View style={styles.calGrid}>
{gridCells.map((day, idx) => {
if (day === null) return <View key={`empty_${idx}`} style={styles.calCell} />;
const dateKey = `${calendarYear}-${String(calendarMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
const dayEntries = entriesByDate[dateKey] || [];
const primaryEntry = dayEntries.find((e) => e.type === 'daily') || dayEntries[0];
const moodObj = primaryEntry?.mood ? getMoodById(primaryEntry.mood) : null;
const isSelected = selectedCalendarDate === dateKey;
const isToday = dateKey === todayKey;
return (
<Pressable
key={dateKey}
onPress={() => setSelectedCalendarDate(dateKey)}
style={[
styles.calCell,
{
backgroundColor: isSelected
? colors.primaryLight
: isToday
? colors.secondaryLight
: 'transparent',
borderColor: isSelected ? colors.primary : isToday ? colors.secondary : 'transparent',
},
]}
>
<Text
style={{
fontSize: 12,
fontWeight: '600',
color: isSelected ? colors.primary : isToday ? colors.secondary : colors.text,
}}
>
{day}
</Text>
{moodObj ? (
<Text style={{ fontSize: 11, height: 14 }}>{moodObj.emoji}</Text>
) : dayEntries.length ? (
<View style={[styles.calendarDot, { backgroundColor: colors.primary }]} />
) : (
<View style={styles.calendarDotSpacer} />
)}
</Pressable>
);
})}
</View>
<View style={[styles.rowBetween, { marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.border }]}>
<Text style={{ fontSize: 10, color: colors.textMuted }}>🤩 Great   🙂 Good   😐 Normal   😕 Low</Text>
<Text style={{ fontSize: 10, fontWeight: '700', color: colors.secondary }}>Today</Text>
</View>
</View>
<View style={{ gap: 10 }}>
<View style={styles.rowBetween}>
<Text style={[styles.sectionTitle, { color: colors.text }]}>{formatReadableDate(selectedCalendarDate)}</Text>
<Pressable onPress={() => initDailyForm(selectedCalendarDate)}>
<Text style={{ fontSize: 12, fontWeight: '700', color: colors.primary }}>
{selectedEntries.some((e) => e.type === 'daily') ? 'Edit Daily' : '+ Add Reflection'}
</Text>
</Pressable>
</View>
{selectedEntries.length === 0 ? (
<View style={[styles.emptyBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
<Text style={[styles.bodySmall, { color: colors.textMuted }]}>No reflection recorded for this date.</Text>
<SSDSButton
onPress={() => initDailyForm(selectedCalendarDate)}
variant="secondary"
size="small"
leadingIcon={Pencil}
style={{ marginTop: 12 }}
>
Add Past Reflection
</SSDSButton>
</View>
) : (
<View style={{ gap: 10 }}>{selectedEntries.map(renderEntryCard)}</View>
)}
</View>
</View>
);
};
/* --------------------------------------------------------------------------
SCREEN 6: MY INSIGHTS
-------------------------------------------------------------------------- */
const renderInsights = () => {
const maxMethodCount = insights.topMethods[0]?.[1] || 1;
const totalMoodCount = insights.moodDist.reduce((s, m) => s + m.count, 0) || 1;
return (
<View style={styles.screenPad}>
{/* E. Reflection Statistics Strip */}
<View style={styles.grid4}>
{[
{ val: String(insights.totalEntries), lbl: 'Total', col: colors.primary },
{ val: String(insights.dailyCount), lbl: 'Daily', col: colors.text },
{ val: String(insights.quickCount), lbl: 'Quick', col: colors.secondary },
{ val: `${insights.streak}d`, lbl: 'Streak', col: colors.accent },
].map((s) => (
<View key={s.lbl} style={[styles.statCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
<Text style={{ fontSize: 16, fontWeight: '700', color: s.col }}>{s.val}</Text>
<Text style={{ fontSize: 10, color: colors.textMuted, marginTop: 2 }}>{s.lbl}</Text>
</View>
))}
</View>
{/* A. Mood Trends */}
<View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, gap: 12 }]}>
<View style={styles.rowBetween}>
<View>
<Text style={[styles.sectionTitle, { color: colors.text }]}>Mood Trends</Text>
<Text style={[styles.metaSmall, { color: colors.textMuted }]}>Last 7 days recorded mood</Text>
</View>
<View style={[styles.pillMd, { backgroundColor: colors.primaryLight }]}>
<Text style={{ fontSize: 11, fontWeight: '700', color: colors.primary }}>
Avg: {insights.avgMood ? `${insights.avgMood.toFixed(1)}/5` : '—'}
</Text>
</View>
</View>
<NativeMoodLineChart series={insights.weeklyMoodSeries} colors={colors} />
<View style={{ gap: 8 }}>
<Text style={[styles.metaSmall, { color: colors.textMuted, fontWeight: '600' }]}>Mood Distribution</Text>
{insights.moodDist
.slice()
.reverse()
.map((m) => {
const pct = Math.round((m.count / totalMoodCount) * 100);
return (
<View key={m.id} style={[styles.rowCenter, { gap: 8 }]}>
<Text style={{ width: 22, textAlign: 'center' }}>{m.emoji}</Text>
<Text style={{ width: 64, fontSize: 11, color: colors.textMuted }}>{m.label}</Text>
<View style={[styles.barTrack, { backgroundColor: colors.surfaceSubtle }]}>
<View style={[styles.barFill, { width: `${pct}%`, backgroundColor: moodColors(m.id).color }]} />
</View>
<Text style={{ width: 24, textAlign: 'right', fontSize: 11, fontWeight: '700', color: colors.text }}>
{m.count}
</Text>
</View>
);
})}
</View>
</View>
{/* B. Study Performance */}
<View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, gap: 10 }]}>
<Text style={[styles.sectionTitle, { color: colors.text }]}>Study Performance</Text>
<View style={styles.grid2}>
<View style={[styles.perfBox, { backgroundColor: colors.surfaceSubtle }]}>
<Text style={[styles.bold15, { color: colors.text }]}>{formatMinutes(insights.totalStudyMins)}</Text>
<Text style={[styles.metaSmall, { color: colors.textMuted }]}>Total Study Logged</Text>
</View>
<View style={[styles.perfBox, { backgroundColor: colors.surfaceSubtle }]}>
<Text style={[styles.bold15, { color: colors.text }]}>{formatMinutes(insights.avgDailyStudyMins)}</Text>
<Text style={[styles.metaSmall, { color: colors.textMuted }]}>Avg Daily Study</Text>
</View>
<View style={[styles.perfBox, { backgroundColor: colors.surfaceSubtle }]}>
<Text style={[styles.bold15, { color: colors.success }]}>{insights.goalRate}%</Text>
<Text style={[styles.metaSmall, { color: colors.textMuted }]}>Goals Achieved ({insights.goalsHit})</Text>
</View>
<View style={[styles.perfBox, { backgroundColor: colors.surfaceSubtle }]}>
<Text style={[styles.bold15, { color: colors.primary }]}>{insights.reflectionRate}%</Text>
<Text style={[styles.metaSmall, { color: colors.textMuted }]}>7-Day Reflection Rate</Text>
</View>
</View>
</View>
{/* C. Study Methods */}
<View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, gap: 10 }]}>
<Text style={[styles.sectionTitle, { color: colors.text }]}>Study Methods Used</Text>
{insights.topMethods.length === 0 ? (
<Text style={[styles.bodySmall, { color: colors.textMuted }]}>
Log reflections with study methods to see your preferred techniques.
</Text>
) : (
insights.topMethods.map(([method, count]) => {
const pct = Math.round((count / maxMethodCount) * 100);
return (
<View key={method} style={{ gap: 4 }}>
<View style={styles.rowBetween}>
<Text style={{ fontSize: 12, fontWeight: '500', color: colors.text }}>{method}</Text>
<Text style={[styles.metaSmall, { color: colors.textMuted }]}>
{count} {count === 1 ? 'session' : 'sessions'}
</Text>
</View>
<View style={[styles.barTrack, { backgroundColor: colors.surfaceSubtle }]}>
<View style={[styles.barFill, { width: `${pct}%`, backgroundColor: colors.secondary }]} />
</View>
</View>
);
})
)}
</View>
{/* D. Observed Patterns */}
<View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, gap: 10 }]}>
<View>
<Text style={[styles.sectionTitle, { color: colors.text }]}>Observed Patterns</Text>
<Text style={[styles.metaSmall, { color: colors.textMuted }]}>
Descriptive summary from your recorded entries
</Text>
</View>
<View style={[styles.rowBetween, { backgroundColor: colors.surfaceSubtle, padding: 10, borderRadius: 12 }]}>
<Text style={{ fontSize: 12, color: colors.textMuted }}>Highest logged study day</Text>
<Text style={{ fontSize: 12, fontWeight: '700', color: colors.text }}>{insights.bestStudyDay}</Text>
</View>
{!!insights.topEmotions.length && (
<View style={{ backgroundColor: colors.surfaceSubtle, padding: 10, borderRadius: 12, gap: 6 }}>
<Text style={{ fontSize: 12, color: colors.textMuted }}>Frequently selected emotions</Text>
<View style={styles.wrapRow}>
{insights.topEmotions.map(([em, c]) => (
<View key={em} style={[styles.pillSm, { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }]}>
<Text style={{ fontSize: 11, color: colors.text }}>
{em} ({c})
</Text>
</View>
))}
</View>
</View>
)}
{!!insights.topImprovements.length && (
<View style={{ backgroundColor: colors.surfaceSubtle, padding: 10, borderRadius: 12, gap: 6 }}>
<Text style={{ fontSize: 12, color: colors.textMuted }}>Common focus areas for improvement</Text>
<View style={styles.wrapRow}>
{insights.topImprovements.map(([im, c]) => (
<View key={im} style={[styles.pillSm, { backgroundColor: colors.accentLight }]}>
<Text style={{ fontSize: 11, fontWeight: '600', color: colors.accent }}>
{im} ({c})
</Text>
</View>
))}
</View>
</View>
)}
</View>
{/* F. Weekly Summary */}
<View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, gap: 10 }]}>
<View style={styles.rowBetween}>
<Text style={[styles.sectionTitle, { color: colors.text }]}>Weekly Summary</Text>
<Text style={{ fontSize: 11, fontWeight: '700', color: colors.secondary }}>Past 7 Days</Text>
</View>
<View style={[styles.summaryBox, { backgroundColor: colors.successLight, borderColor: colors.success }]}>
<Text style={{ fontSize: 12, fontWeight: '700', color: colors.success, marginBottom: 3 }}>What went well</Text>
<Text style={[styles.bodySmall, { color: colors.text }]}>
{insights.weekAchievements[0] || 'Keep logging daily achievements to build your weekly highlight.'}
</Text>
</View>
<View style={[styles.summaryBox, { backgroundColor: colors.warningLight, borderColor: colors.warning }]}>
<Text style={{ fontSize: 12, fontWeight: '700', color: colors.warning, marginBottom: 3 }}>
Main challenges noted
</Text>
<Text style={[styles.bodySmall, { color: colors.text }]}>
{insights.weekChallenges[0] || 'No challenges logged this week yet.'}
</Text>
</View>
<View style={[styles.summaryBox, { backgroundColor: colors.primaryLight, borderColor: colors.primary }]}>
<Text style={{ fontSize: 12, fontWeight: '700', color: colors.primary, marginBottom: 3 }}>
Focus for upcoming days
</Text>
<Text style={[styles.bodySmall, { color: colors.text }]}>
{insights.weekPriorities[0] || 'Set a single priority in your next Daily Reflection.'}
</Text>
</View>
</View>
</View>
);
};
/* --------------------------------------------------------------------------
SCREEN 7: JOURNAL SETTINGS
-------------------------------------------------------------------------- */
const renderSettings = () => (
<View style={styles.screenPad}>
<View style={[styles.banner, { backgroundColor: colors.secondaryLight, borderColor: colors.secondary }]}>
<View style={[styles.iconBox36, { backgroundColor: colors.secondary }]}>
<SSDSIcon icon={Lock} size={17} color="textInverse" />
</View>
<View style={{ flex: 1 }}>
<Text style={[styles.bold13, { color: colors.text }]}>100% Private Study Diary</Text>
<Text style={[styles.metaSmall, { color: colors.textMuted, marginTop: 2 }]}>
Your journal entries are strictly private, stored locally on your device, and are never shared publicly.
</Text>
</View>
</View>
{/* Reminders & View */}
<View style={[styles.groupCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
<View style={styles.settingRow}>
<View style={{ flex: 1 }}>
<Text style={[styles.bold13, { color: colors.text }]}>Daily Reflection Reminder</Text>
<Text style={[styles.metaSmall, { color: colors.textMuted }]}>Gentle evening nudge to reflect</Text>
</View>
<Switch
value={settings.dailyReminder}
onValueChange={(v) => {
dispatch({ type: 'UPDATE_SETTINGS', partial: { dailyReminder: v } });
showToast('Preference updated');
}}
trackColor={{ false: colors.border, true: colors.primary }}
thumbColor="#FFFFFF"
/>
</View>
{settings.dailyReminder && (
<Pressable
onPress={() => {
setTimeDraft(settings.reminderTime);
setTimeModalVisible(true);
}}
style={[styles.settingRow, { borderTopWidth: 1, borderTopColor: colors.border }]}
>
<Text style={[styles.bold13, { color: colors.text }]}>Reminder Time</Text>
<View style={[styles.pillMd, { backgroundColor: colors.surfaceSubtle, borderWidth: 1, borderColor: colors.border }]}>
<Text style={{ fontSize: 12, fontWeight: '700', color: colors.text }}>{settings.reminderTime}</Text>
</View>
</Pressable>
)}
<View style={[styles.settingRow, { borderTopWidth: 1, borderTopColor: colors.border }]}>
<View style={{ flex: 1 }}>
<Text style={[styles.bold13, { color: colors.text }]}>Quick Reflection Prompts</Text>
<Text style={[styles.metaSmall, { color: colors.textMuted }]}>Suggest a 30s check-in after Focus Timer</Text>
</View>
<Switch
value={settings.quickPrompts}
onValueChange={(v) => {
dispatch({ type: 'UPDATE_SETTINGS', partial: { quickPrompts: v } });
showToast('Preference updated');
}}
trackColor={{ false: colors.border, true: colors.primary }}
thumbColor="#FFFFFF"
/>
</View>
<View style={[styles.settingRow, { borderTopWidth: 1, borderTopColor: colors.border, flexDirection: 'column', alignItems: 'flex-start', gap: 8 }]}>
<View>
<Text style={[styles.bold13, { color: colors.text }]}>Default Journal View</Text>
<Text style={[styles.metaSmall, { color: colors.textMuted }]}>Opening tab for Study Journal</Text>
</View>
<View style={[styles.rowCenter, { gap: 8 }]}>
{(['home', 'calendar', 'insights'] as const).map((v) => {
const active = settings.defaultView === v;
return (
<SSDSButton
key={v}
onPress={() => {
dispatch({ type: 'UPDATE_SETTINGS', partial: { defaultView: v } });
showToast('Preference saved');
}}
variant={active ? 'secondary' : 'outline'}
size="small"
>
{v === 'home' ? 'Dashboard' : v === 'calendar' ? 'Calendar' : 'Insights'}
</SSDSButton>
);
})}
</View>
</View>
</View>
{/* Theme */}
<View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, gap: 10 }]}>
<Text style={[styles.bold13, { color: colors.text }]}>Appearance Theme</Text>
<View style={styles.grid2}>
<SSDSButton
onPress={() => setThemeExplicit('light')}
variant={activeTheme === 'light' ? 'secondary' : 'outline'}
leadingIcon={Sun}
style={{ flex: 1 }}
>
Light Theme
</SSDSButton>
<SSDSButton
onPress={() => setThemeExplicit('dark')}
variant={activeTheme === 'dark' ? 'secondary' : 'outline'}
leadingIcon={Moon}
style={{ flex: 1 }}
>
Dark Theme
</SSDSButton>
</View>
</View>
{/* Diary Lock */}
<View style={[styles.groupCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
<View style={styles.settingRow}>
<View style={{ flex: 1 }}>
<Text style={[styles.bold13, { color: colors.text }]}>Diary Lock (PIN)</Text>
<Text style={[styles.metaSmall, { color: colors.textMuted }]}>
Protect entries with a 4-digit PIN (Default: {settings.diaryPin})
</Text>
</View>
<Switch
value={settings.diaryLockEnabled}
onValueChange={(v) => {
dispatch({ type: 'UPDATE_SETTINGS', partial: { diaryLockEnabled: v } });
showToast('Preference updated');
}}
trackColor={{ false: colors.border, true: colors.primary }}
thumbColor="#FFFFFF"
/>
</View>
{settings.diaryLockEnabled && (
<>
<View style={[styles.settingRow, { borderTopWidth: 1, borderTopColor: colors.border }]}>
<View style={{ flex: 1 }}>
<Text style={[styles.bold13, { color: colors.text }]}>Biometric Unlock</Text>
<Text style={[styles.metaSmall, { color: colors.textMuted }]}>Fingerprint / Face unlock simulation</Text>
</View>
<Switch
value={settings.biometricEnabled}
onValueChange={(v) => dispatch({ type: 'UPDATE_SETTINGS', partial: { biometricEnabled: v } })}
trackColor={{ false: colors.border, true: colors.primary }}
thumbColor="#FFFFFF"
/>
</View>
<View style={[styles.settingRow, { borderTopWidth: 1, borderTopColor: colors.border }]}>
<Pressable
onPress={() => {
setNewPinDraft(settings.diaryPin);
setPinModalVisible(true);
}}
>
<Text style={{ fontSize: 12, fontWeight: '700', color: colors.primary }}>Change PIN</Text>
</Pressable>
<SSDSButton
onPress={() => {
setPinInput('');
setIsLocked(true);
}}
variant="secondary"
size="small"
leadingIcon={Lock}
>
Test Lock Screen
</SSDSButton>
</View>
</>
)}
</View>
{/* Data Management */}
<View style={[styles.groupCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
<Pressable onPress={exportAllData} style={styles.settingRow}>
<View>
<Text style={[styles.bold13, { color: colors.text }]}>Export Journal Data</Text>
<Text style={[styles.metaSmall, { color: colors.textMuted }]}>
Share all {entries.length} entries as JSON
</Text>
</View>
<SSDSIcon icon={Share2} size={17} color="textSecondary" />
</Pressable>
<Pressable
onPress={() =>
setConfirmModal({
visible: true,
title: 'Restore Sample Entries?',
message: 'This will reset the journal with realistic demo entries so you can explore Calendar and Insights.',
confirmLabel: 'Restore',
onConfirm: () => {
dispatch({ type: 'SET_ENTRIES', entries: createSeedEntries() });
setConfirmModal((p) => ({ ...p, visible: false }));
showToast('Sample entries restored');
},
})
}
style={[styles.settingRow, { borderTopWidth: 1, borderTopColor: colors.border }]}
>
<View>
<Text style={[styles.bold13, { color: colors.text }]}>Restore Sample Entries</Text>
<Text style={[styles.metaSmall, { color: colors.textMuted }]}>Reload demo entries for testing</Text>
</View>
<Text style={{ fontSize: 12, fontWeight: '700', color: colors.secondary }}>Reset</Text>
</Pressable>
<Pressable
onPress={() =>
setConfirmModal({
visible: true,
title: 'Delete all journal entries?',
message: `This will permanently remove all ${entries.length} reflections from your device. This action cannot be undone.`,
confirmLabel: 'Delete All',
destructive: true,
onConfirm: () => {
dispatch({ type: 'SET_ENTRIES', entries: [] });
setConfirmModal((p) => ({ ...p, visible: false }));
showToast('All journal entries deleted');
},
})
}
style={[styles.settingRow, { borderTopWidth: 1, borderTopColor: colors.border }]}
>
<View>
<Text style={[styles.bold13, { color: colors.danger }]}>Delete All Journal Entries</Text>
<Text style={[styles.metaSmall, { color: colors.textMuted }]}>Permanently erase all saved reflections</Text>
</View>
<SSDSIcon icon={Trash2} size={17} color="danger" />
</Pressable>
</View>
</View>
);
/* --------------------------------------------------------------------------
PIN LOCK SCREEN HANDLERS
-------------------------------------------------------------------------- */
const handlePinDigit = (d: string) => {
if (pinInput.length >= 4) return;
const next = pinInput + d;
setPinInput(next);
if (next.length === 4) {
setTimeout(() => {
if (next === settings.diaryPin) {
setIsLocked(false);
setPinInput('');
showToast('Diary unlocked');
} else {
setPinInput('');
showToast('Incorrect PIN. Try again.', 'danger');
}
}, 140);
}
};
/* --------------------------------------------------------------------------
ROOT RENDER
-------------------------------------------------------------------------- */
return (
<Shell active="StudyJournal" title="" scroll={false} tabletSidebarOnly preferCollapsedSidebar>
<SafeAreaView
edges={isTabletOrLarger ? ['top', 'right', 'bottom'] : ['top', 'right', 'bottom', 'left']}
style={[styles.safe, { backgroundColor: colors.bg }]}
>
<StatusBar
barStyle={activeTheme === 'dark' ? 'light-content' : 'dark-content'}
backgroundColor={colors.surface}
/>
{renderHeader()}
{isExpandedOrLarger ? (
<SplitView
testID="journal-split-view"
splitAt="expanded"
leftWidth={isLarge ? 360 : 310}
minLeftWidth={290}
maxLeftWidth={390}
showDivider
leftPane={
<View style={{ flex: 1, minHeight: 0 }}>
<View style={{ flexDirection: 'row', gap: 6, paddingHorizontal: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.border }}>
{(
[
{ id: 'home', label: 'Journal' },
{ id: 'calendar', label: 'Calendar' },
{ id: 'insights', label: 'Insights' },
{ id: 'settings', label: 'Settings' },
] as { id: JournalScreenName; label: string }[]
).map((tab) => {
const active = screen === tab.id || (tab.id === 'home' && screen === 'detail');
return (
<Pressable
key={tab.id}
onPress={() => navigate(tab.id)}
style={{
flex: 1,
minHeight: 34,
borderRadius: 10,
alignItems: 'center',
justifyContent: 'center',
backgroundColor: active ? colors.primaryLight : colors.surfaceSubtle,
}}
>
<Text style={{ fontSize: 11.5, fontWeight: active ? '700' : '500', color: active ? colors.primary : colors.textMuted }}>
{tab.label}
</Text>
</Pressable>
);
})}
</View>
<ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 24 }} showsVerticalScrollIndicator={false}>
{screen === 'calendar' ? renderHome() : renderCalendar()}
</ScrollView>
</View>
}
rightPane={
<KeyboardAvoidingView
style={{ flex: 1 }}
behavior={Platform.OS === 'ios' ? 'padding' : undefined}
keyboardVerticalOffset={Platform.OS === 'ios' ? 64 : 0}
>
<Animated.ScrollView
style={{ flex: 1, opacity: fadeAnim }}
contentContainerStyle={{ paddingBottom: isShortViewport ? 16 : 32 }}
keyboardShouldPersistTaps="handled"
showsVerticalScrollIndicator={false}
>
<ResponsiveContainer variant="reading" padded={false}>
{screen === 'sakha_home' && renderSakhaHome()}
{screen === 'home' && renderHome()}
{screen === 'quick' && renderQuickReflection()}
{screen === 'daily' && renderDailyReflection()}
{screen === 'confirmation' && renderConfirmation()}
{screen === 'detail' && renderDetail()}
{screen === 'calendar' && renderCalendar()}
{screen === 'insights' && renderInsights()}
{screen === 'settings' && renderSettings()}
</ResponsiveContainer>
</Animated.ScrollView>
</KeyboardAvoidingView>
}
/>
) : (
<>
<KeyboardAvoidingView
style={{ flex: 1 }}
behavior={Platform.OS === 'ios' ? 'padding' : undefined}
keyboardVerticalOffset={Platform.OS === 'ios' ? 64 : 0}
>
<Animated.ScrollView
style={{ flex: 1, opacity: fadeAnim }}
contentContainerStyle={{ paddingBottom: isShortViewport ? 16 : 32 }}
keyboardShouldPersistTaps="handled"
showsVerticalScrollIndicator={false}
>
<ResponsiveContainer variant="narrow" maxWidth={760} padded={false}>
{screen === 'sakha_home' && renderSakhaHome()}
{screen === 'home' && renderHome()}
{screen === 'quick' && renderQuickReflection()}
{screen === 'daily' && renderDailyReflection()}
{screen === 'confirmation' && renderConfirmation()}
{screen === 'detail' && renderDetail()}
{screen === 'calendar' && renderCalendar()}
{screen === 'insights' && renderInsights()}
{screen === 'settings' && renderSettings()}
</ResponsiveContainer>
</Animated.ScrollView>
</KeyboardAvoidingView>
{renderBottomNav()}
</>
)}
{/* Toast Overlay */}
{toast && (
<View
pointerEvents="none"
style={[
styles.toast,
{
backgroundColor:
toast.tone === 'danger' ? colors.danger : toast.tone === 'warning' ? colors.warning : colors.text,
},
]}
>
<Text style={{ color: toast.tone === 'default' ? colors.surface : '#FFFFFF', fontSize: 12, fontWeight: '600' }}>
{toast.message}
</Text>
</View>
)}
<ConfirmDialog
visible={confirmModal.visible}
title={confirmModal.title}
message={confirmModal.message}
confirmLabel={confirmModal.confirmLabel}
danger={confirmModal.destructive}
onConfirm={confirmModal.onConfirm}
onCancel={() => setConfirmModal((p) => ({ ...p, visible: false }))}
/>
{/* Change PIN Modal */}
<Popup
visible={pinModalVisible}
onClose={() => setPinModalVisible(false)}
presentation="center"
title="Set 4-Digit Diary PIN"
scrollable={false}
actions={(
<PopupActions>
<SSDSButton variant="outline" style={{ flex: 1 }} onPress={() => setPinModalVisible(false)}>Cancel</SSDSButton>
<SSDSButton style={{ flex: 1 }} onPress={() => {
if (!/^\d{4}$/.test(newPinDraft.trim())) {
showToast('Please enter exactly 4 digits', 'warning');
return;
}
dispatch({ type: 'UPDATE_SETTINGS', partial: { diaryPin: newPinDraft.trim() } });
setPinModalVisible(false);
showToast('Diary PIN updated');
}}>Save PIN</SSDSButton>
</PopupActions>
)}
>
<TextInput
value={newPinDraft}
onChangeText={setNewPinDraft}
maxLength={4}
keyboardType="number-pad"
secureTextEntry
placeholder="Enter 4 digits"
placeholderTextColor={colors.textMuted}
style={[
styles.input,
{
backgroundColor: colors.surfaceSubtle,
borderColor: colors.border,
color: colors.text,
textAlign: 'center',
fontSize: 18,
letterSpacing: 8,
},
]}
/>
</Popup>
{/* Reminder Time Modal */}
<Popup
visible={timeModalVisible}
onClose={() => setTimeModalVisible(false)}
presentation="center"
title="Daily Reminder Time (HH:MM)"
scrollable={false}
actions={(
<PopupActions>
<SSDSButton variant="outline" style={{ flex: 1 }} onPress={() => setTimeModalVisible(false)}>Cancel</SSDSButton>
<SSDSButton style={{ flex: 1 }} onPress={() => {
if (!/^\d{2}:\d{2}$/.test(timeDraft.trim())) {
showToast('Use HH:MM format (e.g. 21:00)', 'warning');
return;
}
dispatch({ type: 'UPDATE_SETTINGS', partial: { reminderTime: timeDraft.trim() } });
setTimeModalVisible(false);
showToast('Preference saved');
}}>Save</SSDSButton>
</PopupActions>
)}
>
<TextInput
value={timeDraft}
onChangeText={setTimeDraft}
placeholder="21:00"
placeholderTextColor={colors.textMuted}
style={[styles.input, { backgroundColor: colors.surfaceSubtle, borderColor: colors.border, color: colors.text, textAlign: 'center', fontSize: 16 }]}
/>
</Popup>
{/* PIN Lock Screen Overlay Modal */}
<Modal visible={isLocked} animationType="fade" onRequestClose={() => {}}>
<SafeAreaView style={[styles.lockScreen, { backgroundColor: colors.bg }]}>
<View style={[styles.iconBox48, { backgroundColor: colors.primaryLight, marginBottom: 14 }]}>
<SSDSIcon icon={Lock} size={22} color="primary" />
</View>
<Text style={[styles.pageTitle, { color: colors.text }]}>Study Journal Locked</Text>
<Text style={[styles.metaSmall, { color: colors.textMuted, marginTop: 4 }]}>
Enter your 4-digit PIN (Demo PIN: {settings.diaryPin})
</Text>
<View style={[styles.rowCenter, { gap: 16, marginVertical: 22 }]}>
{[0, 1, 2, 3].map((i) => (
<View
key={i}
style={{
width: 14,
height: 14,
borderRadius: 7,
borderWidth: 2,
borderColor: i < pinInput.length ? colors.primary : colors.border,
backgroundColor: i < pinInput.length ? colors.primary : 'transparent',
}}
/>
))}
</View>
<View style={styles.pinGrid}>
{['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((n) => (
<Pressable
key={n}
onPress={() => handlePinDigit(n)}
style={[styles.pinKey, { backgroundColor: colors.surface, borderColor: colors.border }]}
>
<Text style={{ fontSize: 18, fontWeight: '700', color: colors.text }}>{n}</Text>
</Pressable>
))}
<Pressable
onPress={() => {
if (settings.biometricEnabled) {
setIsLocked(false);
setPinInput('');
showToast('Unlocked via Biometrics');
} else {
showToast(`PIN is ${settings.diaryPin}`, 'warning');
}
}}
style={[styles.pinKey, { backgroundColor: colors.surfaceSubtle, borderColor: colors.border }]}
>
<Text style={{ fontSize: 11, fontWeight: '700', color: colors.primary }}>
{settings.biometricEnabled ? 'Touch ID' : 'Hint'}
</Text>
</Pressable>
<Pressable
onPress={() => handlePinDigit('0')}
style={[styles.pinKey, { backgroundColor: colors.surface, borderColor: colors.border }]}
>
<Text style={{ fontSize: 18, fontWeight: '700', color: colors.text }}>0</Text>
</Pressable>
<Pressable
onPress={() => setPinInput((p) => p.slice(0, -1))}
style={[styles.pinKey, { backgroundColor: colors.surfaceSubtle, borderColor: colors.border }]}
>
<Text style={{ fontSize: 16, fontWeight: '700', color: colors.textMuted }}>⌫</Text>
</Pressable>
</View>
</SafeAreaView>
</Modal>
</SafeAreaView>
</Shell>
);
};
/* ============================================================================
9. EXPORTED ENTRYPOINT COMPONENT (Registered with React Navigation)
============================================================================ */
export const StudyJournalModule: React.FC<StudyJournalModuleProps> = (props) => {
const navigation = useNavigation<AppNavigation>();
const { state: appState, todayMinutes, dispatch } = useStore();
const { scheme } = useTheme();
const userId = appState.user?.id ?? 'anonymous';
const today = dayKey(new Date());
const todayStats = useMemo<StudySummary>(() => {
const todayTasks = appState.plannerTasks.filter((task) => task.targetDate === today);
const focusSessionIds = new Set(
appState.focusHistory
.filter((record) =>
record.date === today &&
record.sessionType === 'study' &&
record.status !== 'interrupted' &&
record.status !== 'abandoned'
)
.map((record) => record.id)
);
const completedTasks = todayTasks.filter((task) => task.completed).length;
const plannedTasks = todayTasks.length;
const studyMinutes = Math.max(0, Math.floor(todayMinutes));
const goalPercent = Math.min(100, Math.round((studyMinutes / Math.max(1, appState.settings.dailyGoalMin)) * 100));
return {
plannedTasks,
completedTasks,
pendingTasks: plannedTasks - completedTasks,
studyMinutes,
focusSessions: focusSessionIds.size,
goalPercent,
};
}, [appState.focusHistory, appState.plannerTasks, appState.settings.dailyGoalMin, today, todayMinutes]);
const theme = props.externalTheme ?? (scheme === 'dark' ? 'dark' : 'light');
const handlePersistJournal = React.useCallback(
(entries: JournalEntry[], settings: JournalSettings) => {
dispatch({ type: 'syncJournal', entries, settings: settings as unknown as Record<string, unknown> });
},
[dispatch]
);
return (
<JournalStoreProvider
  key={userId}
  userId={userId}
  syncedEntries={appState.journalEntries}
  syncedSettings={appState.journalSettings}
  onPersist={handlePersistJournal}
>
<StudyJournalInner
{...props}
externalTheme={theme}
onThemeChange={(nextTheme) => {
props.onThemeChange?.(nextTheme);
dispatch({ type: 'settings', patch: { themeMode: nextTheme } });
}}
todayStats={todayStats}
onExitJournal={props.onExitJournal ?? (() => navigation.goBack())}
/>
</JournalStoreProvider>
);
};
export default StudyJournalModule;
/* ============================================================================
10. REACT NATIVE STYLESHEET (Pixel-Accurate Translation of Prototype CSS)
============================================================================ */
const styles = StyleSheet.create({
safe: { flex: 1 },
header: {
flexDirection: 'row',
alignItems: 'center',
justifyContent: 'space-between',
paddingHorizontal: spacing.md,
paddingVertical: spacing.sm,
borderBottomWidth: 1,
},
headerTitle: { fontSize: 17, lineHeight: 24, fontWeight: '700' },
headerSub: { fontSize: 11.5, lineHeight: 16, marginTop: 1 },
brandText: { fontSize: 18, lineHeight: 25, fontWeight: '700', marginLeft: 8 },
logoCircle: {
width: 32,
height: 32,
borderRadius: 16,
borderWidth: 1,
alignItems: 'center',
justifyContent: 'center',
},
bottomNav: {
flexDirection: 'row',
justifyContent: 'space-around',
paddingTop: 8,
paddingBottom: 10,
borderTopWidth: 1,
},
navItem: { alignItems: 'center', justifyContent: 'center', minWidth: 64, paddingVertical: 2 },
navLabel: { fontSize: 11.5, lineHeight: 16, marginTop: 2 },
screenPad: { padding: spacing.md, gap: spacing.md },
rowCenter: { flexDirection: 'row', alignItems: 'center' },
rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
card: {
borderRadius: radii.card,
borderWidth: 1,
padding: spacing.card,
...Platform.select({
ios: { shadowColor: '#000000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.04, shadowRadius: 10 },
android: { elevation: 1 },
}),
},
groupCard: {
borderRadius: radii.card,
borderWidth: 1,
overflow: 'hidden',
},
subCard: { borderRadius: radii.control, borderWidth: 1, padding: spacing.sm },
pageTitle: { fontSize: 24, lineHeight: 32, fontWeight: '700', letterSpacing: -0.48 },
sectionTitle: { fontSize: 18, lineHeight: 25, fontWeight: '700' },
overline: { fontSize: 10.5, lineHeight: 14, fontWeight: '700', letterSpacing: 0.6 },
bold15: { fontSize: 15, lineHeight: 21, fontWeight: '700' },
bold14: { fontSize: 14, lineHeight: 20, fontWeight: '700' },
bold13: { fontSize: 13.5, lineHeight: 21, fontWeight: '700' },
bold12: { fontSize: 12, lineHeight: 17, fontWeight: '700' },
bodySmall: { fontSize: 13.5, lineHeight: 21 },
metaSmall: { fontSize: 11.5, lineHeight: 16 },
philosophyBadge: {
alignSelf: 'flex-start',
paddingHorizontal: 10,
paddingVertical: 4,
borderRadius: 99,
marginBottom: 8,
},
pillSm: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 99 },
pillMd: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 99 },
grid2: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
grid3: { flexDirection: 'row', gap: spacing.xs },
grid4: { flexDirection: 'row', gap: spacing.xs },
metricCard: {
width: '48%',
flexGrow: 1,
flexDirection: 'row',
alignItems: 'center',
gap: spacing.xs,
borderRadius: radii.card,
borderWidth: 1,
padding: spacing.sm,
},
gridCard: {
width: '48%',
flexGrow: 1,
borderRadius: radii.card,
borderWidth: 1,
padding: spacing.card,
},
miniStat: { flex: 1, borderRadius: radii.control, paddingVertical: spacing.xs, paddingHorizontal: 6, alignItems: 'center' },
statCard: { flex: 1, borderRadius: radii.card, borderWidth: 1, paddingVertical: spacing.sm, alignItems: 'center' },
perfBox: { width: '48%', flexGrow: 1, borderRadius: radii.control, padding: spacing.sm, gap: 2 },
iconBox32: { width: 32, height: 32, borderRadius: radii.control, alignItems: 'center', justifyContent: 'center' },
iconBox36: { width: 36, height: 36, borderRadius: radii.control, alignItems: 'center', justifyContent: 'center' },
iconBox44: { width: 44, height: 44, borderRadius: radii.control, alignItems: 'center', justifyContent: 'center' },
iconBox48: { width: 48, height: 48, borderRadius: radii.control, alignItems: 'center', justifyContent: 'center' },
circle36: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
entryIconBox: { width: 40, height: 40, borderRadius: radii.control, alignItems: 'center', justifyContent: 'center' },
entryDate: { fontSize: 13.5, lineHeight: 19, fontWeight: '700' },
input: {
minHeight: 44,
borderWidth: 1.5,
borderRadius: radii.control,
paddingHorizontal: spacing.sm,
paddingVertical: 10,
fontSize: 14,
},
textarea: {
borderWidth: 1.5,
borderRadius: radii.control,
padding: spacing.sm,
fontSize: 14,
lineHeight: 22,
},
searchInputWrap: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: spacing.xs, borderWidth: 1.5, borderRadius: radii.control, paddingHorizontal: spacing.sm },
searchInput: { flex: 1, minWidth: 0, minHeight: 42, paddingVertical: 8, fontSize: 14 },
emptyBox: {
borderRadius: radii.card,
borderWidth: 1,
borderStyle: 'dashed',
padding: spacing.lg,
alignItems: 'center',
},
banner: {
flexDirection: 'row',
alignItems: 'center',
gap: spacing.sm,
padding: spacing.sm,
borderRadius: radii.card,
borderWidth: 1,
},
selectBtn: {
width: '48%',
flexGrow: 1,
minHeight: 44,
borderRadius: radii.control,
borderWidth: 1,
alignItems: 'center',
justifyContent: 'center',
},
chipSm: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 99, borderWidth: 1 },
chipMd: { paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: radii.control, borderWidth: 1 },
chipPill: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 99, borderWidth: 1 },
progressTrack: { height: 6, borderRadius: 99, overflow: 'hidden' },
progressFill: { height: '100%', borderRadius: 99 },
stepBadge: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
moodRow: { flexDirection: 'row', gap: 6 },
moodCard: { flex: 1, borderRadius: radii.control, borderWidth: 1, paddingVertical: spacing.xs, alignItems: 'center' },
ratingBtn: { width: 36, height: 36, borderRadius: radii.control, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
radioRow: {
flexDirection: 'row',
alignItems: 'center',
justifyContent: 'space-between',
minHeight: 44,
paddingHorizontal: spacing.sm,
paddingVertical: spacing.xs,
borderRadius: radii.control,
borderWidth: 1,
},
radioDot: { width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
confirmCircle: { width: 80, height: 80, borderRadius: radii.xl, alignItems: 'center', justifyContent: 'center' },
goalBadge: {
width: 60,
height: 60,
borderRadius: 30,
borderWidth: 4,
alignItems: 'center',
justifyContent: 'center',
},
calRow: { flexDirection: 'row', marginBottom: 6 },
calHeadCell: { flex: 1, textAlign: 'center', fontSize: 10, fontWeight: '600' },
calGrid: { flexDirection: 'row', flexWrap: 'wrap' },
calCell: {
width: '14.285%',
height: 48,
borderRadius: radii.control,
borderWidth: 1,
alignItems: 'center',
justifyContent: 'center',
},
calendarDot: { width: 5, height: 5, borderRadius: 3, marginTop: 1 },
calendarDotSpacer: { width: 5, height: 5, marginTop: 1 },
chartBox: { borderRadius: radii.control, padding: spacing.sm },
barTrack: { flex: 1, height: 8, borderRadius: 99, overflow: 'hidden' },
barFill: { height: '100%', borderRadius: 99 },
summaryBox: { padding: spacing.sm, borderRadius: radii.control, borderWidth: 1 },
settingRow: {
flexDirection: 'row',
alignItems: 'center',
justifyContent: 'space-between',
padding: spacing.md,
gap: spacing.sm,
},
toast: {
position: 'absolute',
bottom: 74,
alignSelf: 'center',
paddingHorizontal: spacing.md,
paddingVertical: spacing.xs,
borderRadius: radii.control,
maxWidth: '90%',
},
lockScreen: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
pinGrid: { flexDirection: 'row', flexWrap: 'wrap', width: 256, gap: spacing.sm, justifyContent: 'center' },
pinKey: {
width: 74,
height: 56,
borderRadius: radii.control,
borderWidth: 1,
alignItems: 'center',
justifyContent: 'center',
},
});
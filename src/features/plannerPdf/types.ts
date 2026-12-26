export type PlanCategory = 'task' | 'class' | 'exam' | 'vacation' | 'activity';
export type PlanStatus = 'completed' | 'missed' | 'upcoming';

export interface PdfStudyPlan {
  id: string | number;
  date: string; // YYYY-MM-DD
  category: PlanCategory;
  title: string;
  subject: string;
  schedule: string; // e.g. 'One-time' | 'Daily' | 'Weekly'
  taskType: string; // e.g. 'Revision' | 'Core Study' | 'Mock Test'
  startTime: string; // e.g. '5:30 AM'
  endTime: string; // e.g. '11:55 AM'
  plannedMin: number;
  focusedMin: number;
  status: PlanStatus;
}

export type PdfScope = 'current' | 'dateRange';
export type PdfDateMode = 'single' | 'range';
export type PdfTemplate = 'schedule' | 'cards' | 'report' | 'calendar';
export type PdfPaperTheme = 'light' | 'dark';
export type PdfPageMode = 'paginated' | 'continuous';

export interface PdfPaperOptions {
  analytics: boolean;
  metaCols: boolean;
  checkboxes: boolean;
  branding: boolean;
}

export interface PdfStudioOpenOptions {
  scope?: 'current' | 'dateRange' | 'day' | 'month';
  dateMode?: PdfDateMode;
  singleDay?: string;
  fromDate?: string;
  toDate?: string;
  template?: PdfTemplate;
  openPreview?: boolean;
}

export interface PlannerActiveFilterContext {
  mainView: 'calendar' | 'list';
  selectedDate: string; // YYYY-MM-DD
  listStatus: PlanStatus;
  listCategory: 'all' | PlanCategory;
  /** Current calendar display year & month (1-12) */
  displayYear: number;
  displayMonth: number;
}

export interface PdfStudioState {
  title: string;
  studentSubtitle: string;
  scope: PdfScope;
  dateMode: PdfDateMode;
  singleDate: string;
  fromDate: string;
  toDate: string;
  template: PdfTemplate;
  paperTheme: PdfPaperTheme;
  pageMode: PdfPageMode;
  options: PdfPaperOptions;
}

export const CATEGORY_META: Record<
  PlanCategory,
  { label: string; plural: string; color: string; bgSoft: string; textHex: string }
> = {
  task: {
    label: 'Task',
    plural: 'Tasks',
    color: '#3b82f6',
    bgSoft: 'rgba(59, 130, 246, 0.16)',
    textHex: '#60a5fa',
  },
  class: {
    label: 'Class',
    plural: 'Classes',
    color: '#10b981',
    bgSoft: 'rgba(16, 185, 129, 0.16)',
    textHex: '#34d399',
  },
  exam: {
    label: 'Exam',
    plural: 'Exams',
    color: '#f97316',
    bgSoft: 'rgba(249, 115, 22, 0.16)',
    textHex: '#fb923c',
  },
  vacation: {
    label: 'Vacation',
    plural: 'Vacations',
    color: '#a855f7',
    bgSoft: 'rgba(168, 85, 247, 0.16)',
    textHex: '#c084fc',
  },
  activity: {
    label: 'Activity',
    plural: 'Activities',
    color: '#14b8a6',
    bgSoft: 'rgba(20, 184, 166, 0.16)',
    textHex: '#2dd4bf',
  },
};

export interface StudioThemePalette {
  isDark: boolean;
  bg: string;
  surface: string;
  card: string;
  elevated: string;
  border: string;
  accent: string;
  accentSoft: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  previewBg: string;
}

export const DARK_STUDIO_PALETTE: StudioThemePalette = {
  isDark: true,
  bg: '#0c1018',
  surface: '#141a26',
  card: '#182030',
  elevated: '#1f293d',
  border: '#27324a',
  accent: '#5b8ef4',
  accentSoft: 'rgba(34, 51, 84, 0.85)',
  text: '#f8fafc',
  textSecondary: '#cbd5e1',
  textMuted: '#94a3b8',
  previewBg: '#090d14',
};

export const LIGHT_STUDIO_PALETTE: StudioThemePalette = {
  isDark: false,
  bg: '#f8fafc',
  surface: '#ffffff',
  card: '#f1f5f9',
  elevated: '#e2e8f0',
  border: '#cbd5e1',
  accent: '#2563eb',
  accentSoft: '#dbeafe',
  text: '#0f172a',
  textSecondary: '#334155',
  textMuted: '#64748b',
  previewBg: '#dce5f2',
};

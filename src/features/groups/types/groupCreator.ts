export type JoinMethod = 'instant' | 'approval';
export type GroupIconType = 'bitmoji' | 'image' | 'initials';
export type BitmojiCategory = 'All' | 'Scholars' | 'Vibes' | 'Heritage' | 'Focus';

export type BitmojiId =
  | 'sakha_owl'
  | 'ras_topper'
  | 'alan_turing'
  | 'night_coder'
  | 'chai_notes'
  | 'hawa_mahal'
  | 'library_fort'
  | 'focus_rocket'
  | 'constitution'
  | 'brain_spark'
  | 'science_lab'
  | 'gold_trophy';

export interface BitmojiItem {
  id: BitmojiId;
  name: string;
  category: Exclude<BitmojiCategory, 'All'>;
  quote: string;
  keywords: string;
}

export interface AuraOption {
  name: string;
  dot: string;
  lightGradient: [string, string];
  darkGradient: [string, string];
}

export interface CreateGroupFormState {
  step: 1 | 2 | 3;
  name: string;
  password: string;
  category: string | null;
  dailyGoal: number | null;
  capacity: number | null;
  intro: string;
  joinMethod: JoinMethod | null;
  iconType: 'bitmoji' | 'image' | null;
  bitmojiId: BitmojiId | null;
  auraIndex: number;
  imageUri: string | null;
  bitmojiFilter: BitmojiCategory;
}

export interface CreateGroupPayload {
  name: string;
  initials: string;
  password: string;
  category: string;
  dailyGoal: number;
  capacity: number;
  intro: string;
  joinMethod: JoinMethod;
  iconType: 'bitmoji' | 'image';
  bitmojiId: BitmojiId | null;
  auraIndex: number;
  imageUri: string | null;
}

export const INITIAL_FORM_STATE: CreateGroupFormState = {
  step: 1,
  name: '',
  password: '',
  category: null,
  dailyGoal: null,
  capacity: null,
  intro: '',
  joinMethod: null,
  iconType: null,
  bitmojiId: null,
  auraIndex: 0,
  imageUri: null,
  bitmojiFilter: 'All',
};

export const STUDY_CATEGORIES: string[] = [
  'State PSC · State Civil Services',
  'RPSC · RAS & Allied Services',
  'UPSC · Civil Services (CSE)',
  'SSC · CGL / CHSL / GD',
  'Banking · IBPS / SBI / RBI',
  'Teaching · REET / CTET / NET',
  'Railways · RRB NTPC / Group D',
  'NEET / JEE · Medical & Engg.',
  'Self Study · General Focus',
];

export const GOAL_PRESETS = [2, 4, 6, 7, 8, 10, 12] as const;
export const CAPACITY_PRESETS = [5, 10, 15, 20, 30, 50] as const;
export const BITMOJI_CATEGORIES: BitmojiCategory[] = ['All', 'Scholars', 'Vibes', 'Heritage', 'Focus'];

export const BITMOJI_AURAS: AuraOption[] = [
  { name: 'Teal',   dot: '#2B6E63', lightGradient: ['#D1FAE5', '#99F6E4'], darkGradient: ['#134E4A', '#022C22'] },
  { name: 'Sky',    dot: '#2563EB', lightGradient: ['#DBEAFE', '#C7D2FE'], darkGradient: ['#1E3A8A', '#1E1B4B'] },
  { name: 'Amber',  dot: '#D97706', lightGradient: ['#FEF3C7', '#FED7AA'], darkGradient: ['#78350F', '#431407'] },
  { name: 'Violet', dot: '#7C3AED', lightGradient: ['#F3E8FF', '#F5D0FE'], darkGradient: ['#581C87', '#4A044E'] },
  { name: 'Rose',   dot: '#E11D48', lightGradient: ['#FFE4E6', '#FBCFE8'], darkGradient: ['#881337', '#500724'] },
  { name: 'Night',  dot: '#1E293B', lightGradient: ['#1E293B', '#020617'], darkGradient: ['#1E293B', '#020617'] },
];

export const BITMOJI_LIBRARY: BitmojiItem[] = [
  { id: 'sakha_owl',    name: 'Sakha Owl',     category: 'Scholars', quote: 'Hoot! Ready for a deep focus sprint?',        keywords: 'owl mascot study sakha bird scholar' },
  { id: 'ras_topper',   name: 'RAS Topper',    category: 'Scholars', quote: 'Rank 1 mindset activated!',                   keywords: 'ias ras topper officer blazer student civil services' },
  { id: 'alan_turing',  name: 'Alan Turing',   category: 'Scholars', quote: 'Logic solves every syllabus chapter!',        keywords: 'alan turing math computer genius legend reference' },
  { id: 'night_coder',  name: 'Night Owl',     category: 'Vibes',    quote: 'Late-night revision mode: ON!',               keywords: 'night study headphones hoodie moon lofi focus' },
  { id: 'chai_notes',   name: 'Chai & Notes',  category: 'Vibes',    quote: 'Ek cup chai, 3 hours nonstop study!',         keywords: 'chai tea coffee kulhad break study vibes' },
  { id: 'hawa_mahal',   name: 'Jaipur Fort',   category: 'Heritage', quote: 'Rajasthan pride — RAS mission ready!',        keywords: 'jaipur rajasthan hawa mahal fort palace ras rpsc heritage' },
  { id: 'library_fort', name: 'Study Citadel', category: 'Heritage', quote: 'Build a fortress of daily discipline!',       keywords: 'castle fort citadel library building miniature reference' },
  { id: 'focus_rocket', name: 'Focus Rocket',  category: 'Focus',    quote: '3... 2... 1... Blast off to your goal!',      keywords: 'rocket space launch fast target focus boost' },
  { id: 'constitution', name: 'Polity Book',   category: 'Scholars', quote: 'Article by article, mastering Polity!',       keywords: 'book polity constitution upsc ras law notes' },
  { id: 'brain_spark',  name: 'Genius Spark',  category: 'Focus',    quote: 'High-retention neural focus mode!',           keywords: 'brain bulb idea smart genius memory focus' },
  { id: 'science_lab',  name: 'Science Wiz',   category: 'Focus',    quote: 'Experimenting with peak productivity!',       keywords: 'science potion flask lab neet jee chemistry physics' },
  { id: 'gold_trophy',  name: 'Topper Cup',    category: 'Vibes',    quote: 'Consistency wins the championship!',          keywords: 'trophy cup gold winner rank topper medal champion' },
];

export const getGroupInitials = (name: string): string => {
  const clean = (name || '').trim();
  if (!clean) return 'SS';
  const words = clean.split(/\s+/);
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  return clean.slice(0, 2).toUpperCase();
};

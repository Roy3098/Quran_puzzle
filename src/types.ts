export type NavTab = 'home' | 'learn' | 'stats' | 'awards' | 'profile';

export type BrowseMode = 'juz' | 'surah' | 'page';

export type ThemeMode = 'auto' | 'light' | 'dark';

export type AvatarId =
  | 'crescent'
  | 'star8'
  | 'mosque'
  | 'book'
  | 'sprout'
  | 'flame'
  | 'trophy'
  | 'target';

export type IconName =
  | AvatarId
  | 'home'
  | 'book'
  | 'chart'
  | 'award'
  | 'user'
  | 'users'
  | 'star'
  | 'check'
  | 'checkc'
  | 'back'
  | 'refresh'
  | 'heart'
  | 'heartoff'
  | 'bulb'
  | 'play'
  | 'pause'
  | 'calendar'
  | 'clock'
  | 'type'
  | 'crown'
  | 'shield'
  | 'list'
  | 'grid'
  | 'eye'
  | 'eyeoff'
  | 'headset'
  | 'lock'
  | 'plus'
  | 'trash'
  | 'logout'
  | 'mail'
  | 'key';

export interface Profile {
  name: string;
  av: AvatarId;
  target: number;
  sound: boolean;
  theme: ThemeMode;
  fs: number;
  last: number;
  perfect: number;
  badges: string[];
  rq: string;
  isPublic: boolean;
}

export type ProjectStatus = 'aktif' | 'jeda' | 'selesai';

export interface MemorizationProject {
  id: string;
  userId: string;
  title: string;
  startPage: number;
  endPage: number;
  notes: string;
  status: ProjectStatus;
}

export interface PublicUserProfile {
  uid: string;
  displayName: string;
  avatar: AvatarId;
  level: number;
  pagesDone: number;
  totalStars: number;
  target: number;
  isPublic: boolean;
}

export interface DailyEntry {
  w: number;
  c: number;
  x: number;
  s: number;
  p: number;
  t: number;
}

export type DailyLog = Record<string, DailyEntry>;

export interface ProgressStore {
  [key: string]: number | boolean | string | undefined;
  mode?: BrowseMode;
  rd?: boolean;
}

export interface AyahRef {
  s: number;
  i: number;
  t: string;
}

export interface LevelsContext {
  title: string;
  sub: string;
  juz?: number;
  surah?: number;
  pages: number[];
}

export interface WordItem {
  t: string;
  a: number;
  s: number;
  last: boolean;
}

export interface LineToken {
  w: number;
  m?: number;
}

export type MushafRow =
  | { k: 'hd'; s: number }
  | { k: 'bs' }
  | { k: 'tx'; it: LineToken[]; tot: number; n: number; ln: LineToken[][] };

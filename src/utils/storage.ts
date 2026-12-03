import type {
  AvatarId,
  DailyEntry,
  DailyLog,
  IconName,
  Profile,
  ProgressStore,
} from '../types';
import { JP, rng } from './quran';

export const HARI = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'] as const;

export const AVS: [AvatarId, string][] = [
  ['crescent', '#0e9f7e'],
  ['star8', '#d99a2b'],
  ['mosque', '#2f6fd1'],
  ['book', '#7a54c9'],
  ['sprout', '#3aa35c'],
  ['flame', '#e2603f'],
  ['trophy', '#b9801a'],
  ['target', '#d1456b'],
];

export const DEF_PROFILE: Profile = {
  name: 'Sahabat',
  av: 'crescent',
  target: 50,
  sound: true,
  theme: 'auto',
  fs: 1,
  last: 0,
  perfect: 0,
  miniGameScore: 0,
  badges: [],
  rq: 'Alafasy_128kbps',
  isPublic: true,
};

export function loadLS<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

export function saveAll(st: ProgressStore, P: Profile, log: DailyLog): void {
  try {
    localStorage.setItem('sa3', JSON.stringify(st));
    localStorage.setItem('sa4p', JSON.stringify(P));
    localStorage.setItem('sa4l', JSON.stringify(log));
  } catch {
    // Ignore quota or storage restriction errors
  }
}

export const dk = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const ago = (n: number): Date => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d;
};

export const zeroDay = (): DailyEntry => ({ w: 0, c: 0, x: 0, s: 0, p: 0, t: 0 });

export const getDay = (log: DailyLog, k: string): DailyEntry => log[k] || zeroDay();

export const sumField = (log: DailyLog, f: keyof DailyEntry): number =>
  Object.values(log).reduce((acc, d) => acc + (d[f] || 0), 0);

export const doneCount = (st: ProgressStore, pages: number[]): number =>
  pages.filter((p) => Boolean(st[p])).length;

export const pagesDone = (st: ProgressStore): number => doneCount(st, rng(1, 604));

export const totalXp = (log: DailyLog): number => sumField(log, 's');

export const levelOf = (xp: number): number => 1 + Math.floor(xp / 500);

export function calcStreak(log: DailyLog): number {
  let n = 0;
  let i = getDay(log, dk(ago(0))).w > 0 ? 0 : 1;
  while (getDay(log, dk(ago(i))).w > 0) {
    n++;
    i++;
  }
  return n;
}

export function calcBestStreak(log: DailyLog): number {
  const ks = Object.keys(log)
    .filter((k) => log[k].w > 0)
    .sort();
  let b = 0;
  let c = 0;
  let pv: Date | null = null;
  for (const k of ks) {
    const d = new Date(`${k}T00:00:00`);
    c = pv && Math.round((d.getTime() - pv.getTime()) / 864e5) === 1 ? c + 1 : 1;
    pv = d;
    b = Math.max(b, c);
  }
  return b;
}

export const pct = (c: number, x: number): number | null =>
  c + x ? Math.round((c / (c + x)) * 100) : null;

export const accN = (log: DailyLog, n: number): number | null => {
  let c = 0;
  let x = 0;
  for (let i = 0; i < n; i++) {
    const d = getDay(log, dk(ago(i)));
    c += d.c;
    x += d.x;
  }
  return pct(c, x);
};

export function nextUnfinishedPage(st: ProgressStore, last: number): number {
  if (last && !st[last]) return last;
  for (let i = (last || 0) + 1; i <= 604; i++) {
    if (!st[i]) return i;
  }
  for (let i = 1; i <= 604; i++) {
    if (!st[i]) return i;
  }
  return 1;
}

export interface BadgeCtx {
  w: number;
  pd: number;
  bs: number;
  perfect: number;
  acc: number;
  jd: number;
  lv: number;
  juz30Done: boolean;
}

export interface BadgeDef {
  id: string;
  icon: IconName;
  name: string;
  desc: string;
  check: (c: BadgeCtx) => boolean;
}

export const BADGES: BadgeDef[] = [
  {
    id: 'first_step',
    icon: 'sprout',
    name: 'Langkah Pertama',
    desc: 'Selesaikan 1 halaman',
    check: (c) => c.pd >= 1,
  },
  {
    id: 'streak_3',
    icon: 'flame',
    name: 'Rajin 3 Hari',
    desc: 'Belajar 3 hari beruntun',
    check: (c) => c.bs >= 3,
  },
  {
    id: 'streak_7',
    icon: 'calendar',
    name: 'Istiqamah 7 hari',
    desc: 'Belajar 7 hari beruntun',
    check: (c) => c.bs >= 7,
  },
  {
    id: 'thousand_words',
    icon: 'type',
    name: 'Seribu Kata',
    desc: 'Susun 1.000 kata',
    check: (c) => c.w >= 1000,
  },
  {
    id: 'ten_pages',
    icon: 'book',
    name: 'Sepuluh Halaman',
    desc: 'Selesaikan 10 halaman',
    check: (c) => c.pd >= 10,
  },
  {
    id: 'perfect_page',
    icon: 'target',
    name: 'Sempurna',
    desc: 'Satu halaman tanpa salah',
    check: (c) => c.perfect >= 1,
  },
  {
    id: 'one_juz',
    icon: 'award',
    name: 'Satu Juz',
    desc: 'Selesaikan semua halaman satu juz',
    check: (c) => c.jd >= 1,
  },
  {
    id: 'juz_amma',
    icon: 'mosque',
    name: 'Juz ‘Amma',
    desc: 'Selesaikan Juz 30',
    check: (c) => c.juz30Done,
  },
  {
    id: 'accurate_95',
    icon: 'checkc',
    name: 'Teliti 95%',
    desc: 'Akurasi 95% (min. 200 kata)',
    check: (c) => c.w >= 200 && c.acc >= 95,
  },
  {
    id: 'level_5',
    icon: 'crown',
    name: 'Level 5',
    desc: 'Capai level 5',
    check: (c) => c.lv >= 5,
  },
];

export function computeBadgeCtx(st: ProgressStore, P: Profile, log: DailyLog): BadgeCtx {
  const tc = sumField(log, 'c');
  const tx = sumField(log, 'x');
  return {
    w: sumField(log, 'w'),
    pd: pagesDone(st),
    bs: calcBestStreak(log),
    perfect: P.perfect,
    acc: pct(tc, tx) || 0,
    jd: JP.filter((ps) => doneCount(st, ps) === ps.length).length,
    lv: levelOf(totalXp(log)),
    juz30Done: doneCount(st, JP[29]) === JP[29].length,
  };
}

export function applyTheme(theme: Profile['theme'], fs: number): void {
  const r = document.documentElement;
  if (theme === 'auto') r.removeAttribute('data-theme');
  else r.setAttribute('data-theme', theme);
  r.style.setProperty('--fs', String(fs));
}

let audioCtx: AudioContext | null = null;
export function playTone(enabled: boolean, freq: number, dur = 0.12): void {
  if (!enabled) return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!audioCtx) audioCtx = new AudioCtx();
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.frequency.value = freq;
    g.gain.value = 0.08;
    o.connect(g);
    g.connect(audioCtx.destination);
    o.start();
    g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
    o.stop(audioCtx.currentTime + dur);
  } catch {
    // Ignore WebAudio restrictions
  }
}

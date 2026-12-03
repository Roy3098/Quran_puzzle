import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import type { AyahRef, IconName, MemorizationProject, ProgressStore } from '../types';
import { ALL, AR, JP, JS, PSU, Q, SP, ar, ord, pageAyahs, rng, sName, toks } from '../utils/quran';
import { Icon } from './Icons';

export type MiniGameType =
  | 'puzzle_ayat'
  | 'tebak_surat'
  | 'tebak_ayat'
  | 'ujung_ayat'
  | 'tebak_fakta';
type QuizSource = 'hafalan' | 'surat' | 'halaman' | 'juz30' | 'semua';

interface QuizOption {
  label: string;
  sub?: string;
  isArabic?: boolean;
}

interface PuzzleToken {
  wordIndex: number;
  text: string;
  isBlank: boolean;
}

interface PuzzleData {
  tokens: PuzzleToken[];
  blankIndices: number[];
  pieces: { id: number; text: string }[];
  fullAyah: string;
}

interface QuizQuestion {
  key: string;
  prompt: string;
  arabicPrompt?: string;
  surahNum?: number;
  ayahNum?: number;
  options: QuizOption[];
  correctIndex: number;
  explanation: string;
  puzzle?: PuzzleData;
}

interface QuizPool {
  ayahs: AyahRef[];
  surahs: number[];
}

interface DragState {
  pieceId: number;
  text: string;
  fromSlot: number | null;
  startX: number;
  startY: number;
  x: number;
  y: number;
  active: boolean;
}

interface MiniGamesViewProps {
  st: ProgressStore;
  projects: MemorizationProject[];
  qari: string;
  bestMiniGameScore: number;
  activeType?: MiniGameType | null;
  onChangeActiveType?: (type: MiniGameType | null) => void;
  onRecordAnswer: (correct: boolean, starsEarned: number) => void;
  onFinishGame: (roundScore: number) => void;
  onPlayTone: (freq: number, dur?: number) => void;
  onGoLearn: () => void;
  onToast: (msg: string) => void;
}

const TOTAL_QUESTIONS = 10;
const MAX_HEARTS = 3;

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function juzOfAyah(s: number, a: number): number {
  const o = ord(s, a);
  let j = 1;
  while (j < 30 && JS[j] <= o) j++;
  return j;
}

function pickBlankIndices(wordCount: number): number[] {
  let blankCount = 2;
  if (wordCount <= 4) blankCount = 2;
  else if (wordCount <= 6) blankCount = wordCount === 6 ? 3 : 2;
  else if (wordCount <= 10) blankCount = 3;
  else blankCount = 4;

  blankCount = Math.min(blankCount, Math.max(1, wordCount - 1));

  // Bagi kata menjadi beberapa zona agar kata yang terpotong tersebar merata di ayat
  const picked: number[] = [];
  for (let b = 0; b < blankCount; b++) {
    const start = Math.floor((b * wordCount) / blankCount);
    const end = Math.max(start + 1, Math.floor(((b + 1) * wordCount) / blankCount));
    const bucket = Array.from({ length: end - start }, (_, k) => start + k).filter(
      (idx) => !picked.includes(idx),
    );
    if (bucket.length > 0) {
      picked.push(pickRandom(bucket));
    }
  }

  return picked.sort((a, b) => a - b);
}

function buildPuzzleData(text: string): PuzzleData {
  const words = toks(text);
  const blankIndices = pickBlankIndices(words.length);
  const blankSet = new Set(blankIndices);

  const tokens: PuzzleToken[] = words.map((w, idx) => ({
    wordIndex: idx,
    text: w,
    isBlank: blankSet.has(idx),
  }));

  const missingWords = blankIndices.map((idx) => words[idx]);
  let shuffled = shuffle(missingWords);
  const hasDistinct = new Set(missingWords).size >= 2;
  if (hasDistinct && shuffled.every((w, i) => w === missingWords[i])) {
    shuffled = [...missingWords.slice(1), missingWords[0]];
  }

  return {
    tokens,
    blankIndices,
    pieces: shuffled.map((w, idx) => ({ id: idx + 1, text: w })),
    fullAyah: text,
  };
}

function getEligibleAyahs(gameType: MiniGameType, pool: QuizPool): AyahRef[] {
  if (gameType === 'puzzle_ayat') {
    const ideal = pool.ayahs.filter((a) => {
      const len = toks(a.t).length;
      return len >= 4 && len <= 16;
    });
    if (ideal.length > 0) return ideal;
    const min3 = pool.ayahs.filter((a) => toks(a.t).length >= 3);
    if (min3.length > 0) return min3;
    return pool.ayahs.filter((a) => toks(a.t).length >= 2);
  }
  if (gameType === 'tebak_ayat') {
    const withNext = pool.ayahs.filter((a) => a.i < Q[a.s - 1][1].length);
    return withNext.length > 0 ? withNext : pool.ayahs;
  }
  if (gameType === 'ujung_ayat') {
    const longPool = pool.ayahs.filter((a) => toks(a.t).length >= 4);
    if (longPool.length > 0) return longPool;
    return pool.ayahs.filter((a) => toks(a.t).length >= 2);
  }
  return pool.ayahs;
}

function buildQuestion(
  gameType: MiniGameType,
  pool: QuizPool,
  usedKeys: string[] = [],
  prevKey?: string,
): QuizQuestion {
  const pickDifferentAyah = (candidates: AyahRef[], keyPrefix = ''): AyahRef => {
    const unused = candidates.filter((a) => !usedKeys.includes(`${keyPrefix}${a.s}:${a.i}`));
    const source = unused.length > 0 ? unused : candidates;
    if (source.length > 1 && prevKey) {
      const filtered = source.filter((a) => `${keyPrefix}${a.s}:${a.i}` !== prevKey);
      if (filtered.length > 0) return pickRandom(filtered);
    }
    return pickRandom(source);
  };

  if (gameType === 'puzzle_ayat') {
    const scopedEligible = getEligibleAyahs('puzzle_ayat', pool);
    const candidates =
      scopedEligible.length > 0
        ? scopedEligible
        : ALL.filter((a) => {
            const len = toks(a.t).length;
            return len >= 4 && len <= 12;
          });

    const chosen = pickDifferentAyah(candidates, 'puz:');
    const puzzle = buildPuzzleData(chosen.t);

    return {
      key: `puz:${chosen.s}:${chosen.i}`,
      prompt: `Seret atau ketuk kata yang hilang untuk melengkapi ${sName(chosen.s)} ayat ${chosen.i}:`,
      surahNum: chosen.s,
      ayahNum: chosen.i,
      options: [],
      correctIndex: 0,
      explanation: `Ayat lengkap Surat ${sName(chosen.s)} ayat ${chosen.i}: ${chosen.t}`,
      puzzle,
    };
  }

  if (gameType === 'tebak_surat') {
    const longPool = pool.ayahs.filter((a) => toks(a.t).length >= 4);
    const mediumPool = pool.ayahs.filter((a) => toks(a.t).length >= 2);
    const candidates = longPool.length > 0 ? longPool : mediumPool.length > 0 ? mediumPool : pool.ayahs;
    const chosen = pickDifferentAyah(candidates);

    const inScopeOtherSurahs = shuffle(pool.surahs.filter((s) => s !== chosen.s));
    const globalOtherSurahs = shuffle(
      Array.from({ length: 114 }, (_, i) => i + 1).filter(
        (s) => s !== chosen.s && !inScopeOtherSurahs.includes(s),
      ),
    );
    const wrongSurahs = [...inScopeOtherSurahs, ...globalOtherSurahs].slice(0, 3);
    const allChoices = shuffle([chosen.s, ...wrongSurahs]);

    return {
      key: `${chosen.s}:${chosen.i}`,
      prompt: 'Ayat berikut terdapat dalam surat apa?',
      arabicPrompt: chosen.t,
      surahNum: chosen.s,
      ayahNum: chosen.i,
      options: allChoices.map((s) => ({
        label: sName(s),
        sub: `Surat ke-${s} • ${AR[s - 1]}`,
      })),
      correctIndex: allChoices.indexOf(chosen.s),
      explanation: `Ini adalah Surat ${sName(chosen.s)} (${AR[chosen.s - 1]}) ayat ${chosen.i}.`,
    };
  }

  if (gameType === 'tebak_ayat') {
    const rawCandidates = pool.ayahs.filter((a) => a.i < Q[a.s - 1][1].length);
    const surahFallback = ALL.filter(
      (a) => pool.surahs.includes(a.s) && a.i < Q[a.s - 1][1].length,
    );
    const candidates =
      rawCandidates.length > 0
        ? rawCandidates
        : surahFallback.length > 0
          ? surahFallback
          : ALL.filter((a) => a.i < Q[a.s - 1][1].length);

    const current = pickDifferentAyah(candidates);
    const nextAyah = Q[current.s - 1][1][current.i];

    const sameSurahPool = shuffle(
      pool.ayahs.filter(
        (a) => a.s === current.s && a.i !== current.i + 1 && a.i !== current.i && a.t !== nextAyah,
      ),
    );
    const sameScopePool = shuffle(
      pool.ayahs.filter((a) => a.s !== current.s && a.t !== nextAyah && a.t !== current.t),
    );
    const globalPool = shuffle(
      ALL.filter((a) => a.t !== nextAyah && a.t !== current.t).slice(0, 300),
    );

    const distractors: string[] = [];
    for (const item of [...sameSurahPool, ...sameScopePool, ...globalPool]) {
      if (distractors.length >= 3) break;
      if (!distractors.includes(item.t)) distractors.push(item.t);
    }
    const allTexts = shuffle([nextAyah, ...distractors]);

    return {
      key: `${current.s}:${current.i}`,
      prompt: `Lanjutkan ayat berikut (Surat ${sName(current.s)} ayat ${current.i}):`,
      arabicPrompt: current.t,
      surahNum: current.s,
      ayahNum: current.i,
      options: allTexts.map((t) => ({ label: t, isArabic: true })),
      correctIndex: allTexts.indexOf(nextAyah),
      explanation: `Ayat berikutnya adalah ayat ke-${current.i + 1} dalam Surat ${sName(current.s)}.`,
    };
  }

  if (gameType === 'ujung_ayat') {
    const longPool = pool.ayahs.filter((a) => toks(a.t).length >= 5);
    const medPool = pool.ayahs.filter((a) => toks(a.t).length >= 3);
    const minPool = pool.ayahs.filter((a) => toks(a.t).length >= 2);
    const candidates =
      longPool.length > 0
        ? longPool
        : medPool.length > 0
          ? medPool
          : minPool.length > 0
            ? minPool
            : ALL.filter((a) => toks(a.t).length >= 5);

    const chosen = pickDifferentAyah(candidates);
    const words = toks(chosen.t);
    const closingWord = words[words.length - 1];
    const maskedPrompt = `${words.slice(0, -1).join(' ')}  [ . . . ]`;

    const scopedEndings = shuffle(
      Array.from(
        new Set(
          pool.ayahs
            .map((a) => {
              const ws = toks(a.t);
              return ws[ws.length - 1];
            })
            .filter((w) => w && w !== closingWord),
        ),
      ),
    );

    const otherEndings = scopedEndings.slice(0, 3);
    let safety = 0;
    while (otherEndings.length < 3 && safety < 200) {
      safety++;
      const rnd = toks(pickRandom(ALL).t);
      const w = rnd[rnd.length - 1];
      if (w && w !== closingWord && !otherEndings.includes(w)) {
        otherEndings.push(w);
      }
    }

    const allWords = shuffle([closingWord, ...otherEndings]);
    return {
      key: `${chosen.s}:${chosen.i}`,
      prompt: `Lengkapi kata penutup ayat berikut (${sName(chosen.s)}:${chosen.i}):`,
      arabicPrompt: maskedPrompt,
      surahNum: chosen.s,
      ayahNum: chosen.i,
      options: allWords.map((w) => ({ label: w, isArabic: true })),
      correctIndex: allWords.indexOf(closingWord),
      explanation: `Kata penutup ayat ini adalah "${closingWord}" (${sName(chosen.s)} ayat ${chosen.i}).`,
    };
  }

  const surahsBelow114 = pool.surahs.filter((s) => s < 114);
  const availableKinds = [0, 1, 3];
  if (surahsBelow114.length > 0) availableKinds.push(2);
  const kind = pickRandom(availableKinds);

  if (kind === 0) {
    const chosen = pickDifferentAyah(pool.ayahs, 'juz:');
    const j = juzOfAyah(chosen.s, chosen.i);
    const wrongJuz = shuffle(
      Array.from({ length: 30 }, (_, i) => i + 1).filter((n) => n !== j),
    ).slice(0, 3);
    const allJuz = shuffle([j, ...wrongJuz]);
    return {
      key: `juz:${chosen.s}:${chosen.i}`,
      prompt: `Ayat dari Surat ${sName(chosen.s)}:${chosen.i} ini berada di Juz berapa?`,
      arabicPrompt: chosen.t,
      surahNum: chosen.s,
      ayahNum: chosen.i,
      options: allJuz.map((n) => ({ label: `Juz ${n}` })),
      correctIndex: allJuz.indexOf(j),
      explanation: `Surat ${sName(chosen.s)} ayat ${chosen.i} terletak di Juz ${j}.`,
    };
  }

  if (kind === 1) {
    const s = pickRandom(pool.surahs);
    const count = Q[s - 1][1].length;
    const offsets = shuffle([-6, -3, -2, 2, 3, 5, 8]).filter((d) => count + d > 2);
    const wrongs: number[] = [];
    for (const d of offsets) {
      if (wrongs.length < 3 && !wrongs.includes(count + d)) wrongs.push(count + d);
    }
    const allCounts = shuffle([count, ...wrongs]);
    return {
      key: `cnt:${s}`,
      prompt: `Surat ${sName(s)} (${AR[s - 1]}) terdiri dari berapa ayat?`,
      options: allCounts.map((c) => ({ label: `${c} ayat` })),
      correctIndex: allCounts.indexOf(count),
      explanation: `Surat ${sName(s)} adalah surat ke-${s} yang berjumlah ${count} ayat.`,
    };
  }

  if (kind === 2) {
    const s = pickRandom(surahsBelow114);
    const nextS = s + 1;
    const inScopeWrong = shuffle(pool.surahs.filter((n) => n !== nextS && n !== s));
    const globalWrong = shuffle(
      Array.from({ length: 114 }, (_, i) => i + 1).filter(
        (n) => n !== nextS && n !== s && !inScopeWrong.includes(n),
      ),
    );
    const wrongSurahs = [...inScopeWrong, ...globalWrong].slice(0, 3);
    const allSurahs = shuffle([nextS, ...wrongSurahs]);
    return {
      key: `next:${s}`,
      prompt: `Surat apakah yang berada tepat setelah Surat ${sName(s)} (${AR[s - 1]})?`,
      options: allSurahs.map((n) => ({ label: sName(n), sub: AR[n - 1] })),
      correctIndex: allSurahs.indexOf(nextS),
      explanation: `Setelah Surat ${sName(s)} (ke-${s}) adalah Surat ${sName(nextS)} (ke-${nextS}).`,
    };
  }

  const s = pickRandom(pool.surahs);
  const startPg = SP[s][0];
  const wrongPgs = shuffle([-12, -5, 4, 9, 15])
    .map((d) => startPg + d)
    .filter((p) => p >= 1 && p <= 604 && p !== startPg)
    .slice(0, 3);
  while (wrongPgs.length < 3) {
    const rnd = 1 + Math.floor(Math.random() * 604);
    if (rnd !== startPg && !wrongPgs.includes(rnd)) wrongPgs.push(rnd);
  }
  const allPgs = shuffle([startPg, ...wrongPgs]);
  return {
    key: `pg:${s}`,
    prompt: `Pada halaman mushaf ke berapa Surat ${sName(s)} (${AR[s - 1]}) dimulai?`,
    options: allPgs.map((p) => ({ label: `Halaman ${p}` })),
    correctIndex: allPgs.indexOf(startPg),
    explanation: `Surat ${sName(s)} dimulai pada halaman mushaf ${startPg}.`,
  };
}

const GAME_CARDS: {
  id: MiniGameType;
  title: string;
  desc: string;
  icon: IconName;
  accent: string;
}[] = [
  {
    id: 'puzzle_ayat',
    title: 'Puzzle Al-Qur’an',
    desc: 'Seret dan pasang kata yang terpotong pada ayat agar kembali utuh.',
    icon: 'puzzle',
    accent: '#ff7a00',
  },
  {
    id: 'tebak_surat',
    title: 'Tebak Surat',
    desc: 'Baca atau dengarkan potongan ayat, lalu tebak nama suratnya.',
    icon: 'quran',
    accent: '#7cb518',
  },
  {
    id: 'tebak_ayat',
    title: 'Tebak Lanjutan Ayat',
    desc: 'Pilih ayat berikutnya yang tepat sesuai urutan mushaf.',
    icon: 'book',
    accent: '#f5b800',
  },
  {
    id: 'ujung_ayat',
    title: 'Lengkapi Ujung Ayat',
    desc: 'Tebak kata penutup ayat (fashilah) yang tersembunyi.',
    icon: 'target',
    accent: '#4a9be0',
  },
  {
    id: 'tebak_fakta',
    title: 'Tebak Juz & Fakta',
    desc: 'Tebak-tebakan posisi juz, jumlah ayat, urutan surat, dan halaman.',
    icon: 'star8',
    accent: '#8b5cf6',
  },
];

const p3 = (n: number) => String(n).padStart(3, '0');

export function MiniGamesView({
  st,
  projects,
  qari,
  bestMiniGameScore,
  activeType: controlledActiveType,
  onChangeActiveType,
  onRecordAnswer,
  onFinishGame,
  onPlayTone,
  onGoLearn,
  onToast,
}: MiniGamesViewProps) {
  const [quizSource, setQuizSource] = useState<QuizSource>('hafalan');
  const [selectedSurah, setSelectedSurah] = useState<number>(1);
  const [selectedPage, setSelectedPage] = useState<number>(1);
  const [internalActiveType, setInternalActiveType] = useState<MiniGameType | null>(null);
  const activeType = controlledActiveType !== undefined ? controlledActiveType : internalActiveType;
  const setActiveType = useCallback(
    (next: MiniGameType | null) => {
      if (onChangeActiveType) onChangeActiveType(next);
      else setInternalActiveType(next);
    },
    [onChangeActiveType],
  );
  const [roundTotal, setRoundTotal] = useState<number>(TOTAL_QUESTIONS);
  const [questionIdx, setQuestionIdx] = useState(0);
  const [question, setQuestion] = useState<QuizQuestion | null>(null);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [placedPieces, setPlacedPieces] = useState<Record<number, number>>({});
  const [hearts, setHearts] = useState(MAX_HEARTS);
  const [puzzleHints, setPuzzleHints] = useState(3);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [finished, setFinished] = useState(false);

  const [dragState, setDragState] = useState<DragState | null>(null);
  const [hoveredSlot, setHoveredSlot] = useState<number | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const usedKeysRef = useRef<string[]>([]);
  const slotRefs = useRef<Record<number, HTMLElement | null>>({});
  const dragRef = useRef<DragState | null>(null);
  const hoveredSlotRef = useRef<number | null>(null);
  const suppressClickRef = useRef(false);
  const placedPiecesRef = useRef(placedPieces);
  placedPiecesRef.current = placedPieces;

  // Kumpulkan halaman dari halaman selesai (st) + proyek hafalan (aktif/selesai)
  const { userPages, userPool, juz30Pool, allPool } = useMemo(() => {
    const pageSet = new Set<number>();
    for (let p = 1; p <= 604; p++) {
      if (st[p]) pageSet.add(p);
    }

    const activeProjects = projects.filter((pr) => pr.status !== 'jeda');
    const sourceProjects = activeProjects.length > 0 ? activeProjects : projects;
    for (const pr of sourceProjects) {
      for (const p of rng(pr.startPage, pr.endPage)) {
        pageSet.add(p);
      }
    }

    const sortedUserPages = Array.from(pageSet).sort((a, b) => a - b);

    const buildPoolFromPages = (pages: number[]): QuizPool => {
      const ayahMap = new Map<string, AyahRef>();
      const surahSet = new Set<number>();
      for (const p of pages) {
        PSU[p].forEach((s) => surahSet.add(s));
        for (const a of pageAyahs(p)) {
          ayahMap.set(`${a.s}:${a.i}`, a);
        }
      }
      return {
        ayahs: Array.from(ayahMap.values()),
        surahs: Array.from(surahSet).sort((a, b) => a - b),
      };
    };

    const juz30Pages = [1, ...JP[29]];
    const j30 = buildPoolFromPages(juz30Pages);
    const uPool = sortedUserPages.length > 0 ? buildPoolFromPages(sortedUserPages) : j30;

    return {
      userPages: sortedUserPages,
      userPool: uPool,
      juz30Pool: j30,
      allPool: {
        ayahs: ALL,
        surahs: Array.from({ length: 114 }, (_, i) => i + 1),
      } as QuizPool,
    };
  }, [st, projects]);

  const surahPool = useMemo<QuizPool>(
    () => ({
      ayahs: ALL.filter((a) => a.s === selectedSurah),
      surahs: [selectedSurah],
    }),
    [selectedSurah],
  );

  const pagePool = useMemo<QuizPool>(() => {
    const safePg = Math.max(1, Math.min(604, selectedPage));
    return {
      ayahs: pageAyahs(safePg),
      surahs: PSU[safePg],
    };
  }, [selectedPage]);

  const activePool = useMemo(() => {
    if (quizSource === 'hafalan') return userPool;
    if (quizSource === 'surat') return surahPool;
    if (quizSource === 'halaman') return pagePool;
    if (quizSource === 'juz30') return juz30Pool;
    return allPool;
  }, [quizSource, userPool, surahPool, pagePool, juz30Pool, allPool]);

  const scopeBadgeLabel = useMemo(() => {
    if (quizSource === 'hafalan') {
      return userPages.length > 0 ? 'Dari Hafalan Saya' : 'Starter Juz 30';
    }
    if (quizSource === 'surat') {
      return `Surat ${sName(selectedSurah)}`;
    }
    if (quizSource === 'halaman') {
      return `Halaman ${selectedPage}`;
    }
    if (quizSource === 'juz30') return 'Juz ‘Amma';
    return 'Semua Al-Qur’an';
  }, [quizSource, userPages.length, selectedSurah, selectedPage]);

  const memorizedSurahNames = useMemo(() => {
    const names = userPool.surahs.map((s) => sName(s));
    if (names.length <= 4) return names.join(', ');
    return `${names.slice(0, 4).join(', ')} (+${names.length - 4} lainnya)`;
  }, [userPool.surahs]);

  const pageSurahSummary = useMemo(() => {
    const names = PSU[selectedPage].map((s) => sName(s)).join(', ');
    return `Surat ${names} • ${pagePool.ayahs.length} ayat`;
  }, [selectedPage, pagePool.ayahs.length]);

  const stopQuizAudio = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
    }
  }, []);

  useEffect(() => {
    if (!activeType) {
      stopQuizAudio();
    }
  }, [activeType, stopQuizAudio]);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const playQuestionAudio = (s?: number, a?: number) => {
    if (!s || !a) return;
    if (!audioRef.current) audioRef.current = new Audio();
    const au = audioRef.current;
    au.pause();
    au.src = `https://everyayah.com/data/${qari}/${p3(s)}${p3(a)}.mp3`;
    au.play().catch(() => {
      onToast('Audio ayat tidak dapat diputar saat ini.');
    });
  };

  const getRoundLength = useCallback(
    (type: MiniGameType, pool: QuizPool) => {
      if (quizSource !== 'surat' && quizSource !== 'halaman') return TOTAL_QUESTIONS;
      if (type === 'tebak_fakta') return TOTAL_QUESTIONS;
      const eligible = getEligibleAyahs(type, pool);
      if (eligible.length === 0) return TOTAL_QUESTIONS;
      return Math.min(TOTAL_QUESTIONS, Math.max(1, eligible.length));
    },
    [quizSource],
  );

  const startGame = (type: MiniGameType) => {
    stopQuizAudio();
    usedKeysRef.current = [];
    const total = getRoundLength(type, activePool);
    const firstQ = buildQuestion(type, activePool, []);
    usedKeysRef.current = [firstQ.key];

    setActiveType(type);
    setRoundTotal(total);
    setQuestionIdx(0);
    setQuestion(firstQ);
    setSelectedIdx(null);
    setPlacedPieces({});
    setDragState(null);
    dragRef.current = null;
    setHoveredSlot(null);
    hoveredSlotRef.current = null;
    setHearts(MAX_HEARTS);
    setPuzzleHints(3);
    setScore(0);
    setStreak(0);
    setCorrectCount(0);
    setFinished(false);
  };

  const handleSelectOption = (idx: number) => {
    if (!question || selectedIdx !== null || finished) return;
    setSelectedIdx(idx);
    const isCorrect = idx === question.correctIndex;

    if (isCorrect) {
      const nextStreak = streak + 1;
      const earned = 15 + (nextStreak >= 3 ? 5 : 0);
      setStreak(nextStreak);
      setScore((s) => s + earned);
      setCorrectCount((c) => c + 1);
      onPlayTone(680, 0.09);
      onRecordAnswer(true, earned);
    } else {
      setStreak(0);
      setHearts((h) => Math.max(0, h - 1));
      onPlayTone(175, 0.18);
      onRecordAnswer(false, 0);
    }
  };

  const handlePlacePuzzlePiece = (pieceId: number) => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    if (!question?.puzzle || selectedIdx !== null || finished) return;
    const { blankIndices } = question.puzzle;
    const existingSlot = Object.entries(placedPieces).find(([, pid]) => pid === pieceId)?.[0];
    if (existingSlot !== undefined) {
      setPlacedPieces((prev) => {
        const next = { ...prev };
        delete next[Number(existingSlot)];
        return next;
      });
      return;
    }
    const nextEmptySlot = blankIndices.find((slotIdx) => placedPieces[slotIdx] == null);
    if (nextEmptySlot !== undefined) {
      setPlacedPieces((prev) => ({ ...prev, [nextEmptySlot]: pieceId }));
      onPlayTone(540, 0.05);
    }
  };

  const handleRemovePuzzleSlot = (slotIdx: number) => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    if (selectedIdx !== null || finished || placedPieces[slotIdx] == null) return;
    setPlacedPieces((prev) => {
      const next = { ...prev };
      delete next[slotIdx];
      return next;
    });
  };

  // Pointer-based Drag & Drop (bekerja mulus di layar sentuh mobile maupun mouse desktop)
  const findHoveredSlot = useCallback(
    (clientX: number, clientY: number): number | null => {
      if (!question?.puzzle) return null;
      for (const slotIdx of question.puzzle.blankIndices) {
        const el = slotRefs.current[slotIdx];
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        const pad = 12;
        if (
          clientX >= rect.left - pad &&
          clientX <= rect.right + pad &&
          clientY >= rect.top - pad &&
          clientY <= rect.bottom + pad
        ) {
          return slotIdx;
        }
      }
      return null;
    },
    [question],
  );

  const startPointerDrag = (
    e: ReactPointerEvent<HTMLElement>,
    pieceId: number,
    text: string,
    fromSlot: number | null,
  ) => {
    if (selectedIdx !== null || finished) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    // Jangan mulai drag dari tray jika potongan sudah terpasang di slot
    if (fromSlot === null && Object.values(placedPieces).includes(pieceId)) return;

    const initial: DragState = {
      pieceId,
      text,
      fromSlot,
      startX: e.clientX,
      startY: e.clientY,
      x: e.clientX,
      y: e.clientY,
      active: false,
    };
    dragRef.current = initial;
    setDragState(initial);
  };

  useEffect(() => {
    if (!dragState) return;

    const handleMove = (e: PointerEvent) => {
      const current = dragRef.current;
      if (!current) return;
      const dx = e.clientX - current.startX;
      const dy = e.clientY - current.startY;
      const becameActive = current.active || Math.hypot(dx, dy) > 7;
      const updated: DragState = {
        ...current,
        x: e.clientX,
        y: e.clientY,
        active: becameActive,
      };
      dragRef.current = updated;
      setDragState(updated);

      if (becameActive) {
        const hit = findHoveredSlot(e.clientX, e.clientY);
        hoveredSlotRef.current = hit;
        setHoveredSlot(hit);
      }
    };

    const handleUp = () => {
      const current = dragRef.current;
      const targetSlot = hoveredSlotRef.current;

      if (current?.active) {
        suppressClickRef.current = true;
        window.setTimeout(() => {
          suppressClickRef.current = false;
        }, 60);

        if (targetSlot !== null) {
          const prevPlaced = placedPiecesRef.current;
          const next = { ...prevPlaced };
          const displacedPieceId = next[targetSlot];

          // Hapus posisi lama piece yang sedang diseret (jika sebelumnya ada di slot)
          for (const [k, v] of Object.entries(next)) {
            if (v === current.pieceId) {
              delete next[Number(k)];
            }
          }

          // Jika diseret antar slot dan slot tujuan terisi, tukar posisinya
          if (
            current.fromSlot !== null &&
            current.fromSlot !== targetSlot &&
            displacedPieceId !== undefined &&
            displacedPieceId !== current.pieceId
          ) {
            next[current.fromSlot] = displacedPieceId;
          }

          next[targetSlot] = current.pieceId;
          setPlacedPieces(next);
          onPlayTone(560, 0.05);
        } else if (current.fromSlot !== null) {
          // Diseret keluar dari slot ke area kosong -> kembalikan ke baki potongan
          setPlacedPieces((prev) => {
            const next = { ...prev };
            delete next[current.fromSlot!];
            return next;
          });
          onPlayTone(410, 0.04);
        }
      }

      dragRef.current = null;
      hoveredSlotRef.current = null;
      setDragState(null);
      setHoveredSlot(null);
    };

    window.addEventListener('pointermove', handleMove, { passive: true });
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
    };
  }, [Boolean(dragState), findHoveredSlot, onPlayTone]);

  const handleCheckPuzzle = () => {
    if (!question?.puzzle || selectedIdx !== null || finished) return;
    const { tokens, blankIndices, pieces } = question.puzzle;
    const isCorrect = blankIndices.every((wordIdx) => {
      const pid = placedPieces[wordIdx];
      const chosen = pieces.find((p) => p.id === pid);
      return chosen?.text === tokens[wordIdx]?.text;
    });

    setSelectedIdx(isCorrect ? 1 : -1);
    if (isCorrect) {
      const nextStreak = streak + 1;
      const earned = 20 + (nextStreak >= 3 ? 5 : 0);
      setStreak(nextStreak);
      setScore((s) => s + earned);
      setCorrectCount((c) => c + 1);
      onPlayTone(680, 0.09);
      onRecordAnswer(true, earned);
    } else {
      setStreak(0);
      setHearts((h) => Math.max(0, h - 1));
      onPlayTone(175, 0.18);
      onRecordAnswer(false, 0);
    }
  };

  const handlePuzzleHint = () => {
    if (!question?.puzzle || selectedIdx !== null || finished || puzzleHints <= 0) return;
    const { tokens, blankIndices, pieces } = question.puzzle;
    const targetSlot = blankIndices.find((slotIdx) => {
      const pid = placedPieces[slotIdx];
      const chosen = pieces.find((p) => p.id === pid);
      return !chosen || chosen.text !== tokens[slotIdx]?.text;
    });
    if (targetSlot === undefined) return;

    const neededText = tokens[targetSlot].text;
    const usedIds = new Set(Object.values(placedPieces));
    const matchingPiece =
      pieces.find((p) => p.text === neededText && !usedIds.has(p.id)) ||
      pieces.find((p) => p.text === neededText);
    if (!matchingPiece) return;

    setPlacedPieces((prev) => {
      const next = { ...prev };
      for (const [k, v] of Object.entries(next)) {
        if (v === matchingPiece.id) delete next[Number(k)];
      }
      next[targetSlot] = matchingPiece.id;
      return next;
    });
    setPuzzleHints((h) => Math.max(0, h - 1));
    onPlayTone(660, 0.08);
  };

  const handleNextQuestion = () => {
    if (!activeType) return;
    stopQuizAudio();
    if (hearts <= 0 || questionIdx + 1 >= roundTotal) {
      setFinished(true);
      onFinishGame(score);
      if (hearts > 0) {
        [523, 659, 784].forEach((f, i) => window.setTimeout(() => onPlayTone(f, 0.14), i * 130));
      }
      return;
    }
    const nextQ = buildQuestion(activeType, activePool, usedKeysRef.current, question?.key);
    usedKeysRef.current = [...usedKeysRef.current, nextQ.key];
    setQuestionIdx((i) => i + 1);
    setQuestion(nextQ);
    setSelectedIdx(null);
    setPlacedPieces({});
    setDragState(null);
    dragRef.current = null;
    setHoveredSlot(null);
  };

  if (!activeType) {
    return (
      <div className="flex flex-col gap-4">
        <div className="q-hero play">
          <div className="flex items-center gap-3 sm:contents">
            <span className="grid place-items-center w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-white/20 text-[#ffd447] text-[1.5rem] sm:text-[1.75rem] shrink-0">
              <Icon name="gamepad" />
            </span>
            <h2 className="text-[1.32rem] sm:hidden font-extrabold leading-tight">
              Mini Game Al-Qur’an
            </h2>
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="hidden sm:block text-[1.45rem] font-extrabold leading-tight">
              Mini Game Al-Qur’an
            </h2>
            <p className="text-[0.86rem] sm:text-[0.88rem] opacity-90 sm:mt-1 mb-0 leading-relaxed">
              Pilih materi dari hafalan, surat tertentu, atau halaman mushaf. Skor menambah bintang
              serta peringkat kompetisi.
            </p>
            <p className="text-[0.8rem] sm:text-[0.82rem] font-bold text-[var(--acc)] mt-1.5 mb-0 tabular">
              Total Skor Mini Game Anda: {bestMiniGameScore.toLocaleString('id-ID')} poin
            </p>
          </div>
        </div>

        {/* Pilihan Cakupan Soal */}
        <div className="q-card flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <b className="text-[0.98rem] block">Materi Soal Mini Game &amp; Puzzle</b>
              <p className="text-[0.82rem] text-[var(--mut)] mt-0.5">
                {quizSource === 'hafalan'
                  ? userPages.length > 0
                    ? `Mengambil soal dari ${userPages.length} halaman hafalan & proyek (${memorizedSurahNames}).`
                    : 'Belum ada halaman selesai atau proyek. Sementara memakai Al-Fatihah & Juz 30.'
                  : quizSource === 'surat'
                    ? `Latihan fokus pada Surat ${sName(selectedSurah)} (Halaman ${SP[selectedSurah][0]}–${SP[selectedSurah][1]}).`
                    : quizSource === 'halaman'
                      ? `Latihan khusus Halaman ${selectedPage} (${pageSurahSummary}).`
                      : quizSource === 'juz30'
                        ? 'Latihan muraja’ah dari Surat Al-Fatihah & Juz 30 (Juz ‘Amma).'
                        : 'Tantangan acak dari seluruh 114 surat (30 Juz Al-Qur’an).'}
              </p>
            </div>
            {quizSource === 'hafalan' && userPages.length === 0 && (
              <button
                type="button"
                onClick={onGoLearn}
                className="q-btn ghost min-h-[38px] px-3 py-1.5 text-[0.8rem] shrink-0"
              >
                <Icon name="quran" />
                Mulai Hafalan
              </button>
            )}
          </div>

          <div
            className="grid grid-cols-2 sm:grid-cols-5 gap-2"
            role="group"
            aria-label="Pilih cakupan soal mini game"
          >
            <button
              type="button"
              onClick={() => setQuizSource('hafalan')}
              className={`q-chip text-center whitespace-nowrap text-[0.8rem] ${
                quizSource === 'hafalan' ? 'on' : ''
              }`}
            >
              Hafalan ({userPages.length > 0 ? `${userPages.length} hal` : 'Juz 30'})
            </button>
            <button
              type="button"
              onClick={() => setQuizSource('surat')}
              className={`q-chip text-center whitespace-nowrap text-[0.8rem] ${
                quizSource === 'surat' ? 'on' : ''
              }`}
            >
              Per Surat
            </button>
            <button
              type="button"
              onClick={() => setQuizSource('halaman')}
              className={`q-chip text-center whitespace-nowrap text-[0.8rem] ${
                quizSource === 'halaman' ? 'on' : ''
              }`}
            >
              Per Halaman
            </button>
            <button
              type="button"
              onClick={() => setQuizSource('juz30')}
              className={`q-chip text-center whitespace-nowrap text-[0.8rem] ${
                quizSource === 'juz30' ? 'on' : ''
              }`}
            >
              Juz ‘Amma
            </button>
            <button
              type="button"
              onClick={() => setQuizSource('semua')}
              className={`q-chip text-center whitespace-nowrap text-[0.8rem] col-span-2 sm:col-span-1 ${
                quizSource === 'semua' ? 'on' : ''
              }`}
            >
              Semua Al-Qur’an
            </button>
          </div>

          {quizSource === 'surat' && (
            <div className="flex flex-col gap-2.5 pt-2 border-t border-[var(--line)]">
              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <label
                  htmlFor="mg-surah-select"
                  className="text-[0.84rem] font-extrabold text-[var(--ink)] shrink-0"
                >
                  Pilih Surat:
                </label>
                <select
                  id="mg-surah-select"
                  value={selectedSurah}
                  onChange={(e) => setSelectedSurah(Number(e.target.value))}
                  className="q-input flex-1 min-h-[44px] text-[0.9rem] font-bold"
                >
                  {Array.from({ length: 114 }, (_, idx) => {
                    const s = idx + 1;
                    return (
                      <option key={s} value={s}>
                        {s}. {sName(s)} ({AR[s - 1]}) — {Q[s - 1][1].length} ayat
                      </option>
                    );
                  })}
                </select>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[0.74rem] font-bold text-[var(--mut)] mr-1">Favorit anak:</span>
                {[1, 114, 113, 112, 78, 67].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSelectedSurah(s)}
                    className={`q-chip !min-h-[34px] !py-1 !px-3 text-[0.76rem] ${
                      selectedSurah === s ? 'on' : ''
                    }`}
                  >
                    {sName(s)}
                  </button>
                ))}
              </div>
            </div>
          )}

          {quizSource === 'halaman' && (
            <div className="flex flex-col gap-2.5 pt-2 border-t border-[var(--line)]">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-center gap-2">
                  <span className="text-[0.84rem] font-extrabold text-[var(--ink)] shrink-0">
                    Halaman Mushaf:
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedPage((p) => Math.max(1, p - 1))}
                    disabled={selectedPage <= 1}
                    aria-label="Halaman sebelumnya"
                    className="ac-sq"
                  >
                    −
                  </button>
                  <input
                    type="number"
                    min={1}
                    max={604}
                    value={selectedPage}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (!Number.isNaN(val)) {
                        setSelectedPage(Math.max(1, Math.min(604, Math.floor(val) || 1)));
                      }
                    }}
                    aria-label="Nomor halaman mushaf"
                    className="q-input w-20 text-center font-extrabold tabular min-h-[42px] !py-1"
                  />
                  <button
                    type="button"
                    onClick={() => setSelectedPage((p) => Math.min(604, p + 1))}
                    disabled={selectedPage >= 604}
                    aria-label="Halaman berikutnya"
                    className="ac-sq"
                  >
                    +
                  </button>
                </div>
                <span className="text-[0.8rem] font-bold text-[var(--mut)]">{pageSurahSummary}</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[0.74rem] font-bold text-[var(--mut)] mr-1">Cepat:</span>
                {[
                  [1, 'Hal. 1 (Al-Fatihah)'],
                  [582, 'Hal. 582 (Juz 30)'],
                  [604, 'Hal. 604 (3 Qul)'],
                ].map(([pgNum, lbl]) => (
                  <button
                    key={pgNum}
                    type="button"
                    onClick={() => setSelectedPage(Number(pgNum))}
                    className={`q-chip !min-h-[34px] !py-1 !px-3 text-[0.76rem] ${
                      selectedPage === pgNum ? 'on' : ''
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {GAME_CARDS.map((card) => {
            const countForCard = getRoundLength(card.id, activePool);
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => startGame(card.id)}
                className={`q-card text-left flex items-start gap-3.5 hover:ring-2 hover:ring-[#4a9be0] active:translate-y-[3px] transition-all ${
                  card.id === 'puzzle_ayat' ? 'md:col-span-2' : ''
                }`}
                style={{
                  background: `linear-gradient(155deg, color-mix(in srgb, ${card.accent} 10%, var(--card)) 0%, var(--card) 68%)`,
                }}
              >
                <span
                  className="grid place-items-center w-12 h-12 rounded-2xl text-[1.45rem] shrink-0 text-white shadow-xs"
                  style={{
                    background: `linear-gradient(135deg, ${card.accent}, color-mix(in srgb, ${card.accent} 70%, #132a3e))`,
                  }}
                >
                  <Icon name={card.icon} />
                </span>
                <span className="flex-1 min-w-0">
                  <b className="block text-[1.04rem] font-extrabold">{card.title}</b>
                  <span className="block text-[0.82rem] text-[var(--mut)] mt-0.5 leading-snug">
                    {card.desc}
                  </span>
                  <span
                    className="inline-flex items-center gap-1 text-[0.8rem] font-extrabold mt-2"
                    style={{ color: card.accent === '#f5b800' ? '#b45309' : card.accent }}
                  >
                    Main {countForCard} soal
                    <Icon name="chevronright" />
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  if (finished) {
    const won = hearts > 0;
    return (
      <div className="q-card max-w-lg mx-auto text-center flex flex-col items-center gap-3 py-7">
        <span
          className={`grid place-items-center w-16 h-16 rounded-full text-[2rem] ${
            won
              ? 'bg-[var(--soft)] text-[var(--p2)]'
              : 'bg-[color-mix(in_srgb,var(--pink)_16%,transparent)] text-[var(--pink)]'
          }`}
        >
          <Icon name={won ? 'trophy' : 'heartoff'} />
        </span>
        <h2 className="text-[1.45rem] font-extrabold text-[var(--p2)]">
          {won ? 'Sesi Selesai!' : 'Nyawa Habis'}
        </h2>
        <p className="text-[0.92rem] text-[var(--mut)] tabular">
          Jawaban benar: <b>{correctCount}</b> dari {questionIdx + (selectedIdx !== null ? 1 : 0)}{' '}
          soal • Skor ronde: <b>+{score} bintang</b>
        </p>
        <div className="flex flex-wrap justify-center gap-2.5 mt-2">
          <button type="button" onClick={() => startGame(activeType)} className="q-btn text-white">
            Main lagi
          </button>
          <button
            type="button"
            onClick={() => {
              stopQuizAudio();
              setActiveType(null);
            }}
            className="q-btn ghost"
          >
            Pilih game lain
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3.5 max-w-2xl mx-auto">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => {
            stopQuizAudio();
            setActiveType(null);
          }}
          aria-label="Kembali ke daftar mini game"
          className="ac-sq"
        >
          <Icon name="back" />
        </button>

        <div className="flex gap-0.5 shrink-0" aria-label={`${hearts} dari ${MAX_HEARTS} nyawa`}>
          {Array.from({ length: MAX_HEARTS }, (_, i) => (
            <span
              key={i}
              className={`grid text-[1.1rem] ${
                i < hearts ? 'text-[#e5484d]' : 'text-[var(--ink)]/25'
              }`}
            >
              <Icon name="heart" />
            </span>
          ))}
        </div>

        <div className="flex-1 h-2.5 bg-white/75 dark:bg-white/15 rounded-full overflow-hidden shadow-inner">
          <div
            className="h-full rounded-full transition-all duration-300 bg-[#7cb518]"
            style={{
              width: `${((questionIdx + 1) / roundTotal) * 100}%`,
            }}
          />
        </div>

        <span className="ac-pill tabular shrink-0 !py-1 !px-2.5 !min-h-[30px] text-[0.78rem]">
          {questionIdx + 1}/{roundTotal}
        </span>

        <span className="ac-pill tabular shrink-0 !py-1 !px-2.5 !min-h-[30px]">
          <Icon name="star" className="text-[#f5b800]" />
          {score}
        </span>
      </div>

      {question && (
        <div className="q-card flex flex-col gap-3.5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <span className="inline-block text-[0.74rem] font-extrabold text-[var(--p2)] mb-1">
                {scopeBadgeLabel}
              </span>
              <h3 className="text-[1.02rem] sm:text-[1.06rem] font-extrabold leading-snug">
                {question.prompt}
              </h3>
            </div>
            {question.surahNum && question.ayahNum && (
              <button
                type="button"
                onClick={() => playQuestionAudio(question.surahNum, question.ayahNum)}
                className="tool-btn shrink-0"
              >
                <Icon name="headset" className="text-[#4a9be0]" />
                Dengar
              </button>
            )}
          </div>

          {question.arabicPrompt && (
            <div
              className="rounded-[20px] bg-[#fbf3df] dark:bg-[#24384a] text-[#3a3a2a] dark:text-[#f4f8ff] shadow-[0_4px_0_#e2d2a8] dark:shadow-[0_4px_0_#13202d] px-3.5 py-4 text-center text-[1.45rem] sm:text-[1.75rem] leading-[2]"
              style={{ fontFamily: 'var(--ar)', direction: 'rtl' }}
            >
              {question.arabicPrompt}
            </div>
          )}

          {question.puzzle ? (
            (() => {
              const { tokens, blankIndices, pieces } = question.puzzle;
              const emptyIndices = blankIndices.filter((slotIdx) => placedPieces[slotIdx] == null);
              const nextEmpty = emptyIndices[0] ?? -1;
              const answered = selectedIdx !== null;
              const usedPieceIds = new Set(Object.values(placedPieces));

              return (
                <div className="flex flex-col gap-3">
                  {/* Ayat Mushaf dengan Hanya Beberapa Kata yang Terpotong (RTL) */}
                  <div
                    className="rounded-[22px] bg-[#fbf3df] dark:bg-[#24384a] text-[#3a3a2a] dark:text-[#f4f8ff] shadow-[0_5px_0_#e2d2a8] dark:shadow-[0_5px_0_#13202d] px-3.5 py-4 sm:px-5 sm:py-5 flex flex-wrap justify-center items-center gap-x-2.5 gap-y-3"
                    style={{ direction: 'rtl' }}
                    aria-label="Ayat Al-Qur'an dengan kotak puzzle kata yang kosong"
                  >
                    {tokens.map((tok) => {
                      if (!tok.isBlank) {
                        return (
                          <span
                            key={`vis-${tok.wordIndex}`}
                            className="inline-block text-[1.42rem] sm:text-[1.7rem] leading-[1.85] px-0.5 select-none"
                            style={{ fontFamily: 'var(--ar)' }}
                          >
                            {tok.text}
                          </span>
                        );
                      }

                      const slotIdx = tok.wordIndex;
                      const placedId = placedPieces[slotIdx];
                      const placedPiece = pieces.find((p) => p.id === placedId);
                      const isHovered = hoveredSlot === slotIdx;
                      const isNextTarget = !answered && slotIdx === nextEmpty;
                      const isBeingDragged =
                        dragState?.active && dragState.fromSlot === slotIdx;

                      if (!placedPiece) {
                        const blankOrder = blankIndices.indexOf(slotIdx) + 1;
                        return (
                          <div
                            key={`slot-${slotIdx}`}
                            ref={(el) => {
                              slotRefs.current[slotIdx] = el;
                            }}
                            className={`inline-flex items-center justify-center gap-1.5 min-w-[84px] sm:min-w-[98px] min-h-[50px] px-3 py-1.5 rounded-[16px] border-2 border-dashed transition-all ${
                              isHovered
                                ? 'border-[#ff7a00] bg-[#ff7a00]/20 text-[#b45309] dark:text-[#ffd23f] scale-105 ring-4 ring-[#ff7a00]/25'
                                : isNextTarget
                                  ? 'border-[#f5b800] bg-[#ffe27a]/45 text-[#8a5b00] dark:text-[#ffd23f]'
                                  : 'border-[#8bc34a] bg-white/80 dark:bg-[#1a2b3c]/70 text-[var(--mut)]'
                            }`}
                          >
                            <Icon name="puzzle" className="text-[1.08rem] opacity-85" />
                            <span className="text-[0.76rem] font-extrabold tabular opacity-80">
                              {blankOrder}
                            </span>
                          </div>
                        );
                      }

                      const isSlotRight = placedPiece.text === tok.text;
                      let slotColorClass =
                        'bg-white dark:bg-[#1a2b3c] text-[#27403a] dark:text-[#f4f8ff] shadow-[0_4px_0_#d6c496] dark:shadow-[0_4px_0_#101c28] ring-2 ring-[#ff7a00]/60 hover:brightness-105';
                      if (answered) {
                        slotColorClass = isSlotRight
                          ? 'bg-[#528807] text-white shadow-[0_4px_0_#3c6704] ring-0'
                          : 'bg-[#fecaca] text-[#991b1b] shadow-[0_4px_0_#f1a1a1] ring-0';
                      }

                      return (
                        <div
                          key={`slot-${slotIdx}`}
                          ref={(el) => {
                            slotRefs.current[slotIdx] = el;
                          }}
                          className="inline-flex flex-col items-center gap-1"
                        >
                          <button
                            type="button"
                            disabled={answered}
                            onPointerDown={(e) =>
                              startPointerDrag(e, placedPiece.id, placedPiece.text, slotIdx)
                            }
                            onClick={() => handleRemovePuzzleSlot(slotIdx)}
                            aria-label={`Pindahkan atau keluarkan ${placedPiece.text}`}
                            className={`rounded-[15px] px-3.5 py-1.5 text-[1.35rem] sm:text-[1.6rem] leading-[1.65] select-none transition-all ${
                              answered ? '' : 'touch-none cursor-grab active:cursor-grabbing'
                            } ${isHovered ? 'ring-4 ring-[#ff7a00]/45 scale-105' : ''} ${
                              isBeingDragged ? 'opacity-35 scale-95' : ''
                            } ${slotColorClass}`}
                            style={{ fontFamily: 'var(--ar)' }}
                          >
                            {placedPiece.text}
                          </button>
                          {answered && !isSlotRight && (
                            <span
                              className="text-[0.95rem] font-bold text-[#528807] dark:text-[#9fe034]"
                              style={{ fontFamily: 'var(--ar)' }}
                            >
                              {tok.text}
                            </span>
                          )}
                        </div>
                      );
                    })}

                    {question.ayahNum && (
                      <span
                        className="inline-flex items-center justify-center text-[1.15rem] sm:text-[1.25rem] text-[#8a6a2a] dark:text-[#ffd23f] px-1 select-none"
                        style={{ fontFamily: 'var(--ar)' }}
                      >
                        ﴿{ar(question.ayahNum)}﴾
                      </span>
                    )}
                  </div>

                  {/* Potongan Kata Puzzle (Drag & Drop atau Ketuk) */}
                  {!answered && (
                    <>
                      <p className="text-center text-[0.78rem] font-bold text-[var(--mut)]">
                        {emptyIndices.length > 0
                          ? 'Seret potongan kata ke kotak kosong di atas, atau ketuk untuk memasang:'
                          : 'Semua kotak terisi! Seret untuk menukar posisi atau tekan Cek Susunan.'}
                      </p>

                      <div
                        className="flex flex-wrap justify-center gap-2 sm:gap-2.5"
                        style={{ direction: 'rtl' }}
                      >
                        {pieces.map((piece) => {
                          const isUsed = usedPieceIds.has(piece.id);
                          const isDraggingThis =
                            dragState?.active &&
                            dragState.fromSlot === null &&
                            dragState.pieceId === piece.id;

                          return (
                            <button
                              key={`piece-${piece.id}`}
                              type="button"
                              disabled={answered || isUsed}
                              onPointerDown={(e) =>
                                startPointerDrag(e, piece.id, piece.text, null)
                              }
                              onClick={() => handlePlacePuzzlePiece(piece.id)}
                              className={`rounded-[18px] px-4 py-2 text-[1.35rem] sm:text-[1.58rem] leading-[1.65] select-none transition-all ${
                                isUsed
                                  ? 'bg-[var(--soft)] text-[var(--mut)]/40 border-2 border-dashed border-[var(--line)] shadow-none scale-95 cursor-default'
                                  : `touch-none cursor-grab active:cursor-grabbing bg-white dark:bg-[#1e3244] text-[#27403a] dark:text-[#f4f8ff] border-2 border-[#ffd23f] shadow-[0_5px_0_#e2c048] dark:shadow-[0_5px_0_#101d29] active:translate-y-[2px] ${
                                      isDraggingThis ? 'opacity-35 scale-95' : ''
                                    }`
                              }`}
                              style={{ fontFamily: 'var(--ar)' }}
                            >
                              {piece.text}
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                        <button
                          type="button"
                          disabled={puzzleHints <= 0}
                          onClick={handlePuzzleHint}
                          className="tool-btn min-h-[44px] px-4 text-[0.84rem]"
                        >
                          <Icon name="bulb" className="text-[#f5b800]" />
                          Petunjuk <b className="tabular">{puzzleHints}</b>
                        </button>
                        {Object.keys(placedPieces).length > 0 && (
                          <button
                            type="button"
                            onClick={() => setPlacedPieces({})}
                            className="q-btn ghost min-h-[44px] px-4 text-[0.84rem]"
                          >
                            <Icon name="refresh" />
                            Kosongkan
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={emptyIndices.length > 0}
                          onClick={handleCheckPuzzle}
                          className="q-btn min-h-[46px] px-6 text-[0.94rem] text-white"
                        >
                          <Icon name="checkc" />
                          Cek Susunan
                        </button>
                      </div>
                    </>
                  )}
                </div>
              );
            })()
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {question.options.map((opt, idx) => {
                const answered = selectedIdx !== null;
                const isChosen = selectedIdx === idx;
                const isRight = idx === question.correctIndex;

                let optClass =
                  'bg-[#fbf3df] dark:bg-[#24384a] text-[#3a3a2a] dark:text-[#f4f8ff] shadow-[0_5px_0_#e2d2a8] dark:shadow-[0_5px_0_#13202d] hover:brightness-[1.02]';
                if (answered) {
                  if (isRight) {
                    optClass = 'bg-[#528807] text-white shadow-[0_5px_0_#3c6704]';
                  } else if (isChosen) {
                    optClass = 'bg-[#fecaca] text-[#991b1b] shadow-[0_5px_0_#f1a1a1]';
                  }
                }

                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={answered}
                    onClick={() => handleSelectOption(idx)}
                    className={`text-left rounded-[18px] px-3.5 py-2.5 sm:px-4 sm:py-3 min-h-[52px] sm:min-h-[56px] active:translate-y-[3px] transition-all ${optClass}`}
                  >
                    <span
                      className={`block ${
                        opt.isArabic
                          ? 'font-normal text-[1.35rem] sm:text-[1.42rem] text-right leading-[1.85]'
                          : 'font-extrabold text-[0.92rem] sm:text-[0.95rem]'
                      }`}
                      style={opt.isArabic ? { fontFamily: 'var(--ar)', direction: 'rtl' } : undefined}
                    >
                      {opt.label}
                    </span>
                    {opt.sub && (
                      <span
                        className={`block text-[0.74rem] sm:text-[0.76rem] mt-0.5 ${
                          answered && isRight
                            ? 'text-white/90'
                            : answered && isChosen
                              ? 'text-[#7f1d1d]'
                              : 'text-[#6c6b58] dark:text-[#a4bfb4]'
                        }`}
                      >
                        {opt.sub}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {selectedIdx !== null && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-[var(--line)]">
              <p className="text-[0.88rem] font-semibold text-[var(--ink)]">
                {(question.puzzle ? selectedIdx === 1 : selectedIdx === question.correctIndex)
                  ? 'Benar! '
                  : 'Kurang tepat. '}
                <span className="font-normal text-[var(--mut)]">{question.explanation}</span>
              </p>
              <button type="button" onClick={handleNextQuestion} className="q-btn shrink-0 text-white">
                {hearts <= 0 || questionIdx + 1 >= roundTotal ? 'Lihat Hasil' : 'Lanjut'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Ghost tile mengambang saat drag & drop */}
      {dragState?.active && (
        <div
          className="fixed z-50 pointer-events-none rounded-[18px] px-4 py-2 text-[1.45rem] sm:text-[1.68rem] leading-[1.6] bg-white dark:bg-[#1e3244] text-[#27403a] dark:text-[#f4f8ff] border-2 border-[#ff7a00] shadow-[0_12px_24px_rgba(19,42,62,0.28)] scale-105"
          style={{
            fontFamily: 'var(--ar)',
            direction: 'rtl',
            left: dragState.x,
            top: dragState.y,
            transform: 'translate(-50%, -65%)',
          }}
        >
          {dragState.text}
        </div>
      )}
    </div>
  );
}

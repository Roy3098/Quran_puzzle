import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AyahRef, IconName, MemorizationProject, ProgressStore } from '../types';
import { ALL, AR, JP, JS, PSU, Q, SP, ord, pageAyahs, rng, sName, toks } from '../utils/quran';
import { Icon } from './Icons';

type MiniGameType = 'tebak_surat' | 'tebak_ayat' | 'ujung_ayat' | 'tebak_fakta';
type QuizSource = 'hafalan' | 'juz30' | 'semua';

interface QuizOption {
  label: string;
  sub?: string;
  isArabic?: boolean;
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
}

interface QuizPool {
  ayahs: AyahRef[];
  surahs: number[];
}

interface MiniGamesViewProps {
  st: ProgressStore;
  projects: MemorizationProject[];
  qari: string;
  bestMiniGameScore: number;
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

function buildQuestion(
  gameType: MiniGameType,
  pool: QuizPool,
  prevKey?: string,
): QuizQuestion {
  const pickDifferentAyah = (candidates: AyahRef[]): AyahRef => {
    if (candidates.length > 1 && prevKey) {
      const filtered = candidates.filter((a) => `${a.s}:${a.i}` !== prevKey);
      if (filtered.length > 0) return pickRandom(filtered);
    }
    return pickRandom(candidates);
  };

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
    const nextAyah = Q[current.s - 1][1][current.i]; // i is 1-based, so [i] is i+1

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

  // tebak_fakta: strictly uses user's memorized ayahs & surahs
  const surahsBelow114 = pool.surahs.filter((s) => s < 114);
  const availableKinds = [0, 1, 3];
  if (surahsBelow114.length > 0) availableKinds.push(2);
  const kind = pickRandom(availableKinds);

  if (kind === 0) {
    const chosen = pickDifferentAyah(pool.ayahs);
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
    id: 'tebak_surat',
    title: 'Tebak Surat',
    desc: 'Baca atau dengarkan potongan ayat, lalu tebak nama suratnya.',
    icon: 'quran',
    accent: '#10b981',
  },
  {
    id: 'tebak_ayat',
    title: 'Tebak Lanjutan Ayat',
    desc: 'Pilih ayat berikutnya yang tepat sesuai urutan mushaf.',
    icon: 'book',
    accent: '#ffb72b',
  },
  {
    id: 'ujung_ayat',
    title: 'Lengkapi Ujung Ayat',
    desc: 'Tebak kata penutup ayat (fashilah) yang tersembunyi.',
    icon: 'target',
    accent: '#2f95ff',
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
  onRecordAnswer,
  onFinishGame,
  onPlayTone,
  onGoLearn,
  onToast,
}: MiniGamesViewProps) {
  const [quizSource, setQuizSource] = useState<QuizSource>('hafalan');
  const [activeType, setActiveType] = useState<MiniGameType | null>(null);
  const [questionIdx, setQuestionIdx] = useState(0);
  const [question, setQuestion] = useState<QuizQuestion | null>(null);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [hearts, setHearts] = useState(MAX_HEARTS);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [finished, setFinished] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);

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

  const activePool = useMemo(() => {
    if (quizSource === 'hafalan') return userPool;
    if (quizSource === 'juz30') return juz30Pool;
    return allPool;
  }, [quizSource, userPool, juz30Pool, allPool]);

  const memorizedSurahNames = useMemo(() => {
    const names = userPool.surahs.map((s) => sName(s));
    if (names.length <= 4) return names.join(', ');
    return `${names.slice(0, 4).join(', ')} (+${names.length - 4} lainnya)`;
  }, [userPool.surahs]);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const stopQuizAudio = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
    }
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

  const startGame = (type: MiniGameType) => {
    stopQuizAudio();
    setActiveType(type);
    setQuestionIdx(0);
    setQuestion(buildQuestion(type, activePool));
    setSelectedIdx(null);
    setHearts(MAX_HEARTS);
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

  const handleNextQuestion = () => {
    if (!activeType) return;
    stopQuizAudio();
    if (hearts <= 0 || questionIdx + 1 >= TOTAL_QUESTIONS) {
      setFinished(true);
      onFinishGame(score);
      if (hearts > 0) {
        [523, 659, 784].forEach((f, i) => window.setTimeout(() => onPlayTone(f, 0.14), i * 130));
      }
      return;
    }
    setQuestionIdx((i) => i + 1);
    setQuestion(buildQuestion(activeType, activePool, question?.key));
    setSelectedIdx(null);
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
              Soal disesuaikan dengan hafalan &amp; proyek Anda. Skor menambah bintang serta
              peringkat kompetisi.
            </p>
            <p className="text-[0.8rem] sm:text-[0.82rem] font-bold text-[var(--acc)] mt-1.5 mb-0 tabular">
              Total Skor Mini Game Anda: {bestMiniGameScore.toLocaleString('id-ID')} poin
            </p>
          </div>
        </div>

        {/* Pilihan Cakupan Soal Sesuai Hafalan User */}
        <div className="q-card flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <b className="text-[0.98rem] block">Materi Soal Mini Game</b>
              <p className="text-[0.82rem] text-[var(--mut)] mt-0.5">
                {quizSource === 'hafalan'
                  ? userPages.length > 0
                    ? `Mengambil soal dari ${userPages.length} halaman hafalan & proyek (${memorizedSurahNames}).`
                    : 'Belum ada halaman selesai atau proyek. Sementara memakai Al-Fatihah & Juz 30.'
                  : quizSource === 'juz30'
                    ? 'Latihan muraja’ah dari Surat Al-Fatihah & Juz 30 (Juz ‘Amma).'
                    : 'Tantangan acak dari seluruh 114 surat (30 Juz Al-Qur’an).'}
              </p>
            </div>
            {userPages.length === 0 && (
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
            className="grid grid-cols-1 min-[440px]:grid-cols-3 gap-2"
            role="group"
            aria-label="Pilih cakupan soal mini game"
          >
            <button
              type="button"
              onClick={() => setQuizSource('hafalan')}
              className={`q-chip text-center whitespace-nowrap text-[0.82rem] ${
                quizSource === 'hafalan' ? 'on' : ''
              }`}
            >
              Hafalan ({userPages.length > 0 ? `${userPages.length} hal` : 'Juz 30'})
            </button>
            <button
              type="button"
              onClick={() => setQuizSource('juz30')}
              className={`q-chip text-center whitespace-nowrap text-[0.82rem] ${
                quizSource === 'juz30' ? 'on' : ''
              }`}
            >
              Juz ‘Amma
            </button>
            <button
              type="button"
              onClick={() => setQuizSource('semua')}
              className={`q-chip text-center whitespace-nowrap text-[0.82rem] ${
                quizSource === 'semua' ? 'on' : ''
              }`}
            >
              Semua Al-Qur’an
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {GAME_CARDS.map((card) => (
            <button
              key={card.id}
              type="button"
              onClick={() => startGame(card.id)}
              className="q-card text-left flex items-start gap-3.5 hover:border-[var(--sky)] active:scale-[0.98] transition-all"
              style={{
                background: `linear-gradient(155deg, color-mix(in srgb, ${card.accent} 8%, var(--card)) 0%, var(--card) 65%)`,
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
                  style={{ color: card.accent === '#ffb72b' ? '#c87e00' : card.accent }}
                >
                  Main 10 soal
                  <Icon name="chevronright" />
                </span>
              </span>
            </button>
          ))}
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
          <button type="button" onClick={() => startGame(activeType)} className="q-btn">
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
          className="grid place-items-center w-10 h-10 shrink-0 rounded-xl border border-[var(--line)] bg-[var(--card)] shadow-[var(--sh)]"
        >
          <Icon name="back" />
        </button>

        <div className="flex gap-0.5 shrink-0" aria-label={`${hearts} dari ${MAX_HEARTS} nyawa`}>
          {Array.from({ length: MAX_HEARTS }, (_, i) => (
            <span
              key={i}
              className={`grid text-[1.05rem] ${
                i < hearts ? 'text-[var(--pink)]' : 'text-[var(--line)]'
              }`}
            >
              <Icon name="heart" />
            </span>
          ))}
        </div>

        <div className="flex-1 h-2.5 bg-[var(--line)] rounded-full overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{
              width: `${((questionIdx + 1) / TOTAL_QUESTIONS) * 100}%`,
              background: 'linear-gradient(90deg, #10b981, #2f95ff, #ffb72b)',
            }}
          />
        </div>

        <span className="text-[0.82rem] font-extrabold text-[var(--mut)] tabular shrink-0">
          {questionIdx + 1}/{TOTAL_QUESTIONS}
        </span>

        <span className="inline-flex items-center gap-1 font-extrabold text-[var(--acc)] tabular shrink-0">
          <Icon name="star" />
          {score}
        </span>
      </div>

      {question && (
        <div className="q-card flex flex-col gap-3.5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <span className="inline-block text-[0.74rem] font-extrabold text-[var(--p2)] mb-1">
                {quizSource === 'hafalan'
                  ? userPages.length > 0
                    ? 'Dari Hafalan Saya'
                    : 'Starter Juz 30'
                  : quizSource === 'juz30'
                    ? 'Juz ‘Amma'
                    : 'Semua Al-Qur’an'}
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
                <Icon name="headset" className="text-[var(--acc)]" />
                Dengar
              </button>
            )}
          </div>

          {question.arabicPrompt && (
            <div
              className="rounded-2xl border border-[#c9a54a]/70 bg-[var(--paper)] px-3.5 py-4 text-center text-[1.45rem] sm:text-[1.75rem] leading-[2]"
              style={{ fontFamily: 'var(--ar)', direction: 'rtl' }}
            >
              {question.arabicPrompt}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {question.options.map((opt, idx) => {
              const answered = selectedIdx !== null;
              const isChosen = selectedIdx === idx;
              const isRight = idx === question.correctIndex;

              let borderClass = 'border-[var(--line)] bg-[var(--bg)] hover:border-[var(--p)]';
              if (answered) {
                if (isRight) {
                  borderClass = 'border-[var(--p)] bg-[var(--soft)]';
                } else if (isChosen) {
                  borderClass =
                    'border-[var(--pink)] bg-[color-mix(in_srgb,var(--pink)_12%,transparent)]';
                }
              }

              return (
                <button
                  key={idx}
                  type="button"
                  disabled={answered}
                  onClick={() => handleSelectOption(idx)}
                  className={`text-left border rounded-2xl px-4 py-3 min-h-[54px] active:scale-[0.99] transition-all ${borderClass}`}
                >
                  <span
                    className={`block ${
                      opt.isArabic
                        ? 'font-normal text-[1.42rem] text-right leading-[1.9]'
                        : 'font-bold text-[0.95rem]'
                    }`}
                    style={opt.isArabic ? { fontFamily: 'var(--ar)', direction: 'rtl' } : undefined}
                  >
                    {opt.label}
                  </span>
                  {opt.sub && (
                    <span className="block text-[0.76rem] text-[var(--mut)] mt-0.5">
                      {opt.sub}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {selectedIdx !== null && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-[var(--line)]">
              <p className="text-[0.88rem] font-semibold text-[var(--ink)]">
                {selectedIdx === question.correctIndex ? 'Benar! ' : 'Kurang tepat. '}
                <span className="font-normal text-[var(--mut)]">{question.explanation}</span>
              </p>
              <button type="button" onClick={handleNextQuestion} className="q-btn shrink-0">
                {hearts <= 0 || questionIdx + 1 >= TOTAL_QUESTIONS ? 'Lihat Hasil' : 'Lanjut'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { LearnMode, LineToken, MushafRow, MushafViewMode, WordItem } from '../types';
import {
  ALL,
  AR,
  BSM,
  PS,
  PSU,
  QARI,
  ar,
  juzOf,
  ord,
  pageAyahs,
  pageOfAyah,
  poolOf,
  sName,
  toks,
  wlen,
} from '../utils/quran';
import { Icon } from './Icons';
import { MushafTranslationPane } from './MushafTranslationPane';
import { PlaybackSettingsModal, type PlaybackRangeConfig } from './PlaybackSettingsModal';
import { TafsirSettingsModal } from './TafsirSettingsModal';
import { useTafsirSettings } from '../utils/tafsirPrefs';

interface GameViewProps {
  initialPage: number;
  initialSurah?: number;
  learnMode: LearnMode;
  qari: string;
  fontScale: number;
  soundEnabled: boolean;
  onToggleSound?: () => void;
  onChangeQari: (qari: string) => void;
  onRecordProgress: (delta: { w?: number; c?: number; x?: number; s?: number; p?: number; t?: number }) => number;
  onFinishPage: (page: number, perfect: boolean, totalStars: number) => void;
  onSaveLastPage: (page: number) => void;
  onPlayTone: (freq: number, dur?: number) => void;
  onToast: (msg: string) => void;
  onExit: () => void;
  backHandlerRef?: React.MutableRefObject<(() => boolean) | null>;
}

interface PageLayoutResult {
  words: WordItem[];
  rows: MushafRow[];
  ayahs: { s: number; a: number }[];
}

interface ScorePop {
  id: number;
  text: string;
  x: number;
  y: number;
}

interface ConfettiPiece {
  id: number;
  left: number;
  color: string;
  delay: number;
}

interface GameOverlayState {
  title: string;
  msg: string;
  win: boolean;
  rating: number;
  mistakes: number;
  bestCombo: number;
  finalStars: number;
}

const CONFETTI_COLORS = [
  '#7cb518',
  '#ffd23f',
  '#4a9be0',
  '#ff7a00',
  '#f45372',
  '#8b5cf6',
  '#10b981',
  '#ffb72b',
];

function buildMushafPage(p: number): PageLayoutResult {
  const words: WordItem[] = [];
  const rows: MushafRow[] = [];
  const ayahs: { s: number; a: number }[] = [];

  let cur: Extract<MushafRow, { k: 'tx' }> | null = null;
  const start = PS[p - 1] - 1;
  const end = p < 604 ? PS[p] - 1 : ALL.length;
  for (const a of ALL.slice(start, end)) {
    if (a.i === 1) {
      rows.push({ k: 'hd', s: a.s });
      if (a.s !== 1 && a.s !== 9) {
        rows.push({ k: 'bs' });
      }
      cur = null;
    }
    if (!cur) {
      cur = { k: 'tx', it: [], tot: 0, n: 1, ln: [] };
      rows.push(cur);
    }
    ayahs.push({ s: a.s, a: a.i });
    const ts = toks(a.t);
    ts.forEach((t, k) => {
      words.push({ t, a: a.i, s: a.s, last: k === ts.length - 1 });
      cur!.it.push({ w: words.length - 1 });
    });
    cur.it.push({ m: a.i, w: words.length - 1 });
  }

  const tx = rows.filter((r): r is Extract<MushafRow, { k: 'tx' }> => r.k === 'tx');
  const targetLines = Math.max(tx.length, (p <= 2 ? 8 : 15) - (rows.length - tx.length));
  const weightOf = (x: LineToken) => (x.m != null ? 1.6 : wlen(words[x.w].t) + 0.9);

  tx.forEach((r) => {
    r.tot = r.it.reduce((acc, x) => acc + weightOf(x), 0);
  });

  const totalWeight = tx.reduce((acc, r) => acc + r.tot, 0) || 1;
  tx.forEach((r) => {
    r.n = Math.max(1, Math.round((r.tot / totalWeight) * targetLines));
  });

  let diff = targetLines - tx.reduce((acc, r) => acc + r.n, 0);
  const bySize = [...tx].sort((a, b) => b.tot - a.tot);
  for (let i = 0; diff !== 0 && i < 1000 && bySize.length > 0; i++) {
    const r = bySize[i % bySize.length];
    if (diff > 0) {
      r.n++;
      diff--;
    } else if (r.n > 1) {
      r.n--;
      diff++;
    }
  }

  tx.forEach((r) => {
    r.ln = [];
    let currentLine: LineToken[] = [];
    let acc = 0;
    let k = 1;
    r.it.forEach((x) => {
      const w = weightOf(x);
      if (k < r.n && currentLine.length > 0 && x.m == null && acc + w / 2 > (r.tot * k) / r.n) {
        r.ln.push(currentLine);
        currentLine = [];
        k++;
      }
      currentLine.push(x);
      acc += w;
    });
    r.ln.push(currentLine);
  });

  return { words, rows, ayahs };
}

function generateOptions(pg: number, words: WordItem[], index: number, juz: number): string[] {
  if (index >= words.length) return [];
  const ans = words[index].t;
  const len = wlen(ans);

  const nearbyPoolSet = new Set<string>();
  [pg - 1, pg, pg + 1].forEach((q) => {
    if (q >= 1 && q <= 604) {
      pageAyahs(q).forEach((ayah) => {
        toks(ayah.t).forEach((tok) => nearbyPoolSet.add(tok));
      });
    }
  });
  poolOf(juz).forEach((tok) => nearbyPoolSet.add(tok));

  const pool = Array.from(nearbyPoolSet).filter((p) => p !== ans);
  const nearLen = pool.filter((p) => Math.abs(wlen(p) - len) <= 2);
  const picked = new Set<string>([ans]);

  for (const item of [...nearLen].sort(() => Math.random() - 0.5)) {
    if (picked.size >= 5) break;
    picked.add(item);
  }
  if (picked.size < 5) {
    for (const item of [...pool].sort(() => Math.random() - 0.5)) {
      if (picked.size >= 5) break;
      picked.add(item);
    }
  }
  return Array.from(picked).sort(() => Math.random() - 0.5);
}

const p3 = (n: number) => String(n).padStart(3, '0');

function defaultPageRange(
  p: number,
  startSurah?: number,
): { start: { s: number; a: number }; end: { s: number; a: number } } {
  const pageStartIdx = PS[p - 1] - 1;
  const lastIdx = p < 604 ? PS[p] - 2 : ALL.length - 1;
  const clampedLast = Math.max(pageStartIdx, lastIdx);
  let firstRef = ALL[pageStartIdx];
  if (startSurah) {
    const surahSlice = ALL.slice(pageStartIdx, clampedLast + 1);
    const found = surahSlice.find((item) => item.s === startSurah);
    if (found) firstRef = found;
  }
  const lastRef = ALL[clampedLast];
  return {
    start: { s: firstRef.s, a: firstRef.i },
    end: { s: lastRef.s, a: lastRef.i },
  };
}

export function GameView({
  initialPage,
  initialSurah,
  learnMode,
  qari,
  fontScale,
  soundEnabled,
  onToggleSound,
  onChangeQari,
  onRecordProgress,
  onFinishPage,
  onSaveLastPage,
  onPlayTone,
  onToast,
  onExit,
  backHandlerRef,
}: GameViewProps) {
  const isTestMode = learnMode === 'test';
  const isMemorizeMode = learnMode === 'memorize';
  const readMode = !isTestMode;

  const [pg, setPg] = useState(initialPage);
  const [targetSurah, setTargetSurah] = useState<number | undefined>(initialSurah);
  const [runNonce, setRunNonce] = useState(0);
  const [idx, setIdx] = useState(0);
  const [hearts, setHearts] = useState(5);
  const [stars, setStars] = useState(0);
  const [combo, setCombo] = useState(0);
  const [bestCombo, setBestCombo] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [hints, setHints] = useState(3);
  const [options, setOptions] = useState<string[]>([]);
  const [wrongOpts, setWrongOpts] = useState<Set<number>>(() => new Set());
  const [hintActive, setHintActive] = useState(false);
  const [overlay, setOverlay] = useState<GameOverlayState | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [scorePops, setScorePops] = useState<ScorePop[]>([]);
  const [comboBanner, setComboBanner] = useState<{ id: number; text: string } | null>(null);
  const [confetti, setConfetti] = useState<ConfettiPiece[]>([]);
  const [slideDir, setSlideDir] = useState<0 | 1 | -1>(0);
  const [slideTick, setSlideTick] = useState(0);

  // View mode toggle: 'mushaf' (Mushaf Biasa) vs 'translation' (Terjemah & Tafsir)
  const [viewMode, setViewMode] = useState<MushafViewMode>('mushaf');

  // Memorize mode masking toggle
  const [maskMemorize, setMaskMemorize] = useState(false);
  const [revealedAyahKey, setRevealedAyahKey] = useState<string | null>(null);

  // Audio state
  const [aS, setAS] = useState(0);
  const [aA, setAA] = useState(0);
  const [aPl, setAPl] = useState(false);
  const [audioErr, setAudioErr] = useState(false);

  // Playback & Tafsir settings popup state
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [tafsirSettingsOpen, setTafsirSettingsOpen] = useState(false);
  const [tafsirSettings, updateTafsirSettings, resetTafsirSettings] = useTafsirSettings();
  const initBounds = useMemo(
    () => defaultPageRange(initialPage, initialSurah),
    [initialPage, initialSurah],
  );
  const [rangeStart, setRangeStart] = useState(initBounds.start);
  const [rangeEnd, setRangeEnd] = useState(initBounds.end);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [repeatPerAyah, setRepeatPerAyah] = useState<number>(() => (isMemorizeMode ? 2 : 1));
  const [repeatRange, setRepeatRange] = useState<number>(() => (isMemorizeMode ? 0 : 1));
  const [curAyahRep, setCurAyahRep] = useState(1);
  const [curRangeRep, setCurRangeRep] = useState(1);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const aChRef = useRef(false);
  const ayahsRef = useRef<{ s: number; a: number }[]>([]);
  const pgRef = useRef(pg);
  const skipRangeResetRef = useRef(false);
  const aStateRef = useRef({ s: 0, a: 0, pl: false });
  const playbackRef = useRef({
    rangeStart,
    rangeEnd,
    playbackRate,
    repeatPerAyah,
    repeatRange,
    curAyahRep,
    curRangeRep,
  });
  const qariRef = useRef(qari);
  const lastTapRef = useRef(0);
  const fxIdRef = useRef(1);
  const armTimerRef = useRef<number | null>(null);
  const [armed, setArmed] = useState(false);
  const swipeRef = useRef({ x: 0, y: 0, t: 0 });
  const textRef = useRef<HTMLDivElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  qariRef.current = qari;
  pgRef.current = pg;
  aStateRef.current = { s: aS, a: aA, pl: aPl };
  playbackRef.current = {
    rangeStart,
    rangeEnd,
    playbackRate,
    repeatPerAyah,
    repeatRange,
    curAyahRep,
    curRangeRep,
  };

  const juz = juzOf(pg);
  const pageData = useMemo(() => buildMushafPage(pg), [pg]);
  const { words, rows, ayahs } = pageData;
  ayahsRef.current = ayahs;

  const startIdx = useMemo(() => {
    if (!targetSurah || pg !== initialPage) return 0;
    const found = words.findIndex((w) => w.s === targetSurah);
    return found >= 0 ? found : 0;
  }, [targetSurah, pg, initialPage, words]);

  const stopAudio = useCallback(() => {
    const au = audioRef.current;
    if (au) {
      au.pause();
    }
    setAS(0);
    setAA(0);
    setAPl(false);
  }, []);

  const playAt = useCallback(
    (s: number, a: number, chain: boolean, overrideQari?: string, overrideRate?: number) => {
      const au = audioRef.current;
      if (!au) return;
      aChRef.current = chain;
      setAS(s);
      setAA(a);
      setAPl(true);
      setAudioErr(false);
      const rq = overrideQari || qariRef.current;
      const rate = overrideRate ?? playbackRef.current.playbackRate;
      au.src = `https://everyayah.com/data/${rq}/${p3(s)}${p3(a)}.mp3`;
      au.playbackRate = rate;
      au.play()
        .then(() => {
          au.playbackRate = rate;
        })
        .catch((err) => {
          if (err && err.name !== 'AbortError') {
            setAPl(false);
            setAudioErr(true);
            onToast('Audio tidak dapat dimuat. Coba periksa koneksi atau pilih qari lain.');
          }
        });
    },
    [onToast],
  );

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  useEffect(() => {
    const au = new Audio();
    audioRef.current = au;

    const handleError = () => {
      setAPl(false);
      setAudioErr(true);
      onToast('Audio tidak dapat dimuat. Coba periksa koneksi atau pilih qari lain.');
    };

    const handleEnded = () => {
      const { s, a } = aStateRef.current;
      const pb = playbackRef.current;
      const list = ayahsRef.current;

      if (!aChRef.current) {
        setAPl(false);
        setAS(0);
        setAA(0);
        return;
      }

      const startOrd = ord(pb.rangeStart.s, pb.rangeStart.a);
      const endOrd = ord(pb.rangeEnd.s, pb.rangeEnd.a);
      const curOrd = ord(s, a);

      if (curOrd >= startOrd && curOrd <= endOrd) {
        if (pb.repeatPerAyah === 0 || pb.curAyahRep < pb.repeatPerAyah) {
          setCurAyahRep(pb.curAyahRep + 1);
          playAt(s, a, true);
          return;
        }
        if (curOrd < endOrd) {
          const nextRef = ALL[curOrd];
          if (nextRef) {
            setCurAyahRep(1);
            const nextPg = pageOfAyah(nextRef.s, nextRef.i);
            if (nextPg !== pgRef.current) {
              skipRangeResetRef.current = true;
              setSlideDir(nextPg > pgRef.current ? 1 : -1);
              setSlideTick((t) => t + 1);
              setPg(nextPg);
            }
            playAt(nextRef.s, nextRef.i, true);
            return;
          }
        }
        if (pb.repeatRange === 0 || pb.curRangeRep < pb.repeatRange) {
          const firstRef = ALL[startOrd - 1];
          if (firstRef) {
            setCurAyahRep(1);
            setCurRangeRep(pb.curRangeRep + 1);
            const startPg = pageOfAyah(firstRef.s, firstRef.i);
            if (startPg !== pgRef.current) {
              skipRangeResetRef.current = true;
              setSlideDir(startPg > pgRef.current ? 1 : -1);
              setSlideTick((t) => t + 1);
              setPg(startPg);
            }
            playAt(firstRef.s, firstRef.i, true);
            return;
          }
        }
        setAPl(false);
        setAS(0);
        setAA(0);
        setCurAyahRep(1);
        setCurRangeRep(1);
        onToast('Putaran rentang ayat selesai.');
        return;
      }

      const curIdx = list.findIndex((item) => item.s === s && item.a === a);
      if (curIdx >= 0 && curIdx < list.length - 1) {
        const next = list[curIdx + 1];
        setCurAyahRep(1);
        playAt(next.s, next.a, true);
      } else {
        setAPl(false);
        setAS(0);
        setAA(0);
      }
    };

    au.addEventListener('error', handleError);
    au.addEventListener('ended', handleEnded);

    return () => {
      au.pause();
      au.removeEventListener('error', handleError);
      au.removeEventListener('ended', handleEnded);
      audioRef.current = null;
    };
  }, [onToast, playAt]);

  // Reset game & default page range bounds when page or runNonce changes
  useEffect(() => {
    onSaveLastPage(pg);
    setIdx(startIdx);
    setHearts(5);
    setStars(0);
    setCombo(0);
    setBestCombo(0);
    setMistakes(0);
    setHints(3);
    setWrongOpts(new Set());
    setHintActive(false);
    setOverlay(null);
    setConfirmReset(false);
    setScorePops([]);
    setComboBanner(null);
    setConfetti([]);
    setRevealedAyahKey(null);
    lastTapRef.current = 0;
    setOptions(generateOptions(pg, words, startIdx, juz));

    if (skipRangeResetRef.current) {
      skipRangeResetRef.current = false;
    } else {
      const bounds = defaultPageRange(pg, pg === initialPage ? targetSurah : undefined);
      setRangeStart(bounds.start);
      setRangeEnd(bounds.end);
      setCurAyahRep(1);
      setCurRangeRep(1);
    }
  }, [pg, runNonce, words, juz, onSaveLastPage, startIdx, initialPage, targetSurah]);

  const fitLines = useCallback(() => {
    const root = textRef.current;
    if (!root) return;
    root.querySelectorAll<HTMLElement>('.ln').forEach((lineEl) => {
      lineEl.style.fontSize = '';
      if (lineEl.scrollWidth > 0) {
        const ratio = lineEl.clientWidth / lineEl.scrollWidth;
        if (ratio < 1) {
          const base = parseFloat(getComputedStyle(lineEl).fontSize);
          lineEl.style.fontSize = `${base * ratio * 0.98}px`;
        }
      }
    });
  }, []);

  useLayoutEffect(() => {
    if (viewMode === 'mushaf') {
      fitLines();
    }
  }, [fitLines, viewMode, pg, runNonce, fontScale, readMode, idx]);

  useEffect(() => {
    window.addEventListener('resize', fitLines);
    return () => window.removeEventListener('resize', fitLines);
  }, [fitLines]);

  useEffect(() => {
    if (readMode || viewMode !== 'mushaf' || !textRef.current) return;
    const curEl = textRef.current.querySelector('.w.cur');
    if (curEl) {
      curEl.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }, [idx, readMode, viewMode, pg, runNonce]);

  useEffect(() => {
    if (!readMode || !targetSurah || pg !== initialPage) return;
    const container = scrollContainerRef.current;
    if (!container) return;
    const targetEl = container.querySelector(`[data-s="${targetSurah}"]`);
    if (targetEl) {
      targetEl.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }
  }, [readMode, targetSurah, pg, initialPage, viewMode]);

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!aPl || !aS || !container) return;
    const hlEl = container.querySelector(`[data-s="${aS}"][data-a="${aA}"]`);
    if (hlEl) {
      hlEl.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }, [viewMode, aPl, aS, aA]);

  const turn = useCallback(
    (delta: 1 | -1) => {
      const nextPg = pg + delta;
      if (nextPg < 1 || nextPg > 604) return;

      if (!readMode && idx > startIdx && idx < words.length && !armed) {
        onToast('Ketuk atau geser lagi untuk pindah halaman. Progres saat ini akan diulang.');
        setArmed(true);
        if (armTimerRef.current) window.clearTimeout(armTimerRef.current);
        armTimerRef.current = window.setTimeout(() => {
          setArmed(false);
          armTimerRef.current = null;
        }, 3000);
        return;
      }

      if (armTimerRef.current) {
        window.clearTimeout(armTimerRef.current);
        armTimerRef.current = null;
      }
      setArmed(false);

      const wasPlayingInRead = readMode && aPl;
      stopAudio();
      setTargetSurah(undefined);
      setSlideDir(delta);
      setSlideTick((t) => t + 1);
      setPg(nextPg);
      setRunNonce((n) => n + 1);

      if (wasPlayingInRead) {
        const nextPageData = buildMushafPage(nextPg);
        if (nextPageData.ayahs.length > 0) {
          const firstAyah = nextPageData.ayahs[0];
          window.setTimeout(() => playAt(firstAyah.s, firstAyah.a, true), 0);
        }
      }
    },
    [pg, readMode, idx, startIdx, words.length, armed, aPl, stopAudio, playAt, onToast],
  );

  useEffect(() => {
    if (!backHandlerRef) return;
    backHandlerRef.current = () => {
      if (tafsirSettingsOpen) {
        setTafsirSettingsOpen(false);
        return true;
      }
      if (settingsOpen) {
        setSettingsOpen(false);
        return true;
      }
      if (confirmReset) {
        setConfirmReset(false);
        return true;
      }
      if (overlay) {
        setOverlay(null);
        return true;
      }
      return false;
    };
    return () => {
      backHandlerRef.current = null;
    };
  }, [backHandlerRef, tafsirSettingsOpen, settingsOpen, confirmReset, overlay]);

  useEffect(() => {
    return () => {
      if (armTimerRef.current) window.clearTimeout(armTimerRef.current);
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (overlay || confirmReset || settingsOpen || tafsirSettingsOpen) return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        turn(1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        turn(-1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [overlay, confirmReset, settingsOpen, tafsirSettingsOpen, turn]);

  const handleRestart = () => {
    stopAudio();
    setConfirmReset(false);
    setSlideDir(0);
    setRunNonce((n) => n + 1);
  };

  const spawnScorePop = (btnEl: HTMLButtonElement | null, text: string) => {
    if (!btnEl) return;
    const rect = btnEl.getBoundingClientRect();
    const id = fxIdRef.current++;
    setScorePops((prev) => [
      ...prev,
      { id, text, x: rect.left + rect.width / 2 - 22, y: rect.top - 4 },
    ]);
    window.setTimeout(() => {
      setScorePops((prev) => prev.filter((item) => item.id !== id));
    }, 900);
  };

  const triggerComboBanner = (text: string) => {
    const id = fxIdRef.current++;
    setComboBanner({ id, text });
    window.setTimeout(() => {
      setComboBanner((cur) => (cur && cur.id === id ? null : cur));
    }, 900);
  };

  const spawnConfetti = () => {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const pieces: ConfettiPiece[] = Array.from({ length: 40 }, (_, i) => ({
      id: i,
      left: Math.random() * 100,
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
      delay: Math.random() * 0.9,
    }));
    setConfetti(pieces);
    window.setTimeout(() => setConfetti([]), 3500);
  };

  const handleChooseOption = (
    word: string,
    optIndex: number,
    e: React.MouseEvent<HTMLButtonElement>,
  ) => {
    if (hearts <= 0 || idx >= words.length) return;
    const now = Date.now();
    if (lastTapRef.current && now - lastTapRef.current < 15000) {
      onRecordProgress({ t: (now - lastTapRef.current) / 1000 });
    }
    lastTapRef.current = now;

    if (word === words[idx].t) {
      const nextCombo = combo + 1;
      const nextBestCombo = Math.max(bestCombo, nextCombo);
      const gain = 10 + Math.min(nextCombo, 5) * 2;
      const nextStars = stars + gain;
      const nextIdx = idx + 1;

      setCombo(nextCombo);
      setBestCombo(nextBestCombo);
      setStars(nextStars);
      setIdx(nextIdx);
      setWrongOpts(new Set());
      setHintActive(false);

      spawnScorePop(e.currentTarget, `+${gain}`);
      onPlayTone(600 + Math.min(nextCombo, 20) * 20, 0.09);

      if (nextCombo % 5 === 0) {
        triggerComboBanner(`Combo x${nextCombo}! 🔥`);
        if (nextCombo % 20 === 0 && hearts < 5) {
          setHearts((h) => Math.min(5, h + 1));
          onToast('Bonus combo x20: +1 Nyawa!');
        }
      }

      const reachedTarget = onRecordProgress({ w: 1, c: 1, s: gain });
      if (reachedTarget > 0) {
        onToast('Target harian tercapai!');
      }

      if (nextIdx >= words.length) {
        setOptions([]);
        const perfect = mistakes === 0 && hearts === 5;
        const rating = mistakes === 0 ? 3 : mistakes <= 3 ? 2 : 1;
        const finalStars = nextStars + 50;
        setStars(finalStars);
        onFinishPage(pg, perfect, finalStars);
        [523, 659, 784, 1047].forEach((freq, i) => {
          window.setTimeout(() => onPlayTone(freq, 0.18), i * 140);
        });
        window.setTimeout(() => {
          spawnConfetti();
          setOverlay({
            title: 'MasyaAllah, Hebat!',
            msg: `Halaman ${pg} selesai! Kamu dapat bonus +50 bintang!`,
            win: true,
            rating,
            mistakes,
            bestCombo: nextBestCombo,
            finalStars,
          });
        }, 450);
      } else {
        setOptions(generateOptions(pg, words, nextIdx, juz));
      }
    } else {
      const nextHearts = hearts - 1;
      const nextMistakes = mistakes + 1;
      setHearts(nextHearts);
      setCombo(0);
      setMistakes(nextMistakes);
      setWrongOpts((prev) => new Set(prev).add(optIndex));
      onRecordProgress({ x: 1 });
      onPlayTone(180, 0.22);
      if (nextHearts <= 0) {
        window.setTimeout(() => {
          onPlayTone(150, 0.4);
          setOverlay({
            title: 'Ayo Coba Lagi!',
            msg: 'Jangan menyerah ya, kamu pasti bisa menyelesaikan halaman ini!',
            win: false,
            rating: 0,
            mistakes: nextMistakes,
            bestCombo,
            finalStars: stars,
          });
        }, 420);
      }
    }
  };

  const handleUseHint = () => {
    if (hints <= 0 || idx >= words.length || hintActive) return;
    setHints((h) => h - 1);
    setHintActive(true);
  };

  const toggleMainAudio = () => {
    if (!aS) {
      setCurAyahRep(1);
      setCurRangeRep(1);
      const startPg = pageOfAyah(rangeStart.s, rangeStart.a);
      if (startPg !== pg) {
        skipRangeResetRef.current = true;
        setPg(startPg);
      }
      playAt(rangeStart.s, rangeStart.a, true);
      return;
    }
    const au = audioRef.current;
    if (!au) return;
    if (aPl) {
      au.pause();
      setAPl(false);
    } else {
      au.playbackRate = playbackRate;
      au.play().catch(() => {});
      setAPl(true);
    }
  };

  const stepAudio = (delta: number) => {
    if (ayahs.length === 0) return;
    const cur = ayahs.findIndex((item) => item.s === aS && item.a === aA);
    const nextIdx = cur < 0 ? 0 : Math.min(ayahs.length - 1, Math.max(0, cur + delta));
    const target = ayahs[nextIdx];
    setCurAyahRep(1);
    playAt(target.s, target.a, true);
  };

  const handleApplySettingsAndPlay = (cfg: PlaybackRangeConfig) => {
    setRangeStart(cfg.rangeStart);
    setRangeEnd(cfg.rangeEnd);
    if (cfg.qari !== qari) onChangeQari(cfg.qari);
    setPlaybackRate(cfg.playbackRate);
    setRepeatPerAyah(cfg.repeatPerAyah);
    setRepeatRange(cfg.repeatRange);
    setCurAyahRep(1);
    setCurRangeRep(1);
    setSettingsOpen(false);

    const targetPg = pageOfAyah(cfg.rangeStart.s, cfg.rangeStart.a);
    if (targetPg !== pg) {
      skipRangeResetRef.current = true;
      setSlideDir(targetPg > pg ? 1 : -1);
      setSlideTick((t) => t + 1);
      setPg(targetPg);
    }
    playAt(cfg.rangeStart.s, cfg.rangeStart.a, true, cfg.qari, cfg.playbackRate);
  };

  const handleExit = () => {
    stopAudio();
    onExit();
  };

  const currentPageSurah = ayahs[0]?.s || 1;
  const headerSurah =
    aS ||
    (targetSurah && pg === initialPage
      ? targetSurah
      : !readMode && idx < words.length
        ? words[idx].s
        : currentPageSurah);
  const currentPageAyah =
    (targetSurah && pg === initialPage
      ? ayahs.find((item) => item.s === targetSurah)?.a
      : undefined) ||
    ayahs[0]?.a ||
    1;
  const hasMultiSurah = (PSU[pg]?.length || 0) > 1;
  const speedText = playbackRate === 1 ? '1x' : `${String(playbackRate).replace('.', ',')}x`;
  const repAyahText = repeatPerAyah === 0 ? '∞' : `${repeatPerAyah}x`;
  const repRangeText = repeatRange === 0 ? '∞' : `${repeatRange}x`;
  const testTotalWords = Math.max(1, words.length - startIdx);
  const testDoneWords = Math.max(0, idx - startIdx);

  const showPuzzleUI = viewMode === 'mushaf' && !readMode;

  return (
    <section className="game-shell" aria-label="Area bermain halaman mushaf">
      <div className="max-w-[540px] mx-auto h-full flex flex-col gap-2 p-2.5 sm:p-3.5">
        {/* Top Bar ala Ayat Ceria + Pojok Kanan Atas: Mushaf | Terjemah */}
        <div className="flex items-center justify-between gap-1.5 sm:gap-2">
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleExit}
              aria-label="Keluar"
              className="ac-sq"
            >
              <Icon name="close" />
            </button>
            <button
              type="button"
              disabled={pg <= 1}
              onClick={() => turn(-1)}
              aria-label="Halaman sebelumnya"
              className="ac-sq"
            >
              <Icon name="back" />
            </button>
          </div>

          <div className="flex-1 min-w-0 text-center leading-[1.12] px-0.5">
            <b className="block text-[0.95rem] sm:text-[1.12rem] font-extrabold text-[var(--ink)] truncate">
              {sName(headerSurah)}
              {hasMultiSurah && !(targetSurah && pg === initialPage) ? ' +' : ''}
            </b>
            <span
              className="block text-[1.05rem] sm:text-[1.22rem] leading-[1.15] text-[var(--ink)] truncate"
              style={{ fontFamily: 'var(--ar)', direction: 'rtl' }}
            >
              {AR[headerSurah - 1]}
            </span>
            <small className="block text-[0.68rem] sm:text-[0.74rem] font-bold text-[var(--ink)]/80 tabular truncate">
              Juz {juz} · hal {pg}
            </small>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={pg >= 604}
              onClick={() => turn(1)}
              aria-label="Halaman berikutnya"
              className="ac-sq"
            >
              <Icon name="back" className="-scale-x-100" />
            </button>

            {/* Pojok Kanan Atas: Switcher Mushaf Biasa <-> Terjemah & Tafsir */}
            <div
              className="inline-flex items-center p-1 rounded-[16px] bg-[var(--card)] shadow-[0_4px_0_rgba(19,42,62,0.14)] shrink-0"
              role="tablist"
              aria-label="Pilih tampilan mushaf atau terjemahan"
            >
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'mushaf'}
                onClick={() => setViewMode('mushaf')}
                className={`inline-flex items-center gap-1 min-h-[38px] px-2.5 sm:px-3 rounded-[12px] text-[0.74rem] sm:text-[0.8rem] font-extrabold whitespace-nowrap transition-colors ${
                  viewMode === 'mushaf'
                    ? 'bg-[#528807] text-white shadow-[0_2px_0_#3c6704]'
                    : 'text-[var(--mut)] hover:text-[var(--ink)]'
                }`}
              >
                <Icon name="quran" className="hidden min-[420px]:inline-block" />
                Mushaf
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'translation'}
                onClick={() => setViewMode('translation')}
                className={`inline-flex items-center gap-1 min-h-[38px] px-2.5 sm:px-3 rounded-[12px] text-[0.74rem] sm:text-[0.8rem] font-extrabold whitespace-nowrap transition-colors ${
                  viewMode === 'translation'
                    ? 'bg-[#528807] text-white shadow-[0_2px_0_#3c6704]'
                    : 'text-[var(--mut)] hover:text-[var(--ink)]'
                }`}
              >
                <Icon name="translate" className="hidden min-[420px]:inline-block" />
                Terjemah
              </button>
            </div>
          </div>
        </div>

        {/* HUD Bar (Play Mode) OR Audio/Memorize Strip */}
        {showPuzzleUI ? (
          <div className="flex items-center gap-1.5 sm:gap-2">
            <div className="flex items-center gap-0.5 shrink-0" aria-label={`${hearts} dari 5 nyawa`}>
              {Array.from({ length: 5 }, (_, i) => (
                <span
                  key={i}
                  className={`grid text-[1rem] sm:text-[1.12rem] transition-transform ${
                    i < hearts
                      ? 'text-[#e5484d] drop-shadow-[0_1px_0_rgba(255,255,255,0.65)]'
                      : 'text-[var(--ink)]/25'
                  }`}
                >
                  <Icon name="heart" />
                </span>
              ))}
            </div>

            <div className="flex-1 h-2.5 bg-white/75 dark:bg-white/15 rounded-full overflow-hidden shadow-inner">
              <div
                className="h-full rounded-full transition-[width] duration-300 bg-[#7cb518]"
                style={{
                  width: `${(testDoneWords / testTotalWords) * 100}%`,
                }}
              />
            </div>

            <span className="ac-pill tabular shrink-0">
              <Icon name="star" className="text-[#f5b800]" />
              {stars}
            </span>

            {onToggleSound && (
              <button
                type="button"
                onClick={onToggleSound}
                aria-label={soundEnabled ? 'Matikan suara efek' : 'Nyalakan suara efek'}
                className="ac-pill !px-2.5 shrink-0"
              >
                <Icon name={soundEnabled ? 'volume' : 'volumeoff'} />
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (idx === startIdx && stars === 0 && hearts === 5) {
                  handleRestart();
                } else {
                  setConfirmReset(true);
                }
              }}
              aria-label="Reset halaman"
              className="ac-rb shrink-0"
            >
              <Icon name="refresh" />
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2 text-[0.78rem]">
            <span className="ac-pill !py-1 !px-3 !min-h-[30px] text-[0.74rem] truncate max-w-[58%]">
              {isMemorizeMode
                ? `Hafal: ${sName(rangeStart.s)} ${rangeStart.s}:${rangeStart.a}–${rangeEnd.s}:${rangeEnd.a}`
                : `${isTestMode ? 'Terjemah' : 'Baca & Dengar'} · Hal. ${pg}`}
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              {isMemorizeMode && (
                <button
                  type="button"
                  onClick={() => {
                    setMaskMemorize((m) => !m);
                    setRevealedAyahKey(null);
                  }}
                  className={`tool-btn min-h-[32px] px-2.5 text-[0.74rem] ${
                    maskMemorize ? 'bg-[#528807] border-[#3c6704] text-white' : 'bg-[var(--card)]'
                  }`}
                >
                  <Icon
                    name={maskMemorize ? 'eyeoff' : 'eye'}
                    className={maskMemorize ? 'text-white' : 'text-[var(--p2)]'}
                  />
                  {maskMemorize ? 'Tampil' : 'Samarkan'}
                </button>
              )}
              {readMode && (
                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  className="ac-pill !text-[0.74rem]"
                  aria-label="Buka pengaturan pemutaran"
                >
                  <Icon name="sliders" className="text-[var(--p2)]" />
                  Atur
                </button>
              )}
              {onToggleSound && (
                <button
                  type="button"
                  onClick={onToggleSound}
                  aria-label={soundEnabled ? 'Matikan suara efek' : 'Nyalakan suara efek'}
                  className="ac-pill !px-2.5"
                >
                  <Icon name={soundEnabled ? 'volume' : 'volumeoff'} />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Mushaf / Translation Paper Card */}
        <div
          ref={scrollContainerRef}
          className="mushaf-scroll"
          onTouchStart={(e) => {
            const t = e.touches[0];
            swipeRef.current = { x: t.clientX, y: t.clientY, t: Date.now() };
          }}
          onTouchEnd={(e) => {
            const t = e.changedTouches[0];
            const dx = t.clientX - swipeRef.current.x;
            const dy = t.clientY - swipeRef.current.y;
            if (
              Math.abs(dx) > 60 &&
              Math.abs(dx) > Math.abs(dy) * 1.5 &&
              Date.now() - swipeRef.current.t < 700
            ) {
              turn(dx > 0 ? 1 : -1);
            }
          }}
        >
          {viewMode === 'mushaf' ? (
            <div
              key={`${pg}-${slideTick}`}
              ref={textRef}
              className={`mushaf-text ${slideDir > 0 ? 'inL' : slideDir < 0 ? 'inR' : ''}`}
            >
              {rows.map((r, rIdx) => {
                if (r.k === 'hd') {
                  return (
                    <div key={`hd-${rIdx}`} className="bn">
                      سورة {AR[r.s - 1]}
                    </div>
                  );
                }
                if (r.k === 'bs') {
                  return (
                    <div key={`bs-${rIdx}`} className="bs">
                      {BSM}
                    </div>
                  );
                }
                return r.ln.map((lineTokens, lIdx) => (
                  <div key={`ln-${rIdx}-${lIdx}`} className="ln">
                    {lineTokens.map((tok, tIdx) => {
                      const wordInfo = words[tok.w];
                      const ayahKey = `${wordInfo.s}:${wordInfo.a}`;
                      const isHighlighted = readMode && wordInfo.s === aS && wordInfo.a === aA;
                      const isBlurredMem =
                        isMemorizeMode &&
                        maskMemorize &&
                        revealedAyahKey !== ayahKey &&
                        !(aPl && isHighlighted);

                      if (tok.m != null) {
                        const showNum = readMode || tok.w < idx;
                        return (
                          <span
                            key={`m-${tok.w}-${tIdx}`}
                            data-s={wordInfo.s}
                            data-a={wordInfo.a}
                            onClick={
                              readMode
                                ? () => {
                                    setCurAyahRep(1);
                                    playAt(wordInfo.s, wordInfo.a, true);
                                  }
                                : undefined
                            }
                            className={`n ${isHighlighted ? 'hl' : ''} ${
                              readMode ? 'cursor-pointer' : ''
                            }`}
                          >
                            {showNum ? ar(tok.m) : ''}
                          </span>
                        );
                      }

                      const visible = readMode || tok.w < idx;
                      const justSolved = !readMode && tok.w === idx - 1;
                      const isCurrent = !readMode && tok.w === idx;

                      return (
                        <span
                          key={`w-${tok.w}`}
                          data-s={wordInfo.s}
                          data-a={wordInfo.a}
                          onClick={
                            readMode
                              ? () => {
                                  if (isMemorizeMode && maskMemorize) {
                                    setRevealedAyahKey((prev) =>
                                      prev === ayahKey ? null : ayahKey,
                                    );
                                    return;
                                  }
                                  setCurAyahRep(1);
                                  playAt(wordInfo.s, wordInfo.a, true);
                                }
                              : undefined
                          }
                          className={`w ${
                            visible
                              ? justSolved
                                ? 'ok'
                                : ''
                              : `ph ${isCurrent ? 'cur' : ''}`
                          } ${isHighlighted ? 'hl' : ''} ${isBlurredMem ? 'blur-mem' : ''} ${
                            readMode ? 'cursor-pointer' : ''
                          }`}
                        >
                          {wordInfo.t}
                        </span>
                      );
                    })}
                  </div>
                ));
              })}
              <div className="pn">{ar(pg)}</div>
            </div>
          ) : (
            <MushafTranslationPane
              page={pg}
              activeAudioSurah={aS}
              activeAudioAyah={aA}
              isAudioPlaying={aPl}
              isMemorizeMasked={isMemorizeMode && maskMemorize}
              revealedAyahKey={revealedAyahKey}
              onTogglePeekAyah={(ayahKey) =>
                setRevealedAyahKey((prev) => (prev === ayahKey ? null : ayahKey))
              }
              onPlayAyah={(s, a) => {
                if (aS === s && aA === a && aPl) {
                  stopAudio();
                } else {
                  setCurAyahRep(1);
                  playAt(s, a, true);
                }
              }}
              onOpenTafsirSettings={() => setTafsirSettingsOpen(true)}
            />
          )}
        </div>

        {/* Bottom Tray ala Ayat Ceria */}
        {showPuzzleUI ? (
          <div className="ac-tray">
            <div className="flex flex-wrap items-center justify-between gap-1.5 mb-2">
              <div className="flex items-center gap-1.5 font-extrabold text-[0.9rem]">
                <span>Pilih kata yang benar</span>
                {combo >= 2 && (
                  <span className="inline-flex items-center rounded-full bg-[#fff3d6] dark:bg-[#4a3210] text-[#d97706] dark:text-[#ffd466] px-2 py-0.5 text-[0.72rem] font-extrabold tabular">
                    🔥 x{combo}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    if (idx < words.length) {
                      playAt(words[idx].s, words[idx].a, false);
                    }
                  }}
                  className="tool-btn"
                  aria-label="Dengarkan ayat saat ini"
                >
                  <Icon name="headset" className="text-[#4a9be0]" />
                  Dengar
                </button>
                <button
                  type="button"
                  onClick={handleUseHint}
                  disabled={hints <= 0 || idx >= words.length}
                  className={`tool-btn ${hintActive ? 'on' : ''}`}
                  aria-label="Gunakan petunjuk"
                >
                  <Icon name="bulb" className={hintActive ? 'text-white' : 'text-[#f5b800]'} />
                  Petunjuk <b className="tabular">{hints}</b>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap justify-center gap-2 sm:gap-2.5">
              {options.map((optWord, i) => {
                const isTip = hintActive && idx < words.length && optWord === words[idx].t;
                const isBad = wrongOpts.has(i);
                return (
                  <button
                    key={`${idx}-${i}-${optWord}`}
                    type="button"
                    disabled={isBad}
                    onClick={(e) => handleChooseOption(optWord, i, e)}
                    className={`opt-btn ${isBad ? 'bad' : ''} ${isTip ? 'tip' : ''}`}
                  >
                    {optWord}
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="ac-tray">
            <div className="flex justify-between items-center gap-2 font-bold text-[0.8rem] mb-2">
              <span className="truncate tabular text-[var(--mut)]">
                {aS
                  ? `Ayat ${aA}, ${sName(aS)} · Ulang ${curAyahRep}/${repAyahText} · Putaran ${curRangeRep}/${repRangeText}`
                  : isMemorizeMode && maskMemorize
                    ? 'Ketuk kata untuk intip, atau tekan Putar'
                    : 'Ketuk kata atau tekan Putar untuk mulai'}
              </span>
              {readMode && (
                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  className="inline-flex items-center gap-1 rounded-full bg-[#528807] shadow-[0_2px_0_#3c6704] px-3 py-1 min-h-[30px] text-[0.74rem] font-extrabold text-white shrink-0 tabular"
                >
                  <Icon name="sliders" className="text-white" />
                  {speedText} · {repAyahText}
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => stepAudio(-1)}
                aria-label="Ayat sebelumnya"
                className="ac-sq"
              >
                <Icon name="back" />
              </button>
              <button
                type="button"
                onClick={toggleMainAudio}
                aria-label="Putar atau jeda"
                className="ac-btn !rounded-full !p-0 w-[48px] h-[48px] min-h-[48px] shrink-0 text-[1.35rem]"
              >
                <Icon name={aPl ? 'pause' : 'play'} />
              </button>
              <button
                type="button"
                onClick={() => stepAudio(1)}
                aria-label="Ayat berikutnya"
                className="ac-sq"
              >
                <Icon name="back" className="-scale-x-100" />
              </button>
              <select
                aria-label="Syaikh"
                value={qari}
                onChange={(e) => {
                  const nextQari = e.target.value;
                  onChangeQari(nextQari);
                  if (aPl && aS) {
                    playAt(aS, aA, aChRef.current, nextQari);
                  }
                }}
                className="q-input flex-1 min-w-0 min-h-[42px] py-1.5 px-2.5 text-[0.84rem]"
              >
                {QARI.map(([id, name, note]) => (
                  <option key={id} value={id}>
                    {name}
                    {note ? ` (${note})` : ''}
                  </option>
                ))}
              </select>
            </div>

            {audioErr && (
              <div className="mt-2 rounded-xl px-3 py-2 text-[0.82rem] bg-[color-mix(in_srgb,var(--pink)_12%,transparent)]">
                Audio tidak dapat dimuat saat ini. Periksa koneksi internet Anda atau coba pilih
                qari lain.
              </div>
            )}
          </div>
        )}
      </div>

      {/* Floating +Score Pops */}
      {scorePops.map((pop) => (
        <div key={pop.id} className="ac-fx" style={{ left: pop.x, top: pop.y }}>
          {pop.text}
        </div>
      ))}

      {/* Combo Milestone Banner */}
      {comboBanner && (
        <div key={comboBanner.id} className="ac-cmb">
          {comboBanner.text}
        </div>
      )}

      {/* Celebratory Confetti */}
      {confetti.map((piece) => (
        <i
          key={piece.id}
          className="ac-cf"
          style={{
            left: `${piece.left}%`,
            backgroundColor: piece.color,
            animationDelay: `${piece.delay}s`,
          }}
        />
      ))}

      {/* Pengaturan Pemutaran Modal */}
      <PlaybackSettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        currentPage={pg}
        currentSurah={aS || headerSurah}
        currentJuz={juz}
        currentAyah={aA || currentPageAyah}
        initialConfig={{
          rangeStart,
          rangeEnd,
          qari,
          playbackRate,
          repeatPerAyah,
          repeatRange,
        }}
        onApplyAndPlay={handleApplySettingsAndPlay}
      />

      {/* Pengaturan Tafsir & Terjemah Modal */}
      <TafsirSettingsModal
        open={tafsirSettingsOpen}
        onClose={() => setTafsirSettingsOpen(false)}
        settings={tafsirSettings}
        onUpdate={updateTafsirSettings}
        onReset={resetTafsirSettings}
      />

      {/* Reset Page Confirmation Modal (no window.confirm) */}
      {confirmReset && (
        <div
          className="fixed inset-0 bg-black/55 flex items-center justify-center p-4 z-50"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-pg-title"
        >
          <div className="bg-[var(--card)] rounded-[26px] p-5 text-center max-w-[340px] w-full shadow-2xl">
            <div className="grid place-items-center w-14 h-14 mx-auto mb-2.5 rounded-2xl bg-[#fee2e2] text-[#e5484d] text-[1.7rem]">
              <Icon name="refresh" />
            </div>
            <h2 id="reset-pg-title" className="text-[1.25rem] font-extrabold text-[var(--ink)]">
              Ulangi halaman ini?
            </h2>
            <p className="text-[0.88rem] text-[var(--mut)] mt-1 mb-4">
              Semua kata yang sudah tersusun di halaman {pg} akan dimulai lagi dari awal.
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                className="ac-btn soft"
                onClick={() => setConfirmReset(false)}
              >
                Batal
              </button>
              <button
                type="button"
                className="ac-btn"
                onClick={handleRestart}
              >
                Ya, ulangi
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Win / Lose Overlay ala Ayat Ceria */}
      {overlay && (
        <div
          className="fixed inset-0 bg-black/55 flex items-center justify-center p-4 z-50"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ov-title"
        >
          <div className="bg-[var(--card)] rounded-[28px] p-6 text-center max-w-[360px] w-full shadow-2xl">
            <div
              className={`grid place-items-center w-[76px] h-[76px] mx-auto mb-2 rounded-full text-[2.2rem] ${
                overlay.win
                  ? 'bg-[#fff7d6] text-[#f5b800]'
                  : 'bg-[#fee2e2] text-[#e5484d]'
              }`}
            >
              <Icon name={overlay.win ? 'trophy' : 'heartoff'} />
            </div>

            <h2 id="ov-title" className="text-[1.6rem] font-extrabold text-[var(--ink)]">
              {overlay.title}
            </h2>

            {overlay.win && (
              <div
                className="text-[2rem] tracking-[4px] my-1 select-none"
                aria-label={`${overlay.rating} dari 3 bintang`}
              >
                <span className="text-[#f5b800]">{'★'.repeat(overlay.rating)}</span>
                <span className="text-[var(--line)]">{'☆'.repeat(3 - overlay.rating)}</span>
              </div>
            )}

            <p className="text-[0.88rem] font-bold text-[var(--mut)] mt-1">
              {sName(currentPageSurah)} · Hal. {pg}
            </p>

            {overlay.win ? (
              <div className="flex justify-center gap-3 my-3 font-extrabold text-[0.95rem] tabular">
                <span className="ac-pill">⭐ {overlay.finalStars}</span>
                <span className="ac-pill">🔥 x{overlay.bestCombo}</span>
                <span className="ac-pill">❌ {overlay.mistakes}</span>
              </div>
            ) : (
              <p className="text-[0.9rem] text-[var(--mut)] my-3">{overlay.msg}</p>
            )}

            <div className="flex flex-col gap-2.5 mt-3">
              {overlay.win ? (
                <>
                  {pg < 604 && (
                    <button
                      type="button"
                      className="ac-btn w-full"
                      onClick={() => {
                        setTargetSurah(undefined);
                        setSlideDir(1);
                        setSlideTick((t) => t + 1);
                        setPg((p) => p + 1);
                        setRunNonce((n) => n + 1);
                      }}
                    >
                      Lanjut Hal. {pg + 1} ›
                    </button>
                  )}
                  <button type="button" className="ac-btn alt w-full" onClick={handleRestart}>
                    Ulangi
                  </button>
                  <button type="button" className="ac-btn soft w-full" onClick={handleExit}>
                    Menu
                  </button>
                </>
              ) : (
                <>
                  <button type="button" className="ac-btn w-full" onClick={handleRestart}>
                    Coba lagi
                  </button>
                  <button type="button" className="ac-btn soft w-full" onClick={handleExit}>
                    Keluar
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

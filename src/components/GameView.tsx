import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { LearnMode, LineToken, MushafRow, MushafViewMode, WordItem } from '../types';
import {
  ALL,
  AR,
  BSM,
  PS,
  QARI,
  ar,
  juzOf,
  ord,
  pageOfAyah,
  poolOf,
  sName,
  toks,
  wlen,
} from '../utils/quran';
import { Icon } from './Icons';
import { MushafTranslationPane } from './MushafTranslationPane';
import { PlaybackSettingsModal, type PlaybackRangeConfig } from './PlaybackSettingsModal';

interface GameViewProps {
  initialPage: number;
  learnMode: LearnMode;
  qari: string;
  fontScale: number;
  soundEnabled: boolean;
  onChangeQari: (qari: string) => void;
  onRecordProgress: (delta: { w?: number; c?: number; x?: number; s?: number; p?: number; t?: number }) => number;
  onFinishPage: (page: number, perfect: boolean, totalStars: number) => void;
  onSaveLastPage: (page: number) => void;
  onPlayTone: (freq: number, dur?: number) => void;
  onToast: (msg: string) => void;
  onExit: () => void;
}

interface PageLayoutResult {
  words: WordItem[];
  rows: MushafRow[];
  ayahs: { s: number; a: number }[];
}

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

function generateOptions(words: WordItem[], index: number, juz: number): string[] {
  if (index >= words.length) return [];
  const ans = words[index].t;
  const len = wlen(ans);
  const pool = poolOf(juz);
  let candidates = pool.filter((p) => p !== ans && Math.abs(wlen(p) - len) <= 2);
  if (candidates.length < 3) {
    candidates = pool.filter((p) => p !== ans);
  }
  const distractors = [...candidates].sort(() => Math.random() - 0.5).slice(0, 3);
  return [ans, ...distractors].sort(() => Math.random() - 0.5);
}

const p3 = (n: number) => String(n).padStart(3, '0');

function defaultPageRange(p: number): { start: { s: number; a: number }; end: { s: number; a: number } } {
  const firstRef = ALL[PS[p - 1] - 1];
  const lastIdx = p < 604 ? PS[p] - 2 : ALL.length - 1;
  const lastRef = ALL[Math.max(PS[p - 1] - 1, lastIdx)];
  return {
    start: { s: firstRef.s, a: firstRef.i },
    end: { s: lastRef.s, a: lastRef.i },
  };
}

export function GameView({
  initialPage,
  learnMode,
  qari,
  fontScale,
  onChangeQari,
  onRecordProgress,
  onFinishPage,
  onSaveLastPage,
  onPlayTone,
  onToast,
  onExit,
}: GameViewProps) {
  const isTestMode = learnMode === 'test';
  const isMemorizeMode = learnMode === 'memorize';
  const readMode = !isTestMode;

  const [pg, setPg] = useState(initialPage);
  const [runNonce, setRunNonce] = useState(0);
  const [idx, setIdx] = useState(0);
  const [hearts, setHearts] = useState(5);
  const [stars, setStars] = useState(0);
  const [hints, setHints] = useState(3);
  const [pkW, setPkW] = useState(5);
  const [pkA, setPkA] = useState(3);
  const [peekTarget, setPeekTarget] = useState<{ w?: number; s?: number; a?: number } | null>(null);
  const [options, setOptions] = useState<string[]>([]);
  const [wrongOpts, setWrongOpts] = useState<Set<number>>(() => new Set());
  const [hintActive, setHintActive] = useState(false);
  const [overlay, setOverlay] = useState<{ title: string; msg: string; win: boolean } | null>(null);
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

  // Playback settings popup state (matching Pengaturan Pemutaran)
  const [settingsOpen, setSettingsOpen] = useState(false);
  const initBounds = useMemo(() => defaultPageRange(initialPage), [initialPage]);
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

  // Sync playbackRate dynamically while playing
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  // Initialize single Audio element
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

      // Repeat within configured range [rangeStart .. rangeEnd] (works across pages too!)
      if (curOrd >= startOrd && curOrd <= endOrd) {
        if (pb.repeatPerAyah === 0 || pb.curAyahRep < pb.repeatPerAyah) {
          setCurAyahRep(pb.curAyahRep + 1);
          playAt(s, a, true);
          return;
        }
        if (curOrd < endOrd) {
          const nextRef = ALL[curOrd]; // ord is 1-based, so ALL[curOrd] is the next ayah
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
        // Reached end of range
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

      // Fallback sequential page playback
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

  // Reset game & default page range bounds when page or runNonce changes manually
  useEffect(() => {
    onSaveLastPage(pg);
    setIdx(0);
    setHearts(5);
    setStars(0);
    setHints(3);
    setPkW(5);
    setPkA(3);
    setPeekTarget(null);
    setWrongOpts(new Set());
    setHintActive(false);
    setOverlay(null);
    setRevealedAyahKey(null);
    lastTapRef.current = 0;
    setOptions(generateOptions(words, 0, juz));

    if (skipRangeResetRef.current) {
      skipRangeResetRef.current = false;
    } else {
      const bounds = defaultPageRange(pg);
      setRangeStart(bounds.start);
      setRangeEnd(bounds.end);
      setCurAyahRep(1);
      setCurRangeRep(1);
    }
  }, [pg, runNonce, words, juz, onSaveLastPage]);

  // Fit lines to container width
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
  }, [fitLines, viewMode, pg, runNonce, fontScale, readMode, idx, peekTarget]);

  useEffect(() => {
    window.addEventListener('resize', fitLines);
    return () => window.removeEventListener('resize', fitLines);
  }, [fitLines]);

  // Auto-scroll current target word in test mode
  useEffect(() => {
    if (readMode || viewMode !== 'mushaf' || !textRef.current) return;
    const curEl = textRef.current.querySelector('.w.cur');
    if (curEl) {
      curEl.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }, [idx, readMode, viewMode, pg, runNonce]);

  // Auto-scroll highlighted ayah in audio/translation modes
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

      if (!readMode && idx > 0 && idx < words.length && !armed) {
        onToast('Geser atau ketuk lagi untuk pindah. Hafalan halaman ini akan diulang.');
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
    [pg, readMode, idx, words.length, armed, aPl, stopAudio, playAt, onToast],
  );

  useEffect(() => {
    return () => {
      if (armTimerRef.current) window.clearTimeout(armTimerRef.current);
    };
  }, []);

  // Keyboard navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (overlay || settingsOpen) return;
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
  }, [overlay, settingsOpen, turn]);

  const handleRestart = () => {
    stopAudio();
    setSlideDir(0);
    setRunNonce((n) => n + 1);
  };

  const handleChooseOption = (word: string, optIndex: number) => {
    if (hearts <= 0 || idx >= words.length) return;
    const now = Date.now();
    if (lastTapRef.current && now - lastTapRef.current < 15000) {
      onRecordProgress({ t: (now - lastTapRef.current) / 1000 });
    }
    lastTapRef.current = now;

    if (word === words[idx].t) {
      const nextStars = stars + 10;
      const nextIdx = idx + 1;
      setStars(nextStars);
      setIdx(nextIdx);
      setWrongOpts(new Set());
      setHintActive(false);
      onPlayTone(660, 0.09);
      const reachedTarget = onRecordProgress({ w: 1, c: 1, s: 10 });
      if (reachedTarget > 0) {
        onToast('Target harian tercapai!');
      }

      if (nextIdx >= words.length) {
        setOptions([]);
        const perfect = hearts === 5;
        const finalStars = nextStars + 50;
        setStars(finalStars);
        onFinishPage(pg, perfect, finalStars);
        [523, 659, 784].forEach((freq, i) => {
          window.setTimeout(() => onPlayTone(freq, 0.15), i * 140);
        });
        window.setTimeout(() => {
          setOverlay({
            title: 'Maa syaa Allah!',
            msg: `Halaman ${pg} selesai. Kamu mendapat ${finalStars} bintang, termasuk bonus 50${
              perfect ? ', tanpa salah.' : '.'
            }`,
            win: true,
          });
        }, 400);
      } else {
        setOptions(generateOptions(words, nextIdx, juz));
      }
    } else {
      const nextHearts = hearts - 1;
      setHearts(nextHearts);
      setWrongOpts((prev) => new Set(prev).add(optIndex));
      onRecordProgress({ x: 1 });
      onPlayTone(170, 0.2);
      if (nextHearts <= 0) {
        window.setTimeout(() => {
          setOverlay({
            title: 'Nyawa habis',
            msg: 'Jangan menyerah, coba lagi dan perhatikan urutan katanya.',
            win: false,
          });
        }, 400);
      }
    }
  };

  const handleUseHint = () => {
    if (hints <= 0 || idx >= words.length) return;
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

  const isPeekingWord = (wordIdx: number) => {
    if (!peekTarget) return false;
    if (peekTarget.w != null) return peekTarget.w === wordIdx;
    return words[wordIdx].s === peekTarget.s && words[wordIdx].a === peekTarget.a;
  };

  const handleExit = () => {
    stopAudio();
    onExit();
  };

  const currentPageSurah = ayahs[0]?.s || 1;
  const currentPageAyah = ayahs[0]?.a || 1;
  const speedText = playbackRate === 1 ? '1x' : `${String(playbackRate).replace('.', ',')}x`;
  const repAyahText = repeatPerAyah === 0 ? '∞' : `${repeatPerAyah}x`;
  const repRangeText = repeatRange === 0 ? '∞' : `${repeatRange}x`;

  const showPuzzleUI = viewMode === 'mushaf' && !readMode;
  const modeTitle = isMemorizeMode
    ? 'Menghafal'
    : readMode
      ? 'Baca & Dengar'
      : 'Tes Hafalan';

  return (
    <section className="game-shell" aria-label="Area belajar halaman mushaf">
      <div className="max-w-[680px] mx-auto h-full flex flex-col gap-2 p-2.5 sm:p-3.5">
        {/* Top Header Row with Mushaf / Terjemah mode toggle in top-right corner */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={handleExit}
              aria-label="Kembali"
              className="grid place-items-center w-[40px] h-[40px] shrink-0 rounded-xl bg-[var(--card)] border border-[var(--line)] text-[1.05rem] shadow-xs"
            >
              <Icon name="back" />
            </button>
            <div className="min-w-0">
              <b className="block text-[0.95rem] sm:text-[1rem] font-extrabold leading-tight truncate">
                {modeTitle}
              </b>
              <span className="block text-[0.72rem] text-[var(--mut)] truncate tabular">
                {sName(currentPageSurah)} · Hal. {pg} · Juz {juz}
              </span>
            </div>
          </div>

          {/* Pojok Kanan Atas: Tombol peralihan mode Mushaf Biasa <-> Terjemah & Tafsir */}
          <div
            className="inline-flex items-center p-0.5 rounded-xl bg-[var(--soft)] border border-[var(--line)] shrink-0"
            role="tablist"
            aria-label="Pilih tampilan mushaf atau terjemahan"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'mushaf'}
              onClick={() => setViewMode('mushaf')}
              className={`inline-flex items-center gap-1 min-h-[34px] px-2.5 rounded-[10px] text-[0.76rem] font-extrabold whitespace-nowrap transition-colors ${
                viewMode === 'mushaf'
                  ? 'bg-[var(--deep)] text-white shadow-xs'
                  : 'text-[var(--mut)] hover:text-[var(--ink)]'
              }`}
            >
              <Icon name="quran" />
              Mushaf
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'translation'}
              onClick={() => setViewMode('translation')}
              className={`inline-flex items-center gap-1 min-h-[34px] px-2.5 rounded-[10px] text-[0.76rem] font-extrabold whitespace-nowrap transition-colors ${
                viewMode === 'translation'
                  ? 'bg-[var(--deep)] text-white shadow-xs'
                  : 'text-[var(--mut)] hover:text-[var(--ink)]'
              }`}
            >
              <Icon name="translate" />
              Terjemah
            </button>
          </div>
        </div>

        {/* Contextual Sub-Bar (Test progress OR Memorize/Audio controls) */}
        {showPuzzleUI ? (
          <div className="flex items-center gap-2 text-[0.9rem]">
            <div className="flex gap-0.5 shrink-0" aria-label={`${hearts} dari 5 nyawa`}>
              {Array.from({ length: 5 }, (_, i) => (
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
                className="h-full rounded-full transition-[width] duration-300"
                style={{
                  width: `${words.length ? (idx / words.length) * 100 : 0}%`,
                  background: 'linear-gradient(90deg, #10b981, #2f95ff, #ffb72b)',
                }}
              />
            </div>
            <span className="flex items-center gap-1 font-extrabold text-[var(--acc)] tabular shrink-0">
              <Icon name="star" />
              {stars}
            </span>
            <button
              type="button"
              onClick={handleRestart}
              aria-label="Ulangi halaman"
              className="grid place-items-center w-[36px] h-[36px] shrink-0 rounded-xl bg-[var(--card)] border border-[var(--line)] text-[1rem]"
            >
              <Icon name="refresh" />
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2 text-[0.8rem]">
            <span className="text-[var(--mut)] font-semibold truncate tabular">
              Rentang: {sName(rangeStart.s)} {rangeStart.s}:{rangeStart.a} – {sName(rangeEnd.s)}{' '}
              {rangeEnd.s}:{rangeEnd.a}
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              {isMemorizeMode && (
                <button
                  type="button"
                  onClick={() => {
                    setMaskMemorize((m) => !m);
                    setRevealedAyahKey(null);
                  }}
                  className={`tool-btn min-h-[34px] px-2.5 text-[0.74rem] ${
                    maskMemorize ? 'bg-[var(--soft)] border-[var(--p)]' : ''
                  }`}
                >
                  <Icon name={maskMemorize ? 'eyeoff' : 'eye'} className="text-[var(--p2)]" />
                  {maskMemorize ? 'Tampil' : 'Samarkan'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="tool-btn min-h-[34px] px-2.5 text-[0.74rem] border-[var(--p)]"
                aria-label="Buka pengaturan pemutaran"
              >
                <Icon name="sliders" className="text-[var(--p2)]" />
                Atur
              </button>
            </div>
          </div>
        )}

        {/* Mushaf / Terjemah Scroll Container with Swipe Support */}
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
          <div
            className="flex items-center justify-between text-white rounded-2xl px-2 py-1.5 font-bold mb-2.5 text-[0.86rem] shadow-xs"
            style={{ background: 'linear-gradient(90deg, #0b8f68 0%, #19a7ce 100%)' }}
          >
            <button
              type="button"
              disabled={pg >= 604}
              onClick={() => turn(1)}
              aria-label="Halaman berikutnya"
              className="grid place-items-center w-9 h-8 rounded-lg disabled:opacity-30"
            >
              <Icon name="back" />
            </button>
            <span className="tabular">
              Halaman {pg} · Juz {juz}
            </span>
            <button
              type="button"
              disabled={pg <= 1}
              onClick={() => turn(-1)}
              aria-label="Halaman sebelumnya"
              className="grid place-items-center w-9 h-8 rounded-lg disabled:opacity-30"
            >
              <Icon name="back" className="-scale-x-100" />
            </button>
          </div>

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
                      const isPeeking = !readMode && isPeekingWord(tok.w);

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
                              : `ph ${isCurrent ? 'cur' : ''} ${isPeeking ? 'pk' : ''}`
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
            />
          )}
        </div>

        {/* Bottom Interactive Deck */}
        {showPuzzleUI ? (
          <div className="bg-[var(--card)] border border-[var(--line)] rounded-[22px] p-2.5 sm:p-3 shadow-[var(--sh)]">
            <div className="flex justify-between items-center flex-wrap gap-1.5 font-bold text-[0.82rem] mb-2">
              <span>Ketuk kata berikutnya</span>
              <span className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    if (idx < words.length) {
                      playAt(words[idx].s, words[idx].a, false);
                    }
                  }}
                  className="tool-btn"
                >
                  <Icon name="headset" className="text-[var(--acc)]" />
                  Dengar
                </button>
                <PeekHoldButton
                  icon="eye"
                  label="Intip kata"
                  quota={pkW}
                  disabled={idx >= words.length}
                  onTrigger={() => {
                    if (idx >= words.length) return false;
                    if (pkW <= 0) {
                      onToast('Kuota intip habis');
                      return false;
                    }
                    setPkW((q) => q - 1);
                    setPeekTarget({ w: idx });
                    return true;
                  }}
                  onRelease={() => setPeekTarget(null)}
                  onShortTap={() => onToast('Tahan tombol untuk mengintip')}
                />
                <PeekHoldButton
                  icon="eye"
                  label="Intip ayat"
                  quota={pkA}
                  disabled={idx >= words.length}
                  onTrigger={() => {
                    if (idx >= words.length) return false;
                    if (pkA <= 0) {
                      onToast('Kuota intip habis');
                      return false;
                    }
                    setPkA((q) => q - 1);
                    setPeekTarget({ s: words[idx].s, a: words[idx].a });
                    return true;
                  }}
                  onRelease={() => setPeekTarget(null)}
                  onShortTap={() => onToast('Tahan tombol untuk mengintip')}
                />
                <button type="button" onClick={handleUseHint} className="tool-btn">
                  <Icon name="bulb" className="text-[var(--acc)]" />
                  Petunjuk <b className="tabular">{hints}</b>
                </button>
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {options.map((optWord, i) => {
                const isTip = hintActive && idx < words.length && optWord === words[idx].t;
                const isBad = wrongOpts.has(i);
                return (
                  <button
                    key={`${idx}-${i}-${optWord}`}
                    type="button"
                    onClick={() => handleChooseOption(optWord, i)}
                    className={`opt-btn ${isBad ? 'bad' : ''} ${isTip ? 'tip' : ''}`}
                  >
                    {optWord}
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="bg-[var(--card)] border border-[var(--line)] rounded-[22px] p-2.5 sm:p-3 shadow-[var(--sh)]">
            <div className="flex justify-between items-center gap-2 font-bold text-[0.8rem] mb-2">
              <span className="truncate tabular text-[var(--mut)]">
                {aS
                  ? `Ayat ${aA}, ${sName(aS)} · Ulang ${curAyahRep}/${repAyahText} · Putaran ${curRangeRep}/${repRangeText}`
                  : isMemorizeMode && maskMemorize
                    ? 'Ketuk kata untuk intip, atau tekan Putar'
                    : 'Ketuk kata atau tekan Putar untuk mulai'}
              </span>
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="inline-flex items-center gap-1 rounded-lg bg-[var(--soft)] border border-[var(--p)]/40 px-2.5 py-1 text-[0.74rem] font-extrabold text-[var(--p2)] shrink-0 tabular"
              >
                <Icon name="sliders" />
                {speedText} · {repAyahText}
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => stepAudio(-1)}
                aria-label="Ayat sebelumnya"
                className="grid place-items-center w-[42px] h-[42px] shrink-0 rounded-xl bg-[var(--bg)] border border-[var(--line)] hover:border-[var(--p)]"
              >
                <Icon name="back" />
              </button>
              <button
                type="button"
                onClick={toggleMainAudio}
                aria-label="Putar atau jeda"
                className="q-btn w-[48px] h-[48px] min-h-[48px] p-0 rounded-full text-[1.35rem] shrink-0"
              >
                <Icon name={aPl ? 'pause' : 'play'} />
              </button>
              <button
                type="button"
                onClick={() => stepAudio(1)}
                aria-label="Ayat berikutnya"
                className="grid place-items-center w-[42px] h-[42px] shrink-0 rounded-xl bg-[var(--bg)] border border-[var(--line)] hover:border-[var(--p)]"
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
                className="q-input flex-1 min-w-0 min-h-[42px] py-1.5 px-2.5 text-[0.85rem]"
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

      {/* Pengaturan Pemutaran Modal */}
      <PlaybackSettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        currentPage={pg}
        currentSurah={aS || currentPageSurah}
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

      {/* End / Game Over Overlay */}
      {overlay && (
        <div
          className="fixed inset-0 bg-black/65 flex items-center justify-center p-5 z-50"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ov-title"
        >
          <div className="bg-[var(--card)] rounded-[24px] p-6 text-center max-w-[360px] w-full shadow-xl">
            <div
              className={`grid place-items-center w-[72px] h-[72px] mx-auto mb-3 rounded-full text-[2rem] ${
                overlay.win
                  ? 'bg-[var(--soft)] text-[var(--p2)]'
                  : 'bg-[color-mix(in_srgb,var(--pink)_16%,transparent)] text-[var(--pink)]'
              }`}
            >
              <Icon name={overlay.win ? 'trophy' : 'heartoff'} />
            </div>
            <h2 id="ov-title" className="text-[1.45rem] font-extrabold text-[var(--p2)] mb-1.5">
              {overlay.title}
            </h2>
            <p className="text-[0.94rem] text-[var(--mut)] mb-4">{overlay.msg}</p>
            <div className="flex flex-wrap justify-center gap-2">
              <button type="button" className="q-btn" onClick={handleRestart}>
                {overlay.win ? 'Ulangi halaman' : 'Coba lagi'}
              </button>
              {overlay.win && pg < 604 && (
                <button
                  type="button"
                  className="q-btn"
                  onClick={() => {
                    setSlideDir(1);
                    setSlideTick((t) => t + 1);
                    setPg((p) => p + 1);
                    setRunNonce((n) => n + 1);
                  }}
                >
                  Halaman berikutnya
                </button>
              )}
              <button type="button" className="q-btn ghost" onClick={handleExit}>
                Kembali
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

interface PeekHoldButtonProps {
  icon: 'eye';
  label: string;
  quota: number;
  disabled: boolean;
  onTrigger: () => boolean;
  onRelease: () => void;
  onShortTap: () => void;
}

function PeekHoldButton({
  icon,
  label,
  quota,
  disabled,
  onTrigger,
  onRelease,
  onShortTap,
}: PeekHoldButtonProps) {
  const timerRef = useRef<number | null>(null);
  const activeRef = useRef(false);

  const show = useCallback(() => {
    timerRef.current = null;
    if (activeRef.current || disabled) return;
    const started = onTrigger();
    if (started) {
      activeRef.current = true;
    }
  }, [disabled, onTrigger]);

  const hide = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
      if (!activeRef.current) {
        onShortTap();
      }
    }
    if (!activeRef.current) return;
    activeRef.current = false;
    onRelease();
  }, [onRelease, onShortTap]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  return (
    <button
      type="button"
      className={`tool-btn peek-btn ${quota <= 0 ? 'off' : ''}`}
      onPointerDown={(e) => {
        e.preventDefault();
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Ignore pointer capture errors
        }
        if (timerRef.current !== null) window.clearTimeout(timerRef.current);
        timerRef.current = window.setTimeout(show, 180);
      }}
      onPointerUp={hide}
      onPointerCancel={hide}
      onLostPointerCapture={hide}
      onBlur={hide}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
          e.preventDefault();
          if (timerRef.current !== null) window.clearTimeout(timerRef.current);
          show();
        }
      }}
      onKeyUp={(e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          hide();
        }
      }}
    >
      <Icon name={icon} className="text-[var(--acc)]" />
      {label} <b className="tabular">{quota}</b>
    </button>
  );
}

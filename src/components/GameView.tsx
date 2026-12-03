import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { LineToken, MushafRow, WordItem } from '../types';
import { ALL, AR, BSM, PS, QARI, ar, juzOf, poolOf, sName, toks, wlen } from '../utils/quran';
import { Icon } from './Icons';

interface GameViewProps {
  initialPage: number;
  readMode: boolean;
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
  for (const a of ALL.slice(PS[p - 1] - 1, PS[p] - 1)) {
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

export function GameView({
  initialPage,
  readMode,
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

  // Audio state
  const [aS, setAS] = useState(0);
  const [aA, setAA] = useState(0);
  const [aPl, setAPl] = useState(false);
  const [audioErr, setAudioErr] = useState(false);

  // Tikrar / Loop Range state (for Read & Listen mode)
  const [loopOpen, setLoopOpen] = useState(false);
  const [loopEnabled, setLoopEnabled] = useState(false);
  const [loopFrom, setLoopFrom] = useState(0);
  const [loopTo, setLoopTo] = useState(0);
  const [loopPerAyah, setLoopPerAyah] = useState<1 | 2 | 3 | 5>(2);
  const [loopTotal, setLoopTotal] = useState<0 | 3 | 5>(0);
  const [curAyahRep, setCurAyahRep] = useState(1);
  const [curRangeRep, setCurRangeRep] = useState(1);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const aChRef = useRef(false);
  const ayahsRef = useRef<{ s: number; a: number }[]>([]);
  const aStateRef = useRef({ s: 0, a: 0, pl: false });
  const loopRef = useRef({
    enabled: false,
    from: 0,
    to: 0,
    perAyah: 2 as 1 | 2 | 3 | 5,
    total: 0 as 0 | 3 | 5,
    curAyahRep: 1,
    curRangeRep: 1,
  });
  const qariRef = useRef(qari);
  const lastTapRef = useRef(0);
  const armTimerRef = useRef<number | null>(null);
  const [armed, setArmed] = useState(false);
  const swipeRef = useRef({ x: 0, y: 0, t: 0 });
  const textRef = useRef<HTMLDivElement | null>(null);

  qariRef.current = qari;
  aStateRef.current = { s: aS, a: aA, pl: aPl };
  loopRef.current = {
    enabled: loopEnabled,
    from: loopFrom,
    to: loopTo,
    perAyah: loopPerAyah,
    total: loopTotal,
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
    (s: number, a: number, chain: boolean, overrideQari?: string) => {
      const au = audioRef.current;
      if (!au) return;
      aChRef.current = chain;
      setAS(s);
      setAA(a);
      setAPl(true);
      setAudioErr(false);
      const rq = overrideQari || qariRef.current;
      au.src = `https://everyayah.com/data/${rq}/${p3(s)}${p3(a)}.mp3`;
      au.play().catch((err) => {
        if (err && err.name !== 'AbortError') {
          setAPl(false);
          setAudioErr(true);
          onToast('Audio tidak bisa dimuat. Coba murottal di Quran.com.');
        }
      });
    },
    [onToast],
  );

  // Initialize single Audio element
  useEffect(() => {
    const au = new Audio();
    audioRef.current = au;

    const handleError = () => {
      setAPl(false);
      setAudioErr(true);
      onToast('Audio tidak bisa dimuat. Coba murottal di Quran.com.');
    };

    const handleEnded = () => {
      const list = ayahsRef.current;
      const { s, a } = aStateRef.current;
      const curIdx = list.findIndex((item) => item.s === s && item.a === a);
      const lp = loopRef.current;

      if (aChRef.current && lp.enabled && list.length > 0) {
        const start = Math.max(0, Math.min(lp.from, lp.to));
        const end = Math.min(list.length - 1, Math.max(lp.from, lp.to));
        if (curIdx >= start && curIdx <= end) {
          if (lp.curAyahRep < lp.perAyah) {
            setCurAyahRep(lp.curAyahRep + 1);
            playAt(list[curIdx].s, list[curIdx].a, true);
            return;
          }
          if (curIdx < end) {
            setCurAyahRep(1);
            playAt(list[curIdx + 1].s, list[curIdx + 1].a, true);
            return;
          }
          if (lp.total === 0 || lp.curRangeRep < lp.total) {
            setCurAyahRep(1);
            setCurRangeRep(lp.curRangeRep + 1);
            playAt(list[start].s, list[start].a, true);
            return;
          }
          setAPl(false);
          setAS(0);
          setAA(0);
          setCurAyahRep(1);
          setCurRangeRep(1);
          onToast(`Selesai ${lp.total} putaran rentang ayat.`);
          return;
        }
      }

      if (aChRef.current && curIdx >= 0 && curIdx < list.length - 1) {
        const next = list[curIdx + 1];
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

  // Reset game & loop bounds when page or runNonce changes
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
    lastTapRef.current = 0;
    setOptions(generateOptions(words, 0, juz));
    setLoopFrom(0);
    setLoopTo(Math.max(0, ayahs.length - 1));
    setCurAyahRep(1);
    setCurRangeRep(1);
  }, [pg, runNonce, words, ayahs.length, juz, onSaveLastPage]);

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
    fitLines();
  }, [fitLines, pg, runNonce, fontScale, readMode, idx, peekTarget]);

  useEffect(() => {
    window.addEventListener('resize', fitLines);
    return () => window.removeEventListener('resize', fitLines);
  }, [fitLines]);

  // Auto-scroll current target word in test mode
  useEffect(() => {
    if (readMode || !textRef.current) return;
    const curEl = textRef.current.querySelector('.w.cur');
    if (curEl) {
      curEl.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }, [idx, readMode, pg, runNonce]);

  // Auto-scroll highlighted ayah in read mode
  useEffect(() => {
    if (!readMode || !aPl || !aS || !textRef.current) return;
    const hlEl = textRef.current.querySelector(`[data-s="${aS}"][data-a="${aA}"]`);
    if (hlEl) {
      hlEl.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }, [readMode, aPl, aS, aA]);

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
          // Start immediately on next tick so ayahsRef/page state aligns cleanly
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

  // Keyboard navigation (ArrowLeft = next page RTL, ArrowRight = prev page RTL)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (overlay) return;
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
  }, [overlay, turn]);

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
      if (ayahs.length > 0) {
        const startIdx = loopEnabled ? Math.max(0, Math.min(loopFrom, loopTo, ayahs.length - 1)) : 0;
        setCurAyahRep(1);
        setCurRangeRep(1);
        playAt(ayahs[startIdx].s, ayahs[startIdx].a, true);
      }
      return;
    }
    const au = audioRef.current;
    if (!au) return;
    if (aPl) {
      au.pause();
      setAPl(false);
    } else {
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

  const isPeekingWord = (wordIdx: number) => {
    if (!peekTarget) return false;
    if (peekTarget.w != null) return peekTarget.w === wordIdx;
    return words[wordIdx].s === peekTarget.s && words[wordIdx].a === peekTarget.a;
  };

  const handleExit = () => {
    stopAudio();
    onExit();
  };

  return (
    <section className="game-shell" aria-label="Area belajar halaman mushaf">
      <div className="max-w-[600px] mx-auto h-full flex flex-col gap-2.5 p-3">
        {/* Top Control Bar */}
        <div className="flex items-center gap-2 text-[0.95rem]">
          <button
            type="button"
            onClick={handleExit}
            aria-label="Kembali"
            className="grid place-items-center w-[44px] h-[44px] shrink-0 rounded-xl bg-[var(--card)] border-2 border-[var(--line)] text-[1.15rem]"
          >
            <Icon name="back" />
          </button>

          {!readMode && (
            <>
              <div className="flex gap-0.5" aria-label={`${hearts} dari 5 nyawa`}>
                {Array.from({ length: 5 }, (_, i) => (
                  <span
                    key={i}
                    className={`grid text-[1.15rem] ${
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
                    background: 'linear-gradient(90deg, var(--p), #52d6b0)',
                  }}
                />
              </div>
              <span className="flex items-center gap-1 font-extrabold text-[var(--acc)] tabular">
                <Icon name="star" />
                {stars}
              </span>
              <button
                type="button"
                onClick={handleRestart}
                aria-label="Ulangi halaman"
                className="grid place-items-center w-[44px] h-[44px] shrink-0 rounded-xl bg-[var(--card)] border-2 border-[var(--line)] text-[1.15rem]"
              >
                <Icon name="refresh" />
              </button>
            </>
          )}
        </div>

        {/* Mushaf Paper Container with Swipe Support */}
        <div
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
          <div className="flex items-center justify-between bg-[var(--deep)] text-white rounded-xl px-2 py-1.5 font-bold mb-2.5 text-[0.9rem]">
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
              Halaman {pg}, Juz {juz}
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
                    const isHighlighted = readMode && wordInfo.s === aS && wordInfo.a === aA;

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
                        } ${isHighlighted ? 'hl' : ''} ${readMode ? 'cursor-pointer' : ''}`}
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
        </div>

        {/* Bottom Interactive Deck */}
        {!readMode ? (
          <div className="bg-[var(--card)] border border-[var(--line)] rounded-[22px] p-3 shadow-[var(--sh)]">
            <div className="flex justify-between items-center flex-wrap gap-2 font-bold text-[0.85rem] mb-2">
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
          <div className="bg-[var(--card)] border border-[var(--line)] rounded-[22px] p-3 shadow-[var(--sh)]">
            <div className="flex justify-between items-center gap-2 font-bold text-[0.85rem] mb-2">
              <span className="truncate tabular">
                {aS
                  ? `Ayat ${aA}, ${sName(aS)}${
                      loopEnabled
                        ? ` • Ulang ${curAyahRep}/${loopPerAyah} (${curRangeRep}/${
                            loopTotal === 0 ? '∞' : loopTotal
                          })`
                        : ''
                    }`
                  : 'Ketuk kata untuk mulai dari ayat itu'}
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setLoopOpen((o) => !o)}
                  className={`tool-btn min-h-[30px] px-2.5 py-0.5 text-[0.76rem] ${
                    loopEnabled ? 'bg-[var(--soft)] border-[var(--p)]' : ''
                  }`}
                >
                  <Icon name="refresh" className="text-[var(--p2)]" />
                  {loopEnabled ? 'Tikrar Aktif' : 'Ulang Rentang'}
                </button>
                <a
                  href={`https://quran.com/${words[0]?.s || 1}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[0.82rem] font-bold text-[var(--p2)] underline shrink-0"
                >
                  Quran.com
                </a>
              </div>
            </div>

            {loopOpen && ayahs.length > 0 && (
              <div className="mb-2.5 rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-2.5 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-2 text-[0.8rem] font-extrabold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={loopEnabled}
                      onChange={(e) => {
                        const on = e.target.checked;
                        setLoopEnabled(on);
                        setCurAyahRep(1);
                        setCurRangeRep(1);
                        if (on && !aPl && ayahs.length > 0) {
                          const startIdx = Math.max(0, Math.min(loopFrom, loopTo, ayahs.length - 1));
                          playAt(ayahs[startIdx].s, ayahs[startIdx].a, true);
                        }
                      }}
                      className="w-4 h-4 accent-[var(--p)]"
                    />
                    Aktifkan Ulang Rentang (Tikrar)
                  </label>
                  <button
                    type="button"
                    onClick={() => setLoopOpen(false)}
                    className="text-[0.76rem] font-bold text-[var(--mut)] hover:underline"
                  >
                    Tutup
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <select
                    aria-label="Dari ayat halaman ini"
                    value={loopFrom}
                    onChange={(e) => {
                      const nextFrom = Number(e.target.value);
                      setLoopFrom(nextFrom);
                      if (loopTo < nextFrom) setLoopTo(nextFrom);
                      setCurAyahRep(1);
                      setCurRangeRep(1);
                    }}
                    className="q-input min-h-[36px] py-1 px-2 text-[0.78rem] font-bold"
                  >
                    {ayahs.map((item, idxItem) => (
                      <option key={`f-${idxItem}`} value={idxItem}>
                        Dari: {sName(item.s)}:{item.a}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Sampai ayat halaman ini"
                    value={loopTo}
                    onChange={(e) => {
                      const nextTo = Number(e.target.value);
                      setLoopTo(nextTo);
                      if (loopFrom > nextTo) setLoopFrom(nextTo);
                      setCurAyahRep(1);
                      setCurRangeRep(1);
                    }}
                    className="q-input min-h-[36px] py-1 px-2 text-[0.78rem] font-bold"
                  >
                    {ayahs.map((item, idxItem) =>
                      idxItem >= loopFrom ? (
                        <option key={`t-${idxItem}`} value={idxItem}>
                          Sampai: {sName(item.s)}:{item.a}
                        </option>
                      ) : null,
                    )}
                  </select>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-1.5 text-[0.74rem]">
                  <div className="flex items-center gap-1">
                    <span className="font-bold text-[var(--mut)]">Ayat:</span>
                    {([1, 2, 3, 5] as const).map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setLoopPerAyah(n)}
                        className={`q-chip min-h-[28px] px-2 py-0 text-[0.74rem] tabular ${
                          loopPerAyah === n ? 'on' : ''
                        }`}
                      >
                        {n}x
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="font-bold text-[var(--mut)]">Rentang:</span>
                    {([0, 3, 5] as const).map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setLoopTotal(n)}
                        className={`q-chip min-h-[28px] px-2 py-0 text-[0.74rem] tabular ${
                          loopTotal === n ? 'on' : ''
                        }`}
                      >
                        {n === 0 ? '∞' : `${n}x`}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => stepAudio(-1)}
                aria-label="Ayat sebelumnya"
                className="grid place-items-center w-[44px] h-[44px] shrink-0 rounded-xl bg-[var(--card)] border-2 border-[var(--line)]"
              >
                <Icon name="back" />
              </button>
              <button
                type="button"
                onClick={toggleMainAudio}
                aria-label="Putar atau jeda"
                className="q-btn w-[50px] h-[50px] min-h-[50px] p-0 rounded-full text-[1.4rem] shrink-0"
              >
                <Icon name={aPl ? 'pause' : 'play'} />
              </button>
              <button
                type="button"
                onClick={() => stepAudio(1)}
                aria-label="Ayat berikutnya"
                className="grid place-items-center w-[44px] h-[44px] shrink-0 rounded-xl bg-[var(--card)] border-2 border-[var(--line)]"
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
                className="q-input flex-1 min-w-0"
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
              <div className="mt-2.5 rounded-xl px-3 py-2.5 text-[0.85rem] bg-[color-mix(in_srgb,var(--pink)_12%,transparent)]">
                Audio tidak bisa dimuat di sini. Dengarkan murottal halaman ini di{' '}
                <a
                  href={`https://quran.com/${words[0]?.s || 1}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[var(--p2)] font-bold underline"
                >
                  Quran.com
                </a>
                .
              </div>
            )}
          </div>
        )}
      </div>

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

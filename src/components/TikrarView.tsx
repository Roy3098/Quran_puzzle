import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AR, BSM, Q, QARI, ar, sName } from '../utils/quran';
import { Icon } from './Icons';

interface TikrarViewProps {
  initialSurah?: number;
  qari: string;
  fontScale: number;
  onChangeQari: (qari: string) => void;
  onToast: (msg: string) => void;
  onExit: () => void;
}

const p3 = (n: number) => String(n).padStart(3, '0');

export function TikrarView({
  initialSurah = 1,
  qari,
  fontScale,
  onChangeQari,
  onToast,
  onExit,
}: TikrarViewProps) {
  const safeInitSurah = initialSurah >= 1 && initialSurah <= 114 ? initialSurah : 1;
  const [surah, setSurah] = useState(safeInitSurah);
  const totalAyahs = Q[surah - 1][1].length;

  const [fromAyah, setFromAyah] = useState(1);
  const [toAyah, setToAyah] = useState(() => Math.min(7, Q[safeInitSurah - 1][1].length));
  const [ayahRepeat, setAyahRepeat] = useState<1 | 2 | 3 | 5>(3);
  const [rangeRepeat, setRangeRepeat] = useState<0 | 3 | 5 | 10>(0); // 0 = terus / tak terbatas
  const [pauseSec, setPauseSec] = useState<0 | 1 | 2>(1);
  const [maskMode, setMaskMode] = useState(false);
  const [revealedAyah, setRevealedAyah] = useState<number | null>(null);
  const [configOpen, setConfigOpen] = useState(true);

  const [curAyah, setCurAyah] = useState(1);
  const [curAyahRep, setCurAyahRep] = useState(1);
  const [curRangeRep, setCurRangeRep] = useState(1);
  const [playing, setPlaying] = useState(false);
  const [audioErr, setAudioErr] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const delayTimerRef = useRef<number | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const cfgRef = useRef({
    surah,
    fromAyah,
    toAyah,
    ayahRepeat,
    rangeRepeat,
    pauseSec,
    qari,
    curAyah,
    curAyahRep,
    curRangeRep,
  });
  cfgRef.current = {
    surah,
    fromAyah,
    toAyah,
    ayahRepeat,
    rangeRepeat,
    pauseSec,
    qari,
    curAyah,
    curAyahRep,
    curRangeRep,
  };

  const clearDelay = useCallback(() => {
    if (delayTimerRef.current !== null) {
      window.clearTimeout(delayTimerRef.current);
      delayTimerRef.current = null;
    }
  }, []);

  const stopAudio = useCallback(() => {
    clearDelay();
    const au = audioRef.current;
    if (au) {
      au.pause();
    }
    setPlaying(false);
  }, [clearDelay]);

  const playAyah = useCallback(
    (s: number, a: number, aRep: number, rRep: number, overrideQari?: string) => {
      clearDelay();
      const au = audioRef.current;
      if (!au) return;
      setCurAyah(a);
      setCurAyahRep(aRep);
      setCurRangeRep(rRep);
      setPlaying(true);
      setAudioErr(false);
      const rq = overrideQari || cfgRef.current.qari;
      au.src = `https://everyayah.com/data/${rq}/${p3(s)}${p3(a)}.mp3`;
      au.play().catch((err) => {
        if (err && err.name !== 'AbortError') {
          setPlaying(false);
          setAudioErr(true);
          onToast('Audio tidak bisa dimuat. Coba murottal di Quran.com.');
        }
      });
    },
    [clearDelay, onToast],
  );

  // Initialize single Audio element
  useEffect(() => {
    const au = new Audio();
    audioRef.current = au;

    const handleError = () => {
      clearDelay();
      setPlaying(false);
      setAudioErr(true);
      onToast('Audio tidak bisa dimuat. Coba murottal di Quran.com.');
    };

    const handleEnded = () => {
      const cfg = cfgRef.current;
      const start = Math.min(cfg.fromAyah, cfg.toAyah);
      const end = Math.max(cfg.fromAyah, cfg.toAyah);

      const triggerNext = () => {
        const latest = cfgRef.current;
        const s0 = Math.min(latest.fromAyah, latest.toAyah);
        const e0 = Math.max(latest.fromAyah, latest.toAyah);

        if (latest.curAyahRep < latest.ayahRepeat) {
          playAyah(latest.surah, latest.curAyah, latest.curAyahRep + 1, latest.curRangeRep);
          return;
        }
        if (latest.curAyah < e0) {
          playAyah(latest.surah, latest.curAyah + 1, 1, latest.curRangeRep);
          return;
        }
        // Reached end of range
        if (latest.rangeRepeat === 0 || latest.curRangeRep < latest.rangeRepeat) {
          playAyah(latest.surah, s0, 1, latest.curRangeRep + 1);
          return;
        }
        setPlaying(false);
        setCurAyah(s0);
        setCurAyahRep(1);
        setCurRangeRep(1);
        onToast(`Selesai ${latest.rangeRepeat} putaran hafalan.`);
      };

      if (cfg.curAyah >= start && cfg.curAyah <= end && cfg.pauseSec > 0) {
        delayTimerRef.current = window.setTimeout(() => {
          delayTimerRef.current = null;
          triggerNext();
        }, cfg.pauseSec * 1000);
      } else {
        triggerNext();
      }
    };

    au.addEventListener('error', handleError);
    au.addEventListener('ended', handleEnded);

    return () => {
      clearDelay();
      au.pause();
      au.removeEventListener('error', handleError);
      au.removeEventListener('ended', handleEnded);
      audioRef.current = null;
    };
  }, [clearDelay, onToast, playAyah]);

  // Scroll active ayah into view
  useEffect(() => {
    if (!playing || !scrollRef.current) return;
    const el = scrollRef.current.querySelector(`[data-tikrar-ayah="${curAyah}"]`);
    if (el) {
      el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }, [playing, curAyah]);

  const ayahNumbers = useMemo(() => {
    const start = Math.max(1, Math.min(fromAyah, toAyah));
    const end = Math.min(totalAyahs, Math.max(fromAyah, toAyah));
    const list: number[] = [];
    for (let a = start; a <= end; a++) list.push(a);
    return list;
  }, [fromAyah, toAyah, totalAyahs]);

  const handleSelectSurah = (nextS: number) => {
    stopAudio();
    const maxA = Q[nextS - 1][1].length;
    setSurah(nextS);
    setFromAyah(1);
    setToAyah(Math.min(7, maxA));
    setCurAyah(1);
    setCurAyahRep(1);
    setCurRangeRep(1);
    setRevealedAyah(null);
  };

  const handleChangeFrom = (val: number) => {
    const clamped = Math.max(1, Math.min(totalAyahs, val));
    setFromAyah(clamped);
    if (toAyah < clamped) setToAyah(clamped);
    if (!playing) {
      setCurAyah(clamped);
      setCurAyahRep(1);
      setCurRangeRep(1);
    }
  };

  const handleChangeTo = (val: number) => {
    const clamped = Math.max(1, Math.min(totalAyahs, val));
    setToAyah(clamped);
    if (fromAyah > clamped) {
      setFromAyah(clamped);
      if (!playing) setCurAyah(clamped);
    }
  };

  const togglePlay = () => {
    const au = audioRef.current;
    if (!au) return;
    if (playing) {
      stopAudio();
      return;
    }
    const start = Math.max(1, Math.min(fromAyah, toAyah));
    const end = Math.min(totalAyahs, Math.max(fromAyah, toAyah));
    const targetAyah = curAyah >= start && curAyah <= end ? curAyah : start;
    playAyah(surah, targetAyah, curAyahRep, curRangeRep);
  };

  const stepAyah = (delta: -1 | 1) => {
    const start = Math.max(1, Math.min(fromAyah, toAyah));
    const end = Math.min(totalAyahs, Math.max(fromAyah, toAyah));
    const nextA = Math.min(end, Math.max(start, curAyah + delta));
    playAyah(surah, nextA, 1, curRangeRep);
  };

  const handleResetCounter = () => {
    stopAudio();
    const start = Math.max(1, Math.min(fromAyah, toAyah));
    setCurAyah(start);
    setCurAyahRep(1);
    setCurRangeRep(1);
  };

  return (
    <section className="game-shell" aria-label="Hafalan audio berulang per rentang ayat">
      <div className="max-w-[640px] mx-auto h-full flex flex-col gap-2.5 p-3">
        {/* Top Bar */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              stopAudio();
              onExit();
            }}
            aria-label="Kembali"
            className="grid place-items-center w-[44px] h-[44px] shrink-0 rounded-xl bg-[var(--card)] border-2 border-[var(--line)] text-[1.15rem]"
          >
            <Icon name="back" />
          </button>

          <div className="flex-1 min-w-0">
            <h2 className="text-[1.08rem] font-extrabold leading-tight truncate">
              Hafal Audio (Tikrar)
            </h2>
            <p className="text-[0.76rem] text-[var(--mut)] truncate tabular">
              {sName(surah)} • Ayat {Math.min(fromAyah, toAyah)}–{Math.max(fromAyah, toAyah)}
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setMaskMode((m) => !m);
              setRevealedAyah(null);
            }}
            className={`tool-btn shrink-0 ${maskMode ? 'bg-[var(--soft)]' : ''}`}
            title="Samarkan teks ayat untuk menguji hafalan saat mendengarkan"
          >
            <Icon name={maskMode ? 'eyeoff' : 'eye'} className="text-[var(--p2)]" />
            {maskMode ? 'Samarkan' : 'Tampil'}
          </button>

          <button
            type="button"
            onClick={() => setConfigOpen((o) => !o)}
            className="tool-btn shrink-0"
          >
            <Icon name="refresh" className="text-[var(--acc)]" />
            {configOpen ? 'Tutup' : 'Atur'}
          </button>
        </div>

        {/* Pengaturan Rentang Ayat & Pengulangan */}
        {configOpen && (
          <div className="q-card p-3.5 flex flex-col gap-2.5 shrink-0">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <label className="flex flex-col gap-1 text-[0.76rem] font-bold sm:col-span-1">
                Surat
                <select
                  aria-label="Pilih surat"
                  value={surah}
                  onChange={(e) => handleSelectSurah(Number(e.target.value))}
                  className="q-input min-h-[40px] py-1.5 px-2.5 text-[0.86rem] font-bold"
                >
                  {Q.map(([, ayahs], i) => {
                    const s = i + 1;
                    return (
                      <option key={s} value={s}>
                        {s}. {sName(s)} ({ayahs.length})
                      </option>
                    );
                  })}
                </select>
              </label>

              <label className="flex flex-col gap-1 text-[0.76rem] font-bold">
                Dari Ayat
                <select
                  aria-label="Dari ayat"
                  value={fromAyah}
                  onChange={(e) => handleChangeFrom(Number(e.target.value))}
                  className="q-input min-h-[40px] py-1.5 px-2.5 text-[0.86rem] font-bold tabular"
                >
                  {Array.from({ length: totalAyahs }, (_, i) => i + 1).map((a) => (
                    <option key={a} value={a}>
                      Ayat {a}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1 text-[0.76rem] font-bold">
                Sampai Ayat
                <select
                  aria-label="Sampai ayat"
                  value={toAyah}
                  onChange={(e) => handleChangeTo(Number(e.target.value))}
                  className="q-input min-h-[40px] py-1.5 px-2.5 text-[0.86rem] font-bold tabular"
                >
                  {Array.from({ length: totalAyahs }, (_, i) => i + 1)
                    .filter((a) => a >= fromAyah)
                    .map((a) => (
                      <option key={a} value={a}>
                        Ayat {a}
                      </option>
                    ))}
                </select>
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--line)]">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[0.75rem] font-extrabold text-[var(--mut)]">
                  Ulang ayat:
                </span>
                {([1, 2, 3, 5] as const).map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setAyahRepeat(n)}
                    className={`q-chip min-h-[32px] px-2.5 py-0.5 text-[0.78rem] tabular ${
                      ayahRepeat === n ? 'on' : ''
                    }`}
                  >
                    {n}x
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[0.75rem] font-extrabold text-[var(--mut)]">
                  Putaran rentang:
                </span>
                {([0, 3, 5, 10] as const).map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setRangeRepeat(n)}
                    className={`q-chip min-h-[32px] px-2.5 py-0.5 text-[0.78rem] tabular ${
                      rangeRepeat === n ? 'on' : ''
                    }`}
                  >
                    {n === 0 ? 'Terus (∞)' : `${n}x`}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[0.75rem] font-extrabold text-[var(--mut)]">
                  Jeda tiru:
                </span>
                {([0, 1, 2] as const).map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => setPauseSec(sec)}
                    className={`q-chip min-h-[32px] px-2.5 py-0.5 text-[0.78rem] tabular ${
                      pauseSec === sec ? 'on' : ''
                    }`}
                  >
                    {sec} dtk
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Daftar Ayat Rentang Pilihan User */}
        <div ref={scrollRef} className="mushaf-scroll flex flex-col gap-2.5">
          <div className="bn">سورة {AR[surah - 1]}</div>
          {fromAyah === 1 && surah !== 1 && surah !== 9 && (
            <div
              className="bs text-[1.45rem]"
              style={{ fontFamily: 'var(--ar)', direction: 'rtl' }}
            >
              {BSM}
            </div>
          )}

          {ayahNumbers.map((a) => {
            const text = Q[surah - 1][1][a - 1];
            const isActive = curAyah === a;
            const isBlurred = maskMode && revealedAyah !== a;
            return (
              <div
                key={`${surah}-${a}`}
                data-tikrar-ayah={a}
                className={`rounded-2xl border-2 px-3.5 py-3 transition-colors ${
                  isActive
                    ? 'border-[var(--acc)] bg-[color-mix(in_srgb,var(--acc)_16%,var(--card))]'
                    : 'border-[var(--line)] bg-[var(--card)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <button
                    type="button"
                    onClick={() => playAyah(surah, a, 1, curRangeRep)}
                    className="inline-flex items-center gap-1.5 text-[0.78rem] font-extrabold text-[var(--p2)] hover:underline tabular"
                  >
                    <Icon name={isActive && playing ? 'pause' : 'play'} />
                    Ayat {a}
                    {isActive && playing ? ` • Ulang ${curAyahRep}/${ayahRepeat}` : ''}
                  </button>

                  {maskMode && (
                    <button
                      type="button"
                      onClick={() => setRevealedAyah((prev) => (prev === a ? null : a))}
                      className="text-[0.74rem] font-bold text-[var(--mut)] hover:text-[var(--p2)]"
                    >
                      {isBlurred ? 'Intip ayat' : 'Sembunyikan'}
                    </button>
                  )}
                </div>

                <p
                  onClick={() => {
                    if (maskMode) {
                      setRevealedAyah((prev) => (prev === a ? null : a));
                    } else {
                      playAyah(surah, a, 1, curRangeRep);
                    }
                  }}
                  className={`m-0 cursor-pointer text-right font-normal leading-[2.1] transition-all ${
                    isBlurred ? 'blur-[7px] opacity-55 select-none' : ''
                  }`}
                  style={{
                    fontFamily: 'var(--ar)',
                    direction: 'rtl',
                    fontSize: `calc(1.65rem * ${fontScale})`,
                  }}
                >
                  {text}{' '}
                  <span className="n mx-1 align-middle">{ar(a)}</span>
                </p>
              </div>
            );
          })}
        </div>

        {/* Bottom Audio Player Controls */}
        <div className="bg-[var(--card)] border border-[var(--line)] rounded-[22px] p-3 shadow-[var(--sh)] shrink-0">
          <div className="flex justify-between items-center gap-2 font-bold text-[0.83rem] mb-2">
            <span className="truncate tabular">
              Ayat {curAyah} ({curAyahRep}/{ayahRepeat}x) • Putaran {curRangeRep}/
              {rangeRepeat === 0 ? '∞' : rangeRepeat}
            </span>
            <a
              href={`https://quran.com/${surah}/${fromAyah}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[0.8rem] font-bold text-[var(--p2)] underline shrink-0"
            >
              Quran.com
            </a>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => stepAyah(-1)}
              aria-label="Ayat sebelumnya"
              className="grid place-items-center w-[42px] h-[42px] shrink-0 rounded-xl bg-[var(--card)] border-2 border-[var(--line)]"
            >
              <Icon name="back" />
            </button>

            <button
              type="button"
              onClick={togglePlay}
              aria-label={playing ? 'Jeda murottal' : 'Putar murottal berulang'}
              className="q-btn w-[50px] h-[50px] min-h-[50px] p-0 rounded-full text-[1.4rem] shrink-0"
            >
              <Icon name={playing ? 'pause' : 'play'} />
            </button>

            <button
              type="button"
              onClick={() => stepAyah(1)}
              aria-label="Ayat berikutnya"
              className="grid place-items-center w-[42px] h-[42px] shrink-0 rounded-xl bg-[var(--card)] border-2 border-[var(--line)]"
            >
              <Icon name="back" className="-scale-x-100" />
            </button>

            <button
              type="button"
              onClick={handleResetCounter}
              aria-label="Ulang dari awal rentang"
              title="Ulang dari awal rentang"
              className="grid place-items-center w-[42px] h-[42px] shrink-0 rounded-xl bg-[var(--card)] border-2 border-[var(--line)]"
            >
              <Icon name="refresh" />
            </button>

            <select
              aria-label="Pilih syaikh murottal"
              value={qari}
              onChange={(e) => {
                const nextQ = e.target.value;
                onChangeQari(nextQ);
                if (playing) {
                  playAyah(surah, curAyah, curAyahRep, curRangeRep, nextQ);
                }
              }}
              className="q-input flex-1 min-w-0 min-h-[42px] py-1.5 px-2.5 text-[0.86rem]"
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
              Audio tidak bisa dimuat di sini. Dengarkan di{' '}
              <a
                href={`https://quran.com/${surah}/${fromAyah}`}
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
      </div>
    </section>
  );
}

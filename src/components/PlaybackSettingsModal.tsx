import { useEffect, useState } from 'react';
import { ALL, JS, PS, Q, QARI, ord, sName } from '../utils/quran';
import { Icon } from './Icons';

export interface PlaybackRangeConfig {
  rangeStart: { s: number; a: number };
  rangeEnd: { s: number; a: number };
  qari: string;
  playbackRate: number;
  repeatPerAyah: number; // 1, 2, 3, or 0 (unlimited)
  repeatRange: number; // 1, 2, 3, or 0 (unlimited)
}

interface PlaybackSettingsModalProps {
  open: boolean;
  onClose: () => void;
  currentPage: number;
  currentSurah: number;
  currentJuz: number;
  currentAyah: number;
  initialConfig: PlaybackRangeConfig;
  onApplyAndPlay: (cfg: PlaybackRangeConfig) => void;
}

const SPEED_OPTIONS: [number, string][] = [
  [0.5, '0,5x'],
  [0.75, '0,75x'],
  [1, '1x'],
  [1.25, '1,25x'],
  [1.5, '1,5x'],
  [1.75, '1,75x'],
];

const REPEAT_OPTIONS: [number, string][] = [
  [1, '1 kali'],
  [2, '2 kali'],
  [3, '3 kali'],
  [0, 'Tak terbatas'],
];

export function PlaybackSettingsModal({
  open,
  onClose,
  currentPage,
  currentSurah,
  currentJuz,
  currentAyah,
  initialConfig,
  onApplyAndPlay,
}: PlaybackSettingsModalProps) {
  const [start, setStart] = useState(initialConfig.rangeStart);
  const [end, setEnd] = useState(initialConfig.rangeEnd);
  const [qari, setQari] = useState(initialConfig.qari);
  const [rate, setRate] = useState(initialConfig.playbackRate);
  const [perAyah, setPerAyah] = useState(initialConfig.repeatPerAyah);
  const [perRange, setPerRange] = useState(initialConfig.repeatRange);
  const [editingBound, setEditingBound] = useState<'start' | 'end' | null>(null);

  useEffect(() => {
    if (open) {
      setStart(initialConfig.rangeStart);
      setEnd(initialConfig.rangeEnd);
      setQari(initialConfig.qari);
      setRate(initialConfig.playbackRate);
      setPerAyah(initialConfig.repeatPerAyah);
      setPerRange(initialConfig.repeatRange);
      setEditingBound(null);
    }
  }, [open, initialConfig]);

  if (!open) return null;

  const updateStart = (s: number, a: number) => {
    const maxA = Q[s - 1][1].length;
    const clampedA = Math.max(1, Math.min(maxA, a));
    const nextStart = { s, a: clampedA };
    setStart(nextStart);
    if (ord(end.s, end.a) < ord(nextStart.s, nextStart.a)) {
      setEnd(nextStart);
    }
  };

  const updateEnd = (s: number, a: number) => {
    const maxA = Q[s - 1][1].length;
    const clampedA = Math.max(1, Math.min(maxA, a));
    const nextEnd = { s, a: clampedA };
    if (ord(nextEnd.s, nextEnd.a) < ord(start.s, start.a)) {
      setEnd(start);
    } else {
      setEnd(nextEnd);
    }
  };

  const applyPageRange = () => {
    const firstRef = ALL[PS[currentPage - 1] - 1];
    const lastIdx = currentPage < 604 ? PS[currentPage] - 2 : ALL.length - 1;
    const lastRef = ALL[Math.max(PS[currentPage - 1] - 1, lastIdx)];
    setStart({ s: firstRef.s, a: firstRef.i });
    setEnd({ s: lastRef.s, a: lastRef.i });
    setEditingBound(null);
  };

  const applyFromPageRange = () => {
    const firstRef = ALL[PS[currentPage - 1] - 1];
    const endOfSurah = Q[firstRef.s - 1][1].length;
    setStart({ s: firstRef.s, a: firstRef.i });
    setEnd({ s: firstRef.s, a: endOfSurah });
    setEditingBound(null);
  };

  const applySurahRange = () => {
    setStart({ s: currentSurah, a: 1 });
    setEnd({ s: currentSurah, a: Q[currentSurah - 1][1].length });
    setEditingBound(null);
  };

  const applyJuzRange = () => {
    const firstRef = ALL[JS[currentJuz - 1] - 1];
    const lastIdx = currentJuz < 30 ? JS[currentJuz] - 2 : ALL.length - 1;
    const lastRef = ALL[lastIdx];
    setStart({ s: firstRef.s, a: firstRef.i });
    setEnd({ s: lastRef.s, a: lastRef.i });
    setEditingBound(null);
  };

  const applyFiveAyahs = () => {
    const startOrd = ord(currentSurah, currentAyah || 1) - 1;
    const firstRef = ALL[Math.max(0, startOrd)];
    const endRef = ALL[Math.min(ALL.length - 1, Math.max(0, startOrd) + 4)];
    setStart({ s: firstRef.s, a: firstRef.i });
    setEnd({ s: endRef.s, a: endRef.i });
    setEditingBound(null);
  };

  const applyAllRange = () => {
    setStart({ s: 1, a: 1 });
    setEnd({ s: 114, a: Q[113][1].length });
    setEditingBound(null);
  };

  const quickPresets: { label: string; onClick: () => void }[] = [
    { label: `hlm. ${currentPage}`, onClick: applyPageRange },
    { label: `dari hlm. ${currentPage}`, onClick: applyFromPageRange },
    { label: sName(currentSurah), onClick: applySurahRange },
    { label: `Juz ${currentJuz}`, onClick: applyJuzRange },
    { label: '5 Ayat', onClick: applyFiveAyahs },
    { label: 'Semua', onClick: applyAllRange },
  ];

  const handleSubmitPlay = () => {
    onApplyAndPlay({
      rangeStart: start,
      rangeEnd: end,
      qari,
      playbackRate: rate,
      repeatPerAyah: perAyah,
      repeatRange: perRange,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="playback-settings-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-[var(--card)] text-[var(--ink)] w-full sm:max-w-[460px] max-h-[92dvh] rounded-t-[28px] sm:rounded-[28px] flex flex-col shadow-2xl border border-[var(--line)] overflow-hidden">
        <div className="w-10 h-1 rounded-full bg-[var(--line)] mx-auto mt-2.5 sm:hidden shrink-0" aria-hidden="true" />
        {/* Header */}
        <div className="flex items-center justify-between px-5 pt-3.5 sm:pt-4 pb-2.5 border-b border-[var(--line)] shrink-0">
          <h3 id="playback-settings-title" className="text-[1.12rem] sm:text-[1.18rem] font-extrabold">
            Pengaturan Pemutaran
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pengaturan pemutaran"
            className="grid place-items-center w-10 h-10 -mr-1.5 rounded-full text-[var(--mut)] hover:bg-[var(--soft)] hover:text-[var(--ink)]"
          >
            <Icon name="close" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 flex flex-col gap-4">
          {/* Pilih Rentang */}
          <div className="flex flex-col gap-2">
            <span className="text-[0.86rem] font-bold text-[var(--mut)]">Pilih Rentang</span>

            {/* Ayat Mulai */}
            <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] overflow-hidden">
              <button
                type="button"
                onClick={() => setEditingBound((b) => (b === 'start' ? null : 'start'))}
                className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left"
              >
                <span className="text-[0.9rem] font-bold">Ayat Mulai</span>
                <span className="inline-flex items-center gap-1.5 text-[0.9rem] font-extrabold text-[var(--ink)] tabular">
                  {sName(start.s)} - {start.s}:{start.a}
                  <Icon
                    name="chevronright"
                    className={`text-[var(--mut)] transition-transform ${
                      editingBound === 'start' ? 'rotate-90' : ''
                    }`}
                  />
                </span>
              </button>
              {editingBound === 'start' && (
                <div className="grid grid-cols-2 gap-2 px-3.5 pb-3 pt-1 border-t border-[var(--line)]">
                  <select
                    aria-label="Surat mulai"
                    value={start.s}
                    onChange={(e) => updateStart(Number(e.target.value), 1)}
                    className="q-input min-h-[40px] py-1.5 px-2.5 text-[0.84rem] font-bold"
                  >
                    {Q.map((_, i) => {
                      const s = i + 1;
                      return (
                        <option key={s} value={s}>
                          {s}. {sName(s)}
                        </option>
                      );
                    })}
                  </select>
                  <select
                    aria-label="Nomor ayat mulai"
                    value={start.a}
                    onChange={(e) => updateStart(start.s, Number(e.target.value))}
                    className="q-input min-h-[40px] py-1.5 px-2.5 text-[0.84rem] font-bold tabular"
                  >
                    {Array.from({ length: Q[start.s - 1][1].length }, (_, i) => i + 1).map((a) => (
                      <option key={a} value={a}>
                        Ayat {a}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Ayat Selesai */}
            <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] overflow-hidden">
              <button
                type="button"
                onClick={() => setEditingBound((b) => (b === 'end' ? null : 'end'))}
                className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left"
              >
                <span className="text-[0.9rem] font-bold">Ayat Selesai</span>
                <span className="inline-flex items-center gap-1.5 text-[0.9rem] font-extrabold text-[var(--ink)] tabular">
                  {sName(end.s)} - {end.s}:{end.a}
                  <Icon
                    name="chevronright"
                    className={`text-[var(--mut)] transition-transform ${
                      editingBound === 'end' ? 'rotate-90' : ''
                    }`}
                  />
                </span>
              </button>
              {editingBound === 'end' && (
                <div className="grid grid-cols-2 gap-2 px-3.5 pb-3 pt-1 border-t border-[var(--line)]">
                  <select
                    aria-label="Surat selesai"
                    value={end.s}
                    onChange={(e) => {
                      const nextS = Number(e.target.value);
                      updateEnd(nextS, Q[nextS - 1][1].length);
                    }}
                    className="q-input min-h-[40px] py-1.5 px-2.5 text-[0.84rem] font-bold"
                  >
                    {Q.map((_, i) => {
                      const s = i + 1;
                      if (s < start.s) return null;
                      return (
                        <option key={s} value={s}>
                          {s}. {sName(s)}
                        </option>
                      );
                    })}
                  </select>
                  <select
                    aria-label="Nomor ayat selesai"
                    value={end.a}
                    onChange={(e) => updateEnd(end.s, Number(e.target.value))}
                    className="q-input min-h-[40px] py-1.5 px-2.5 text-[0.84rem] font-bold tabular"
                  >
                    {Array.from({ length: Q[end.s - 1][1].length }, (_, i) => i + 1)
                      .filter((a) => end.s > start.s || a >= start.a)
                      .map((a) => (
                        <option key={a} value={a}>
                          Ayat {a}
                        </option>
                      ))}
                  </select>
                </div>
              )}
            </div>
          </div>

          {/* Qari */}
          <div className="flex flex-col gap-1.5">
            <label htmlFor="modal-qari-select" className="text-[0.86rem] font-bold text-[var(--mut)]">
              Qari
            </label>
            <select
              id="modal-qari-select"
              value={qari}
              onChange={(e) => setQari(e.target.value)}
              className="q-input bg-[var(--bg)] border border-[var(--line)] font-semibold text-[0.92rem] rounded-2xl"
            >
              {QARI.map(([id, name, note]) => (
                <option key={id} value={id}>
                  {name}
                  {note ? ` (${note})` : ''}
                </option>
              ))}
            </select>
          </div>

          {/* Laju Putar */}
          <div className="flex flex-col gap-2">
            <span className="text-[0.86rem] font-bold text-[var(--mut)]">Laju putar</span>
            <div className="grid grid-cols-6 gap-1.5">
              {SPEED_OPTIONS.map(([val, label]) => {
                const active = rate === val;
                return (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setRate(val)}
                    className={`min-h-[38px] rounded-xl border px-0.5 text-[0.72rem] sm:text-[0.78rem] font-bold tabular transition-colors ${
                      active
                        ? 'bg-[var(--deep)] text-white border-[var(--deep)]'
                        : 'bg-[var(--card)] text-[var(--mut)] border-[var(--line)] hover:border-[var(--p)]'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Putar Setiap Ayat */}
          <div className="flex flex-col gap-2">
            <span className="text-[0.86rem] font-bold text-[var(--mut)]">Putar setiap ayat</span>
            <div className="grid grid-cols-4 gap-1.5">
              {REPEAT_OPTIONS.map(([val, label]) => {
                const active = perAyah === val;
                return (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setPerAyah(val)}
                    className={`min-h-[38px] rounded-xl border px-1 text-[0.7rem] sm:text-[0.76rem] font-bold leading-tight transition-colors ${
                      active
                        ? 'bg-[var(--deep)] text-white border-[var(--deep)]'
                        : 'bg-[var(--card)] text-[var(--mut)] border-[var(--line)] hover:border-[var(--p)]'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Putar Rentang */}
          <div className="flex flex-col gap-2">
            <span className="text-[0.86rem] font-bold text-[var(--mut)]">Putar rentang</span>
            <div className="grid grid-cols-4 gap-1.5">
              {REPEAT_OPTIONS.map(([val, label]) => {
                const active = perRange === val;
                return (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setPerRange(val)}
                    className={`min-h-[38px] rounded-xl border px-1 text-[0.7rem] sm:text-[0.76rem] font-bold leading-tight transition-colors ${
                      active
                        ? 'bg-[var(--deep)] text-white border-[var(--deep)]'
                        : 'bg-[var(--card)] text-[var(--mut)] border-[var(--line)] hover:border-[var(--p)]'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Pilih Cepat */}
          <div className="pt-2 border-t border-[var(--line)] flex flex-col gap-2">
            <span className="text-[0.95rem] font-extrabold">Pilih Cepat</span>
            <div className="grid grid-cols-2 gap-2">
              {quickPresets.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={preset.onClick}
                  className="min-h-[42px] rounded-2xl border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-[0.84rem] font-bold text-[var(--mut)] hover:border-[var(--p)] hover:text-[var(--ink)] truncate transition-colors"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Sticky Bottom Play CTA */}
        <div className="px-5 py-3.5 border-t border-[var(--line)] bg-[var(--card)] shrink-0">
          <button
            type="button"
            onClick={handleSubmitPlay}
            className="w-full min-h-[50px] rounded-full bg-gradient-to-b from-[var(--p)] to-[var(--deep)] text-white font-extrabold text-[1rem] inline-flex items-center justify-center gap-2.5 shadow-md active:scale-[0.98] transition-transform"
          >
            <Icon name="play" />
            Putar Audio
          </button>
        </div>
      </div>
    </div>
  );
}

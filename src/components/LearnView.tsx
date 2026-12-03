import { useState } from 'react';
import type { BrowseMode, LearnMode, LevelsContext, ProgressStore } from '../types';
import { AR, JP, PSU, Q, SP, juzSur, rng, sName } from '../utils/quran';
import { doneCount } from '../utils/storage';
import { Icon } from './Icons';

interface LearnViewProps {
  st: ProgressStore;
  learnMode: LearnMode;
  mode: BrowseMode;
  filterJuz: number;
  filterSurah: number;
  onChangeLearnMode: (mode: LearnMode) => void;
  onChangeMode: (m: BrowseMode) => void;
  onChangeFilterJuz: (j: number) => void;
  onChangeFilterSurah: (s: number) => void;
  onOpenLevels: (ctx: LevelsContext) => void;
  onPlayPage: (page: number, lm: LearnMode, origin: 'quran' | 'levels', startSurah?: number) => void;
  onToast: (msg: string) => void;
}

export function LearnView({
  st,
  learnMode,
  mode,
  filterJuz,
  filterSurah,
  onChangeLearnMode,
  onChangeMode,
  onChangeFilterJuz,
  onChangeFilterSurah,
  onOpenLevels,
  onPlayPage,
  onToast,
}: LearnViewProps) {
  const [jumpValue, setJumpValue] = useState('');

  const handleJump = () => {
    const p = Math.floor(Number(jumpValue));
    if (p >= 1 && p <= 604) {
      onPlayPage(p, learnMode, 'quran');
    } else {
      onToast('Isi nomor halaman 1–604');
    }
  };

  const surahOptions = filterJuz
    ? juzSur(filterJuz)
    : Array.from({ length: 114 }, (_, i) => i + 1);

  const visibleJuz = filterJuz
    ? [filterJuz]
    : Array.from({ length: 30 }, (_, i) => i + 1);

  const jumpLabel =
    learnMode === 'test' ? 'Main' : learnMode === 'read' ? 'Baca' : 'Hafal';
  const jumpIcon =
    learnMode === 'test' ? 'play' : learnMode === 'read' ? 'quran' : 'refresh';

  const modeHint =
    learnMode === 'test'
      ? 'Susun ayat kata demi kata untuk menguji kekuatan hafalan Anda.'
      : learnMode === 'read'
        ? 'Baca mushaf atau terjemah disertai lantunan audio ayat pilihan.'
        : 'Putar ayat berulang otomatis dengan opsi samarkan ayat untuk menghafal.';

  return (
    <div className="flex flex-col gap-3.5 sm:gap-4">
      <div>
        <h2 className="text-[1.5rem] sm:text-[1.65rem] font-extrabold">My Quran</h2>
        <p className="text-[0.84rem] sm:text-[0.88rem] font-semibold text-[var(--ink)]/75 mt-0.5">
          {modeHint}
        </p>
      </div>

      {/* Pemisahan jelas antara Tes Hafalan (Latihan Uji) dengan Baca & Menghafal (Mushaf & Audio) */}
      <div
        className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] gap-3"
        role="tablist"
        aria-label="Mode belajar"
      >
        <div className="rounded-[22px] bg-[var(--card)] p-2 shadow-[var(--sh)] flex flex-col gap-1.5">
          <span className="px-2 pt-0.5 text-[0.68rem] font-extrabold uppercase tracking-wider text-[var(--p2)]">
            Latihan Uji
          </span>
          <button
            type="button"
            role="tab"
            aria-selected={learnMode === 'test'}
            className={`w-full min-h-[44px] flex items-center justify-center gap-2 px-3 py-2 rounded-[16px] font-[var(--hd)] text-[0.9rem] transition-all ${
              learnMode === 'test'
                ? 'bg-gradient-to-b from-[#68a50f] to-[#528807] text-white font-extrabold shadow-[0_3px_0_#3c6704]'
                : 'bg-[var(--soft)]/65 text-[var(--ink)] font-bold hover:bg-[var(--soft)]'
            }`}
            onClick={() => onChangeLearnMode('test')}
          >
            <Icon
              name="puzzle"
              className={learnMode === 'test' ? 'text-white' : 'text-[var(--p2)]'}
            />
            <span>Tes Hafalan</span>
          </button>
        </div>

        <div className="rounded-[22px] bg-[var(--card)] p-2 shadow-[var(--sh)] flex flex-col gap-1.5">
          <span className="px-2 pt-0.5 text-[0.68rem] font-extrabold uppercase tracking-wider text-[#2f78b8] dark:text-[#7cc4ff]">
            Mushaf &amp; Audio
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              role="tab"
              aria-selected={learnMode === 'read'}
              className={`min-h-[44px] flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-[16px] font-[var(--hd)] text-[0.82rem] sm:text-[0.88rem] whitespace-nowrap transition-all ${
                learnMode === 'read'
                  ? 'bg-gradient-to-b from-[#4a9be0] to-[#2f78b8] text-white font-extrabold shadow-[0_3px_0_#21598c]'
                  : 'bg-[color-mix(in_srgb,#4a9be0_10%,var(--card))] text-[var(--ink)] font-bold hover:bg-[color-mix(in_srgb,#4a9be0_18%,var(--card))]'
              }`}
              onClick={() => onChangeLearnMode('read')}
            >
              <Icon
                name="headset"
                className={learnMode === 'read' ? 'text-white' : 'text-[#2f78b8] dark:text-[#7cc4ff]'}
              />
              <span>Baca &amp; dengar</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={learnMode === 'memorize'}
              className={`min-h-[44px] flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-[16px] font-[var(--hd)] text-[0.82rem] sm:text-[0.88rem] whitespace-nowrap transition-all ${
                learnMode === 'memorize'
                  ? 'bg-gradient-to-b from-[#4a9be0] to-[#2f78b8] text-white font-extrabold shadow-[0_3px_0_#21598c]'
                  : 'bg-[color-mix(in_srgb,#4a9be0_10%,var(--card))] text-[var(--ink)] font-bold hover:bg-[color-mix(in_srgb,#4a9be0_18%,var(--card))]'
              }`}
              onClick={() => onChangeLearnMode('memorize')}
            >
              <Icon
                name="refresh"
                className={learnMode === 'memorize' ? 'text-white' : 'text-[#2f78b8] dark:text-[#7cc4ff]'}
              />
              <span>Menghafal</span>
            </button>
          </div>
        </div>
      </div>

      <form
        className="flex gap-2 items-center"
        onSubmit={(e) => {
          e.preventDefault();
          handleJump();
        }}
      >
        <input
          type="number"
          min={1}
          max={604}
          value={jumpValue}
          onChange={(e) => setJumpValue(e.target.value)}
          placeholder="Loncat ke halaman 1–604"
          className="q-input flex-1 min-w-0"
          aria-label="Nomor halaman mushaf 1 sampai 604"
        />
        <button type="submit" className="q-btn shrink-0">
          <Icon name={jumpIcon} />
          {jumpLabel}
        </button>
      </form>

      {/* Tiga tab: Juz, Surat, Halaman */}
      <div className="q-tabs" role="tablist" aria-label="Tampilan daftar Al-Qur’an">
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'juz'}
          className={`q-tab ${mode === 'juz' ? 'on' : ''}`}
          onClick={() => onChangeMode('juz')}
        >
          <Icon name="grid" className="text-[var(--sky)]" />
          Juz
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'surah'}
          className={`q-tab ${mode === 'surah' ? 'on' : ''}`}
          onClick={() => onChangeMode('surah')}
        >
          <Icon name="list" className="text-[var(--p)]" />
          Surat
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'page'}
          className={`q-tab ${mode === 'page' ? 'on' : ''}`}
          onClick={() => onChangeMode('page')}
        >
          <Icon name="book" className="text-[var(--acc)]" />
          Halaman
        </button>
      </div>

      {/* Tab Juz -> pilih Juz -> pilih Surat -> langsung masuk mushaf */}
      {mode === 'juz' && (
        <div className="grid gap-2.5 grid-cols-1 min-[520px]:grid-cols-[repeat(auto-fill,minmax(240px,1fr))]">
          {JP.map((ps, i) => {
            const j = i + 1;
            const d = doneCount(st, ps);
            const ss = juzSur(j);
            const isOk = d === ps.length;
            return (
              <button
                key={j}
                type="button"
                onClick={() =>
                  onOpenLevels({
                    title: `Juz ${j}`,
                    sub: 'Pilih surat untuk langsung membuka mushaf',
                    juz: j,
                    pages: ps,
                  })
                }
                className={`flex items-center gap-2.5 sm:gap-3 text-left w-full rounded-[22px] px-3.5 py-3 min-h-[62px] shadow-[var(--sh)] active:translate-y-[3px] active:shadow-[0_2px_0_rgba(19,42,62,0.1)] transition-all ${
                  isOk
                    ? 'is-ok ring-2 ring-[#7cb518] bg-[var(--soft)]'
                    : 'bg-[var(--card)] hover:ring-2 hover:ring-[#7cb518]'
                }`}
              >
                <span className="sn">
                  <span>{j}</span>
                </span>
                <span className="flex-1 min-w-0 flex flex-col gap-0.5">
                  <b className="text-[0.98rem] font-extrabold">Juz {j}</b>
                  <small className="text-[var(--mut)] text-[0.76rem] truncate">
                    {sName(ss[0])}
                    {ss.length > 1 ? ` sampai ${sName(ss[ss.length - 1])}` : ''}
                  </small>
                  <span className="block h-2 rounded-full bg-[var(--soft)] overflow-hidden mt-1">
                    <span
                      className="block h-full bg-[#7cb518] rounded-full"
                      style={{ width: `${(d / ps.length) * 100}%` }}
                    />
                  </span>
                </span>
                <span className="text-[0.8rem] font-extrabold text-[var(--mut)] tabular">
                  {d}/{ps.length}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Tab Surat -> pilih Surat -> langsung masuk ke mushaf tanpa pilih halaman */}
      {mode === 'surah' && (
        <div className="grid gap-2.5 grid-cols-1 min-[520px]:grid-cols-[repeat(auto-fill,minmax(240px,1fr))]">
          {Q.map(([, ayahs], i) => {
            const s = i + 1;
            const [a, b] = SP[s];
            const pages = rng(a, b);
            const isOk = doneCount(st, pages) === pages.length;
            return (
              <button
                key={s}
                type="button"
                onClick={() => onPlayPage(a, learnMode, 'quran', s)}
                className={`flex items-center gap-3 text-left w-full rounded-[22px] px-3.5 py-3 min-h-[64px] shadow-[var(--sh)] active:translate-y-[3px] active:shadow-[0_2px_0_rgba(19,42,62,0.1)] transition-all ${
                  isOk
                    ? 'is-ok ring-2 ring-[#7cb518] bg-[var(--soft)]'
                    : 'bg-[var(--card)] hover:ring-2 hover:ring-[#7cb518]'
                }`}
              >
                <span className="sn">
                  <span>{s}</span>
                </span>
                <span className="flex-1 min-w-0 flex flex-col gap-0.5">
                  <b className="text-[0.98rem] font-extrabold">{sName(s)}</b>
                  <small className="text-[var(--mut)] text-[0.76rem] truncate tabular">
                    {ayahs.length} ayat · Mulai hal. {a}
                  </small>
                </span>
                <span
                  className="text-[1.45rem] leading-[1.3] font-normal"
                  style={{ fontFamily: 'var(--ar)', direction: 'rtl' }}
                >
                  {AR[i]}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Tab Halaman -> dua dropdown (Juz & Surat) + grid halaman dikelompokkan per juz */}
      {mode === 'page' && (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <select
              aria-label="Saring berdasarkan Juz"
              value={filterJuz}
              onChange={(e) => {
                const nextJuz = Number(e.target.value);
                onChangeFilterJuz(nextJuz);
                if (nextJuz && filterSurah && !juzSur(nextJuz).includes(filterSurah)) {
                  onChangeFilterSurah(0);
                }
              }}
              className="q-input font-bold"
            >
              <option value={0}>Semua Juz (1–30)</option>
              {JP.map((ps, i) => {
                const j = i + 1;
                return (
                  <option key={j} value={j}>
                    Juz {j} (Hal. {ps[0]}–{ps[ps.length - 1]})
                  </option>
                );
              })}
            </select>

            <select
              aria-label="Saring berdasarkan Surat"
              value={filterSurah}
              onChange={(e) => onChangeFilterSurah(Number(e.target.value))}
              className="q-input font-bold"
            >
              <option value={0}>
                {filterJuz ? `Semua Surat di Juz ${filterJuz}` : 'Semua Surat (1–114)'}
              </option>
              {surahOptions.map((s) => (
                <option key={s} value={s}>
                  {s}. {sName(s)}
                </option>
              ))}
            </select>
          </div>

          {visibleJuz.map((j) => {
            const ps = JP[j - 1].filter((p) => !filterSurah || PSU[p].includes(filterSurah));
            if (ps.length === 0) return null;
            const d = doneCount(st, ps);
            return (
              <section key={j} className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-[1.02rem] font-extrabold">Juz {j}</h3>
                  <span className="text-[0.8rem] font-bold text-[var(--mut)] tabular">
                    {d}/{ps.length} halaman
                  </span>
                </div>
                <div className="grid gap-2 grid-cols-3 min-[430px]:grid-cols-4 sm:grid-cols-[repeat(auto-fill,minmax(86px,1fr))]">
                  {ps.map((p) => {
                    const ss = PSU[p];
                    const isDone = Boolean(st[p]);
                    return (
                      <button
                        key={p}
                        type="button"
                        onClick={() => onPlayPage(p, learnMode, 'quran')}
                        className={`relative rounded-[18px] py-2.5 px-2 text-center min-h-[62px] shadow-[var(--sh)] active:translate-y-[3px] active:shadow-[0_2px_0_rgba(19,42,62,0.1)] transition-all ${
                          isDone
                            ? 'bg-[var(--soft)] ring-2 ring-[#7cb518]'
                            : 'bg-[var(--card)] hover:ring-2 hover:ring-[#7cb518]'
                        }`}
                      >
                        <b className="block font-[var(--hd)] text-[1.12rem] tabular">{p}</b>
                        <small className="block text-[0.68rem] text-[var(--mut)] truncate">
                          {sName(ss[0])}
                          {ss.length > 1 ? ` +${ss.length - 1}` : ''}
                        </small>
                        {isDone && (
                          <span className="absolute top-1.5 right-1.5 grid place-items-center w-4 h-4 rounded-full bg-[#528807] text-white text-[0.65rem]">
                            <Icon name="check" className="[stroke-width:3]" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}

      <p className="text-[0.82rem] sm:text-[0.86rem] text-[var(--mut)] mt-2">
        Isi tiap halaman mengikuti data halaman Tanzil (604 halaman, 15 baris, halaman 1–2 lebih
        pendek). Pemenggalan baris diperkirakan, belum identik dengan cetakan. Teks Al-Qur’an:
        Tanzil Project (tanzil.net), CC BY 3.0, tanpa perubahan.
      </p>
    </div>
  );
}

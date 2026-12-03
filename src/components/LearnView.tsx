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
  onPlayPage: (page: number, lm: LearnMode, origin: 'quran' | 'levels') => void;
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
        <h2 className="text-[1.42rem] sm:text-[1.55rem] font-extrabold">My Quran</h2>
        <p className="text-[0.84rem] sm:text-[0.88rem] text-[var(--mut)] mt-0.5">{modeHint}</p>
      </div>

      {/* Pilihan mode di My Quran: Tes hafalan | Baca dan dengar | Menghafal */}
      <div className="q-tabs" role="tablist" aria-label="Mode belajar">
        <button
          type="button"
          role="tab"
          aria-selected={learnMode === 'test'}
          className={`q-tab text-[0.74rem] sm:text-[0.86rem] ${learnMode === 'test' ? 'on' : ''}`}
          onClick={() => onChangeLearnMode('test')}
        >
          <Icon name="target" className="hidden min-[400px]:inline-block text-[var(--p)]" />
          Tes hafalan
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={learnMode === 'read'}
          className={`q-tab text-[0.74rem] sm:text-[0.86rem] ${learnMode === 'read' ? 'on' : ''}`}
          onClick={() => onChangeLearnMode('read')}
        >
          <Icon name="headset" className="hidden min-[400px]:inline-block text-[var(--sky)]" />
          Baca &amp; dengar
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={learnMode === 'memorize'}
          className={`q-tab text-[0.74rem] sm:text-[0.86rem] ${
            learnMode === 'memorize' ? 'on' : ''
          }`}
          onClick={() => onChangeLearnMode('memorize')}
        >
          <Icon name="refresh" className="hidden min-[400px]:inline-block text-[var(--grape)]" />
          Menghafal
        </button>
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
                className={`flex items-center gap-3 text-left w-full border rounded-[20px] px-3.5 py-3 min-h-[64px] shadow-[var(--sh)] active:scale-[0.99] transition-all ${
                  isOk
                    ? 'is-ok border-[var(--p)] bg-[var(--soft)]'
                    : 'border-[var(--line)] bg-[var(--card)] hover:border-[var(--p)]'
                }`}
              >
                <span className="sn">
                  <span>{j}</span>
                </span>
                <span className="flex-1 min-w-0 flex flex-col gap-0.5">
                  <b className="text-[0.95rem]">Juz {j}</b>
                  <small className="text-[var(--mut)] text-[0.76rem] truncate">
                    {sName(ss[0])}
                    {ss.length > 1 ? ` sampai ${sName(ss[ss.length - 1])}` : ''}
                  </small>
                  <span className="block h-1.5 rounded-full bg-[var(--line)] overflow-hidden mt-1">
                    <span
                      className="block h-full bg-[var(--p)] rounded-full"
                      style={{ width: `${(d / ps.length) * 100}%` }}
                    />
                  </span>
                </span>
                <span className="text-[0.78rem] font-extrabold text-[var(--mut)] tabular">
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
                onClick={() => onPlayPage(a, learnMode, 'quran')}
                className={`flex items-center gap-3 text-left w-full border rounded-[20px] px-3.5 py-3 min-h-[62px] shadow-[var(--sh)] active:scale-[0.99] transition-all ${
                  isOk
                    ? 'is-ok border-[var(--p)] bg-[var(--soft)]'
                    : 'border-[var(--line)] bg-[var(--card)] hover:border-[var(--p)]'
                }`}
              >
                <span className="sn">
                  <span>{s}</span>
                </span>
                <span className="flex-1 min-w-0 flex flex-col gap-0.5">
                  <b className="text-[0.95rem]">{sName(s)}</b>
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
                        className={`relative border rounded-2xl py-2.5 px-2 text-center min-h-[60px] shadow-[var(--sh)] active:scale-[0.98] transition-all ${
                          isDone
                            ? 'bg-[var(--soft)] border-[var(--p)]'
                            : 'bg-[var(--card)] border-[var(--line)] hover:border-[var(--p)]'
                        }`}
                      >
                        <b className="block font-[var(--hd)] text-[1.1rem] tabular">{p}</b>
                        <small className="block text-[0.68rem] text-[var(--mut)] truncate">
                          {sName(ss[0])}
                          {ss.length > 1 ? ` +${ss.length - 1}` : ''}
                        </small>
                        {isDone && (
                          <span className="absolute top-1.5 right-1.5 grid place-items-center w-4 h-4 rounded-full bg-[var(--p)] text-white text-[0.65rem]">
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

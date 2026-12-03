import { useMemo, useState } from 'react';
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
}: LearnViewProps) {
  const [surahSearch, setSurahSearch] = useState('');

  const surahOptions = filterJuz
    ? juzSur(filterJuz)
    : Array.from({ length: 114 }, (_, i) => i + 1);

  const visibleJuz = filterJuz
    ? [filterJuz]
    : Array.from({ length: 30 }, (_, i) => i + 1);

  const filteredSurahs = useMemo(() => {
    const q = surahSearch.trim().toLowerCase();
    return Q.map(([, ayahs], i) => ({
      s: i + 1,
      ayahs,
      name: sName(i + 1),
      arName: AR[i],
    })).filter((item) => {
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        String(item.s) === q ||
        item.arName.includes(surahSearch.trim())
      );
    });
  }, [surahSearch]);

  const modeHint =
    learnMode === 'test'
      ? 'Susun kata ayat yang hilang sambil mengumpulkan bintang!'
      : learnMode === 'read'
        ? 'Baca mushaf atau terjemah sambil mendengarkan suara qari.'
        : 'Putar ayat berulang otomatis dan samarkan ayat untuk latihan hafalan.';

  return (
    <div className="flex flex-col gap-3.5 sm:gap-4">
      <div>
        <h2 className="text-[1.5rem] sm:text-[1.65rem] font-extrabold">My Quran</h2>
        <p className="text-[0.86rem] sm:text-[0.9rem] font-semibold text-[var(--ink)]/80 mt-0.5">
          {modeHint}
        </p>
      </div>

      {/* Pemisahan jelas antara Tes Hafalan (Latihan Uji) dengan Baca & Menghafal (Mushaf & Audio) */}
      <div
        className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.65fr)] gap-3"
        role="tablist"
        aria-label="Mode belajar"
      >
        <div className="rounded-[24px] bg-[var(--card)] p-2.5 shadow-[var(--sh)] flex flex-col gap-2">
          <span className="px-2 pt-0.5 text-[0.72rem] font-extrabold text-[var(--p2)]">
            Latihan Uji Hafalan
          </span>
          <button
            type="button"
            role="tab"
            aria-selected={learnMode === 'test'}
            className={`w-full min-h-[54px] flex items-center justify-center gap-2.5 px-3.5 py-2.5 rounded-[18px] font-[var(--hd)] transition-all ${
              learnMode === 'test'
                ? 'bg-gradient-to-b from-[#68a50f] to-[#528807] text-white font-extrabold shadow-[0_4px_0_#3c6704]'
                : 'bg-[var(--soft)]/65 text-[var(--ink)] font-bold hover:bg-[var(--soft)]'
            }`}
            onClick={() => onChangeLearnMode('test')}
          >
            <Icon
              name="puzzle"
              className={`text-[1.2rem] ${learnMode === 'test' ? 'text-white' : 'text-[var(--p2)]'}`}
            />
            <span className="text-left leading-tight">
              <span className="block text-[0.95rem]">Tes Hafalan</span>
              <span
                className={`block text-[0.72rem] font-semibold ${
                  learnMode === 'test' ? 'text-white/90' : 'text-[var(--mut)]'
                }`}
              >
                Susun kata ayat
              </span>
            </span>
          </button>
        </div>

        <div className="rounded-[24px] bg-[var(--card)] p-2.5 shadow-[var(--sh)] flex flex-col gap-2">
          <span className="px-2 pt-0.5 text-[0.72rem] font-extrabold text-[#2f78b8] dark:text-[#7cc4ff]">
            Mushaf &amp; Audio
          </span>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              role="tab"
              aria-selected={learnMode === 'read'}
              className={`min-h-[54px] flex items-center justify-center gap-2 px-2.5 py-2 rounded-[18px] font-[var(--hd)] transition-all ${
                learnMode === 'read'
                  ? 'bg-gradient-to-b from-[#4a9be0] to-[#2f78b8] text-white font-extrabold shadow-[0_4px_0_#21598c]'
                  : 'bg-[color-mix(in_srgb,#4a9be0_10%,var(--card))] text-[var(--ink)] font-bold hover:bg-[color-mix(in_srgb,#4a9be0_18%,var(--card))]'
              }`}
              onClick={() => onChangeLearnMode('read')}
            >
              <Icon
                name="headset"
                className={`text-[1.15rem] shrink-0 ${
                  learnMode === 'read' ? 'text-white' : 'text-[#2f78b8] dark:text-[#7cc4ff]'
                }`}
              />
              <span className="text-left leading-tight min-w-0">
                <span className="block text-[0.86rem] sm:text-[0.92rem] truncate">
                  Baca &amp; dengar
                </span>
                <span
                  className={`block text-[0.7rem] font-semibold truncate ${
                    learnMode === 'read' ? 'text-white/90' : 'text-[var(--mut)]'
                  }`}
                >
                  Simak audio
                </span>
              </span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={learnMode === 'memorize'}
              className={`min-h-[54px] flex items-center justify-center gap-2 px-2.5 py-2 rounded-[18px] font-[var(--hd)] transition-all ${
                learnMode === 'memorize'
                  ? 'bg-gradient-to-b from-[#4a9be0] to-[#2f78b8] text-white font-extrabold shadow-[0_4px_0_#21598c]'
                  : 'bg-[color-mix(in_srgb,#4a9be0_10%,var(--card))] text-[var(--ink)] font-bold hover:bg-[color-mix(in_srgb,#4a9be0_18%,var(--card))]'
              }`}
              onClick={() => onChangeLearnMode('memorize')}
            >
              <Icon
                name="refresh"
                className={`text-[1.15rem] shrink-0 ${
                  learnMode === 'memorize' ? 'text-white' : 'text-[#2f78b8] dark:text-[#7cc4ff]'
                }`}
              />
              <span className="text-left leading-tight min-w-0">
                <span className="block text-[0.86rem] sm:text-[0.92rem] truncate">Menghafal</span>
                <span
                  className={`block text-[0.7rem] font-semibold truncate ${
                    learnMode === 'memorize' ? 'text-white/90' : 'text-[var(--mut)]'
                  }`}
                >
                  Ulang otomatis
                </span>
              </span>
            </button>
          </div>
        </div>
      </div>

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
                className={`flex items-center gap-3 text-left w-full rounded-[22px] px-3.5 py-3.5 min-h-[70px] shadow-[var(--sh)] active:translate-y-[3px] active:shadow-[0_2px_0_rgba(19,42,62,0.1)] transition-all ${
                  isOk
                    ? 'is-ok ring-2 ring-[#7cb518] bg-[var(--soft)]'
                    : 'bg-[var(--card)] hover:ring-2 hover:ring-[#7cb518]'
                }`}
              >
                <span className="sn">
                  <span>{j}</span>
                </span>
                <span className="flex-1 min-w-0 flex flex-col gap-0.5">
                  <b className="text-[1rem] font-extrabold">Juz {j}</b>
                  <small className="text-[var(--mut)] text-[0.78rem] truncate">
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
                <span className="text-[0.82rem] font-extrabold text-[var(--mut)] tabular">
                  {d}/{ps.length}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Tab Surat -> cari cepat & pilih Surat -> langsung masuk ke mushaf */}
      {mode === 'surah' && (
        <div className="flex flex-col gap-3">
          <input
            type="search"
            value={surahSearch}
            onChange={(e) => setSurahSearch(e.target.value)}
            placeholder="Cari nama surat atau nomor (contoh: Al-Mulk, An-Nas, 78)..."
            aria-label="Cari nama atau nomor surat"
            className="q-input font-semibold"
          />

          <div className="grid gap-2.5 grid-cols-1 min-[520px]:grid-cols-[repeat(auto-fill,minmax(240px,1fr))]">
            {filteredSurahs.map(({ s, ayahs, name, arName }) => {
              const [a, b] = SP[s];
              const pages = rng(a, b);
              const isOk = doneCount(st, pages) === pages.length;
              return (
                <button
                  key={s}
                  type="button"
                  onClick={() => onPlayPage(a, learnMode, 'quran', s)}
                  className={`flex items-center gap-3 text-left w-full rounded-[22px] px-3.5 py-3.5 min-h-[70px] shadow-[var(--sh)] active:translate-y-[3px] active:shadow-[0_2px_0_rgba(19,42,62,0.1)] transition-all ${
                    isOk
                      ? 'is-ok ring-2 ring-[#7cb518] bg-[var(--soft)]'
                      : 'bg-[var(--card)] hover:ring-2 hover:ring-[#7cb518]'
                  }`}
                >
                  <span className="sn">
                    <span>{s}</span>
                  </span>
                  <span className="flex-1 min-w-0 flex flex-col gap-0.5">
                    <b className="text-[1rem] font-extrabold">{name}</b>
                    <small className="text-[var(--mut)] text-[0.78rem] truncate tabular">
                      {ayahs.length} ayat · Hal. {a}
                    </small>
                  </span>
                  <span
                    className="text-[1.5rem] leading-[1.3] font-normal"
                    style={{ fontFamily: 'var(--ar)', direction: 'rtl' }}
                  >
                    {arName}
                  </span>
                </button>
              );
            })}
          </div>
          {filteredSurahs.length === 0 && (
            <div className="q-card text-center py-6 text-[var(--mut)] font-semibold">
              Surat tidak ditemukan. Coba ketik nama lain, misalnya “Al-Fatihah”.
            </div>
          )}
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
                        className={`relative rounded-[18px] py-2.5 px-2 text-center min-h-[64px] shadow-[var(--sh)] active:translate-y-[3px] active:shadow-[0_2px_0_rgba(19,42,62,0.1)] transition-all ${
                          isDone
                            ? 'bg-[var(--soft)] ring-2 ring-[#7cb518]'
                            : 'bg-[var(--card)] hover:ring-2 hover:ring-[#7cb518]'
                        }`}
                      >
                        <b className="block font-[var(--hd)] text-[1.12rem] tabular">{p}</b>
                        <small className="block text-[0.7rem] text-[var(--mut)] truncate">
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

      <p className="text-[0.78rem] text-[var(--mut)] mt-1">
        Teks Al-Qur’an: Tanzil Project (tanzil.net), 604 halaman mushaf.
      </p>
    </div>
  );
}

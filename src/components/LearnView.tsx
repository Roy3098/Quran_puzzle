import { Fragment, useState } from 'react';
import type { BrowseMode, LevelsContext, ProgressStore } from '../types';
import { AR, JP, PSU, Q, SP, juzOf, juzSur, rng, sName } from '../utils/quran';
import { doneCount } from '../utils/storage';
import { Icon } from './Icons';

interface LearnViewProps {
  st: ProgressStore;
  learnRead: boolean;
  mode: BrowseMode;
  filterJuz: number;
  filterSurah: number;
  onChangeLearnRead: (read: boolean) => void;
  onChangeMode: (m: BrowseMode) => void;
  onChangeFilterJuz: (j: number) => void;
  onChangeFilterSurah: (s: number) => void;
  onOpenLevels: (ctx: LevelsContext) => void;
  onPlayPage: (page: number, read: boolean, origin: 'learn' | 'levels') => void;
  onToast: (msg: string) => void;
}

export function LearnView({
  st,
  learnRead,
  mode,
  filterJuz,
  filterSurah,
  onChangeLearnRead,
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
      onPlayPage(p, learnRead, 'learn');
    } else {
      onToast('Isi nomor halaman 1–604');
    }
  };

  const surahOptions = filterJuz ? juzSur(filterJuz) : rng(1, 114);
  const filteredPages =
    mode === 'page'
      ? rng(1, 604).filter(
          (p) => (!filterJuz || juzOf(p) === filterJuz) && (!filterSurah || PSU[p].includes(filterSurah)),
        )
      : [];

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-[1.5rem] font-extrabold">Belajar</h2>
        <p className="text-[0.88rem] text-[var(--mut)] mt-0.5">
          Pilih lewat juz, surat, atau halaman. Permainan selalu per halaman mushaf.
        </p>
      </div>

      {/* Mode pilihan hanya di halaman depan Belajar */}
      <div className="q-tabs" role="tablist" aria-label="Mode belajar">
        <button
          type="button"
          role="tab"
          aria-selected={!learnRead}
          className={`q-tab ${!learnRead ? 'on' : ''}`}
          onClick={() => onChangeLearnRead(false)}
        >
          <Icon name="target" />
          Tes hafalan
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={learnRead}
          className={`q-tab ${learnRead ? 'on' : ''}`}
          onClick={() => onChangeLearnRead(true)}
        >
          <Icon name="headset" />
          Baca dan dengar
        </button>
      </div>

      <form
        className="flex gap-2.5 items-center"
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
          <Icon name={learnRead ? 'book' : 'play'} />
          {learnRead ? 'Baca' : 'Main'}
        </button>
      </form>

      <div className="q-tabs" role="tablist" aria-label="Tampilan daftar Al-Qur’an">
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'juz'}
          className={`q-tab ${mode === 'juz' ? 'on' : ''}`}
          onClick={() => onChangeMode('juz')}
        >
          <Icon name="grid" />
          Juz
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'surah'}
          className={`q-tab ${mode === 'surah' ? 'on' : ''}`}
          onClick={() => onChangeMode('surah')}
        >
          <Icon name="list" />
          Surat
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'page'}
          className={`q-tab ${mode === 'page' ? 'on' : ''}`}
          onClick={() => onChangeMode('page')}
        >
          <Icon name="book" />
          Halaman
        </button>
      </div>

      {mode === 'page' && (
        <div className="grid grid-cols-2 gap-2.5">
          <label className="flex flex-col gap-1 text-[0.8rem] font-bold text-[var(--mut)]">
            Juz
            <select
              className="q-input"
              value={filterJuz}
              onChange={(e) => {
                const nextJ = Number(e.target.value);
                onChangeFilterJuz(nextJ);
                if (nextJ && filterSurah && !juzSur(nextJ).includes(filterSurah)) {
                  onChangeFilterSurah(0);
                }
              }}
            >
              <option value={0}>Semua juz</option>
              {JP.map((_, i) => (
                <option key={i + 1} value={i + 1}>
                  Juz {i + 1}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-[0.8rem] font-bold text-[var(--mut)]">
            Surat
            <select
              className="q-input"
              value={filterSurah}
              onChange={(e) => onChangeFilterSurah(Number(e.target.value))}
            >
              <option value={0}>Semua surat</option>
              {surahOptions.map((s) => (
                <option key={s} value={s}>
                  {s}. {sName(s)}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      {mode === 'juz' && (
        <div className="grid gap-2.5 grid-cols-[repeat(auto-fill,minmax(255px,1fr))]">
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
                    sub: `Halaman ${ps[0]}–${ps[ps.length - 1]}`,
                    juz: j,
                    pages: ps,
                  })
                }
                className={`flex items-center gap-3 text-left w-full border rounded-2xl px-3.5 py-3 min-h-[64px] transition-colors ${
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

      {mode === 'surah' && (
        <div className="grid gap-2.5 grid-cols-[repeat(auto-fill,minmax(255px,1fr))]">
          {Q.map((_, i) => {
            const s = i + 1;
            const [a, b] = SP[s];
            const pages = rng(a, b);
            const isOk = doneCount(st, pages) === pages.length;
            return (
              <button
                key={s}
                type="button"
                onClick={() =>
                  onOpenLevels({
                    title: sName(s),
                    sub: `Halaman ${a}${b > a ? `–${b}` : ''}`,
                    surah: s,
                    pages,
                  })
                }
                className={`flex items-center gap-3 text-left w-full border rounded-2xl px-3.5 py-3 min-h-[60px] transition-colors ${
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
                  <small className="text-[var(--mut)] text-[0.76rem] truncate">
                    Halaman {a}
                    {b > a ? `–${b}` : ''}
                  </small>
                </span>
                <span
                  className="text-[1.4rem] leading-[1.2]"
                  style={{ fontFamily: 'var(--ar)', direction: 'rtl' }}
                >
                  {AR[i]}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {mode === 'page' && (
        <div className="grid gap-2 grid-cols-[repeat(auto-fill,minmax(86px,1fr))]">
          {filteredPages.length === 0 ? (
            <div className="col-span-full text-center text-[var(--mut)] py-6">
              Tidak ada halaman untuk pilihan ini.
            </div>
          ) : (
            (() => {
              let lastJ = 0;
              return filteredPages.map((p) => {
                const j = juzOf(p);
                const showHeader = j !== lastJ;
                lastJ = j;
                const ss = PSU[p];
                const isDone = Boolean(st[p]);
                return (
                  <Fragment key={p}>
                    {showHeader && (
                      <div className="col-span-full flex gap-2.5 items-baseline font-[var(--hd)] font-extrabold mt-2.5 first:mt-0">
                        <span className="shrink-0">Juz {j}</span>
                        <small className="flex-1 min-w-0 font-normal text-[0.78rem] text-[var(--mut)] truncate font-sans">
                          {juzSur(j).map(sName).join(', ')}
                        </small>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => onPlayPage(p, learnRead, 'learn')}
                      className={`relative border rounded-[14px] py-2.5 px-1 text-center min-h-[56px] transition-colors ${
                        isDone
                          ? 'bg-[var(--soft)] border-[var(--p)]'
                          : 'bg-[var(--card)] border-[var(--line)] hover:border-[var(--p)]'
                      }`}
                    >
                      <b className="block font-[var(--hd)] text-[1.1rem] tabular">{p}</b>
                      <small className="block text-[0.66rem] text-[var(--mut)] truncate">
                        {sName(ss[0])}
                        {ss.length > 1 ? ` +${ss.length - 1}` : ''}
                      </small>
                      {isDone && (
                        <span className="absolute top-1 right-1 grid place-items-center w-4 h-4 rounded-full bg-[var(--p)] text-white text-[0.65rem]">
                          <Icon name="check" className="[stroke-width:3]" />
                        </span>
                      )}
                    </button>
                  </Fragment>
                );
              });
            })()
          )}
        </div>
      )}

      <p className="text-[0.86rem] text-[var(--mut)] mt-2">
        Isi tiap halaman mengikuti data halaman Tanzil (604 halaman, 15 baris, halaman 1–2 lebih
        pendek). Pemenggalan baris diperkirakan, belum identik dengan cetakan. Teks Al-Qur’an:
        Tanzil Project (tanzil.net), CC BY 3.0, tanpa perubahan.
      </p>
    </div>
  );
}

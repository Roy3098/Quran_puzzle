import { useState } from 'react';
import type { LevelsContext, ProgressStore } from '../types';
import { AR, PSU, SP, juzSur, sName } from '../utils/quran';
import { Icon } from './Icons';

interface LevelsViewProps {
  st: ProgressStore;
  ctx: LevelsContext;
  learnRead: boolean;
  onBack: () => void;
  onPlayPage: (page: number, read: boolean, origin: 'levels') => void;
}

export function LevelsView({ st, ctx, learnRead, onBack, onPlayPage }: LevelsViewProps) {
  const [selectedSurah, setSelectedSurah] = useState(0);

  const visiblePages = selectedSurah
    ? ctx.pages.filter((p) => PSU[p].includes(selectedSurah))
    : ctx.pages;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Kembali"
          className="grid place-items-center w-[44px] h-[44px] shrink-0 rounded-[14px] border-2 border-[var(--line)] bg-[var(--card)]"
        >
          <Icon name="back" />
        </button>
        <div>
          <h2 className="text-[1.45rem] font-extrabold leading-tight">{ctx.title}</h2>
          <p className="text-[0.88rem] text-[var(--mut)]">{ctx.sub}</p>
        </div>
      </div>

      {ctx.juz && (
        <section>
          <h3 className="text-[1.02rem] font-bold mb-2.5">Surat dalam juz ini</h3>
          <div className="grid gap-2 grid-cols-[repeat(auto-fill,minmax(255px,1fr))]">
            {juzSur(ctx.juz).map((s) => {
              const first = Math.max(SP[s][0], ctx.pages[0]);
              const last = Math.min(SP[s][1], ctx.pages[ctx.pages.length - 1]);
              const active = selectedSurah === s;
              return (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSelectedSurah(active ? 0 : s)}
                  className={`flex items-center gap-3 text-left w-full border rounded-2xl px-3.5 py-2.5 min-h-[56px] transition-colors ${
                    active
                      ? 'border-[var(--p)] bg-[var(--soft)]'
                      : 'border-[var(--line)] bg-[var(--card)] hover:border-[var(--p)]'
                  }`}
                >
                  <span className="sn">
                    <span>{s}</span>
                  </span>
                  <span className="flex-1 min-w-0 flex flex-col gap-0.5">
                    <b className="text-[0.95rem]">{sName(s)}</b>
                    <small className="text-[var(--mut)] text-[0.76rem] truncate">
                      Halaman {first}
                      {last > first ? `–${last}` : ''}
                    </small>
                  </span>
                  <span
                    className="text-[1.35rem] leading-[1.2]"
                    style={{ fontFamily: 'var(--ar)', direction: 'rtl' }}
                  >
                    {AR[s - 1]}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      <section>
        <h3 className="text-[1.02rem] font-bold mb-2.5">
          {selectedSurah ? `Halaman ${sName(selectedSurah)}` : 'Semua halaman'}
        </h3>
        <div className="grid gap-2 grid-cols-[repeat(auto-fill,minmax(86px,1fr))]">
          {visiblePages.map((p) => {
            const ss = PSU[p];
            const isDone = Boolean(st[p]);
            return (
              <button
                key={p}
                type="button"
                onClick={() => onPlayPage(p, learnRead, 'levels')}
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
            );
          })}
        </div>
      </section>
    </div>
  );
}

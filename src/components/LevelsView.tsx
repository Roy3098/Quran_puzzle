import type { LearnMode, LevelsContext, ProgressStore } from '../types';
import { AR, Q, SP, juzSur, rng, sName } from '../utils/quran';
import { doneCount } from '../utils/storage';
import { Icon } from './Icons';

interface LevelsViewProps {
  st: ProgressStore;
  ctx: LevelsContext;
  learnMode: LearnMode;
  onBack: () => void;
  onPlayPage: (page: number, lm: LearnMode, origin: 'levels', startSurah?: number) => void;
}

export function LevelsView({ st, ctx, learnMode, onBack, onPlayPage }: LevelsViewProps) {
  const surahsInView = ctx.juz ? juzSur(ctx.juz) : ctx.surah ? [ctx.surah] : [];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Kembali"
          className="ac-sq"
        >
          <Icon name="back" />
        </button>
        <div>
          <h2 className="text-[1.45rem] sm:text-[1.55rem] font-extrabold leading-tight">
            {ctx.title}
          </h2>
          <p className="text-[0.84rem] font-semibold text-[var(--ink)]/75">{ctx.sub}</p>
        </div>
      </div>

      <section>
        <h3 className="text-[1.04rem] font-extrabold mb-2.5">
          {ctx.juz ? `Surat dalam Juz ${ctx.juz}` : 'Surat'}
        </h3>
        <div className="grid gap-2.5 grid-cols-1 min-[520px]:grid-cols-[repeat(auto-fill,minmax(240px,1fr))]">
          {surahsInView.map((s) => {
            const first = Math.max(SP[s][0], ctx.pages[0]);
            const last = Math.min(SP[s][1], ctx.pages[ctx.pages.length - 1]);
            const surahPagesInJuz = rng(first, last);
            const isOk = doneCount(st, surahPagesInJuz) === surahPagesInJuz.length;
            return (
              <button
                key={s}
                type="button"
                onClick={() => onPlayPage(first, learnMode, 'levels', s)}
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
                  <b className="text-[0.95rem]">{sName(s)}</b>
                  <small className="text-[var(--mut)] text-[0.76rem] truncate tabular">
                    {Q[s - 1][1].length} ayat · Mulai hal. {first}
                  </small>
                </span>
                <span
                  className="text-[1.45rem] leading-[1.3] font-normal"
                  style={{ fontFamily: 'var(--ar)', direction: 'rtl' }}
                >
                  {AR[s - 1]}
                </span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}

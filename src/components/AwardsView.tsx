import type { DailyLog, Profile, ProgressStore } from '../types';
import { BADGES, computeBadgeCtx } from '../utils/storage';
import { Icon } from './Icons';

interface AwardsViewProps {
  st: ProgressStore;
  profile: Profile;
  log: DailyLog;
}

export function AwardsView({ st, profile, log }: AwardsViewProps) {
  const ctx = computeBadgeCtx(st, profile, log);
  const unlockedCount = BADGES.filter((b) => b.check(ctx)).length;

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-[1.5rem] font-extrabold">Pencapaian</h2>
        <p className="text-[0.88rem] text-[var(--mut)] mt-0.5 tabular">
          {unlockedCount} dari {BADGES.length} terbuka. Terus belajar untuk membuka lencana
          berikutnya.
        </p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
        {BADGES.map((b) => {
          const unlocked = b.check(ctx);
          return (
            <div
              key={b.id}
              className={`q-card text-center py-4 px-3 flex flex-col items-center gap-1 ${
                unlocked ? '' : 'opacity-75'
              }`}
            >
              <span
                className={`grid place-items-center w-[58px] h-[58px] rounded-[18px] text-[1.7rem] mb-1.5 ${
                  unlocked
                    ? 'bg-[var(--deep)] text-[var(--acc)]'
                    : 'bg-[var(--line)] text-[var(--mut)]'
                }`}
              >
                <Icon name={unlocked ? b.icon : 'lock'} />
              </span>
              <b className="text-[0.95rem]">{b.name}</b>
              <span className="text-[0.76rem] text-[var(--mut)]">{b.desc}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

import type { DailyLog, Profile, ProgressStore } from '../types';
import { BADGES, computeBadgeCtx } from '../utils/storage';
import { Icon } from './Icons';

interface AwardsViewProps {
  st: ProgressStore;
  profile: Profile;
  log: DailyLog;
}

const BADGE_COLORS = [
  '#10b981',
  '#ff7a45',
  '#2f95ff',
  '#8b5cf6',
  '#06b6d4',
  '#f45372',
  '#ffb72b',
  '#0ea5e9',
  '#22c55e',
  '#f59e0b',
];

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

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5 sm:gap-3">
        {BADGES.map((b, idx) => {
          const unlocked = b.check(ctx);
          const color = BADGE_COLORS[idx % BADGE_COLORS.length];
          return (
            <div
              key={b.id}
              className={`q-card text-center py-4 px-3 flex flex-col items-center gap-1 ${
                unlocked ? '' : 'opacity-70'
              }`}
              style={
                unlocked
                  ? {
                      borderColor: `color-mix(in srgb, ${color} 45%, var(--line))`,
                      background: `linear-gradient(180deg, color-mix(in srgb, ${color} 10%, var(--card)) 0%, var(--card) 65%)`,
                    }
                  : undefined
              }
            >
              <span
                className={`grid place-items-center w-[56px] h-[56px] rounded-2xl text-[1.6rem] mb-1.5 ${
                  unlocked ? 'text-white shadow-sm' : 'bg-[var(--soft)] text-[var(--mut)]'
                }`}
                style={
                  unlocked
                    ? {
                        background: `linear-gradient(135deg, ${color}, color-mix(in srgb, ${color} 72%, #132a3e))`,
                      }
                    : undefined
                }
              >
                <Icon name={unlocked ? b.icon : 'lock'} />
              </span>
              <b className="text-[0.92rem] leading-tight">{b.name}</b>
              <span className="text-[0.74rem] text-[var(--mut)] leading-snug">{b.desc}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

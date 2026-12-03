import { useState } from 'react';
import type { DailyLog, IconName, Profile, ProgressStore } from '../types';
import { JP } from '../utils/quran';
import {
  HARI,
  ago,
  calcBestStreak,
  dk,
  doneCount,
  getDay,
  pct,
  sumField,
} from '../utils/storage';
import { BarChart, Heatmap35, LineChart } from './Charts';
import { Icon } from './Icons';

interface StatsViewProps {
  st: ProgressStore;
  profile: Profile;
  log: DailyLog;
}

export function StatsView({ st, profile, log }: StatsViewProps) {
  const [rangeDays, setRangeDays] = useState<7 | 30>(7);

  const days = Array.from({ length: rangeDays }, (_, i) => ago(rangeDays - 1 - i));
  const keys = days.map(dk);
  const labels = days.map((d, i) =>
    rangeDays === 7 ? HARI[d.getDay()] : i % 5 === 0 || i === rangeDays - 1 ? d.getDate() : '',
  );

  const totalWords = sumField(log, 'w');
  const totalCorrect = sumField(log, 'c');
  const totalWrong = sumField(log, 'x');
  const totalAcc = pct(totalCorrect, totalWrong);
  const activeDays = Object.values(log).filter((d) => d.w > 0).length;
  const bestStreak = calcBestStreak(log);
  const studyMinutes = Math.round(sumField(log, 't') / 60);

  const statTiles: { icon: IconName; color: string; value: string | number; label: string }[] = [
    { icon: 'type', color: '#2f95ff', value: totalWords.toLocaleString('id-ID'), label: 'Total kata' },
    { icon: 'clock', color: '#8b5cf6', value: `${studyMinutes} mnt`, label: 'Waktu belajar' },
    {
      icon: 'target',
      color: '#10b981',
      value: totalAcc == null ? '–' : `${totalAcc}%`,
      label: 'Akurasi total',
    },
    { icon: 'calendar', color: '#f45372', value: activeDays, label: 'Hari aktif' },
    { icon: 'trophy', color: '#ffb72b', value: `${bestStreak} hari`, label: 'Beruntun terbaik' },
  ];

  const heatCounts = Array.from({ length: 35 }, (_, i) => getDay(log, dk(ago(34 - i))).w);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[1.42rem] sm:text-[1.5rem] font-extrabold">Statistik</h2>
        <div className="q-tabs w-auto shrink-0" role="group" aria-label="Rentang hari">
          <button
            type="button"
            className={`q-tab px-3 text-[0.78rem] min-h-[34px] ${rangeDays === 7 ? 'on' : ''}`}
            onClick={() => setRangeDays(7)}
          >
            7 hari
          </button>
          <button
            type="button"
            className={`q-tab px-3 text-[0.78rem] min-h-[34px] ${rangeDays === 30 ? 'on' : ''}`}
            onClick={() => setRangeDays(30)}
          >
            30 hari
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3">
        {statTiles.map((tile) => (
          <div
            key={tile.label}
            className="bg-[var(--card)] border border-[var(--line)] rounded-[20px] p-3.5 flex flex-col gap-0.5 shadow-[var(--sh)]"
          >
            <div
              className="grid place-items-center w-9 h-9 rounded-xl text-[1.15rem] mb-1.5"
              style={{
                color: tile.color,
                backgroundColor: `color-mix(in srgb, ${tile.color} 14%, transparent)`,
              }}
            >
              <Icon name={tile.icon} />
            </div>
            <b className="font-[var(--hd)] text-[1.28rem] sm:text-[1.35rem] leading-tight tabular">
              {tile.value}
            </b>
            <span className="text-[0.76rem] text-[var(--mut)] font-medium">{tile.label}</span>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="q-card">
          <h3 className="text-[1.02rem] font-bold mb-2.5">Kata per hari</h3>
          <BarChart
            values={keys.map((k) => getDay(log, k).w)}
            labels={labels}
            maxBaseline={profile.target}
            ariaLabel={`Grafik kata per hari selama ${rangeDays} hari`}
          />
        </div>

        <div className="q-card">
          <h3 className="text-[1.02rem] font-bold mb-2.5">Akurasi harian</h3>
          <LineChart
            values={keys.map((k) => {
              const d = getDay(log, k);
              return pct(d.c, d.x);
            })}
            labels={labels}
            ariaLabel={`Grafik garis akurasi harian selama ${rangeDays} hari`}
          />
        </div>
      </div>

      <div className="q-card">
        <h3 className="text-[1.02rem] font-bold mb-2.5">Progres per juz (% halaman selesai)</h3>
        <BarChart
          values={JP.map((ps) => Math.round((doneCount(st, ps) / ps.length) * 100))}
          labels={JP.map((_, i) => (i === 0 || (i + 1) % 5 === 0 ? i + 1 : ''))}
          maxBaseline={100}
          ariaLabel="Grafik persentase halaman selesai per juz"
        />
      </div>

      <div className="q-card">
        <h3 className="text-[1.02rem] font-bold mb-2.5">Aktivitas 35 hari terakhir</h3>
        <Heatmap35 counts={heatCounts} />
      </div>
    </div>
  );
}

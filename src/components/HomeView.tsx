import type { DailyLog, IconName, Profile, ProgressStore } from '../types';
import { JP, juzOf, snm } from '../utils/quran';
import {
  HARI,
  accN,
  ago,
  calcStreak,
  dk,
  doneCount,
  getDay,
  levelOf,
  nextUnfinishedPage,
  pagesDone,
  totalXp,
} from '../utils/storage';
import { BarChart, ProgressRing } from './Charts';
import { Avatar, Icon } from './Icons';

interface HomeViewProps {
  st: ProgressStore;
  profile: Profile;
  log: DailyLog;
  projectsCount: number;
  onStartPage: (page: number) => void;
  onOpenQuran: () => void;
  onOpenGames: () => void;
  onOpenProjects: () => void;
}

export function HomeView({
  st,
  profile,
  log,
  projectsCount,
  onStartPage,
  onOpenQuran,
  onOpenGames,
  onOpenProjects,
}: HomeViewProps) {
  const today = getDay(log, dk(new Date()));
  const pd = pagesDone(st);
  const streak = calcStreak(log);
  const xp = totalXp(log);
  const lv = levelOf(xp);
  const into = xp % 500;
  const targetRatio = Math.min(1, today.w / profile.target);
  const nx = nextUnfinishedPage(st, profile.last);
  const a7 = accN(log, 7);
  const juzDone = JP.filter((ps) => doneCount(st, ps) === ps.length).length;

  const msg =
    today.w >= profile.target
      ? 'Target hari ini selesai! MasyaAllah, hebat!'
      : streak > 0
        ? 'Ayo lanjutkan hafalanmu hari ini!'
        : 'Yuk mulai menghafal satu halaman hari ini!';

  const challenges: [string, number, number][] = [
    ['Jawab 30 kata dengan benar', today.c, 30],
    ['Selesaikan 1 halaman', today.p, 1],
    ['Capai target harian', today.w, profile.target],
  ];

  const days = Array.from({ length: 7 }, (_, i) => ago(6 - i));

  const statTiles: { icon: IconName; color: string; value: string; label: string }[] = [
    { icon: 'flame', color: '#ff7a00', value: `${streak} hari`, label: 'Hari Semangat' },
    { icon: 'star', color: '#f5b800', value: xp.toLocaleString('id-ID'), label: 'Bintangku' },
    {
      icon: 'target',
      color: '#7cb518',
      value: a7 == null ? '–' : `${a7}%`,
      label: 'Ketepatan',
    },
    { icon: 'book', color: '#4a9be0', value: `${pd}/604`, label: 'Halaman Selesai' },
  ];

  return (
    <div className="flex flex-col gap-3.5 sm:gap-4">
      <div className="q-hero">
        <div className="flex items-center gap-3 sm:contents">
          <Avatar avatar={profile.av} size="xl" />
          <div className="min-w-0 sm:hidden">
            <h1 className="text-[1.22rem] font-extrabold leading-tight">
              Assalamu’alaikum, {profile.name}
            </h1>
            <p className="opacity-95 text-[0.84rem] mt-0.5 leading-snug">{msg}</p>
          </div>
        </div>
        <div className="flex-1 min-w-0">
          <h1 className="hidden sm:block text-[1.6rem] font-extrabold leading-tight">
            Assalamu’alaikum, {profile.name}
          </h1>
          <p className="hidden sm:block opacity-95 text-[0.94rem] mt-1 mb-3">{msg}</p>
          <div className="flex items-center gap-2.5 text-[0.8rem] font-bold tabular">
            <span>Level {lv}</span>
            <div className="flex-1 h-3 bg-white/25 rounded-full overflow-hidden">
              <div
                className="h-full bg-[var(--acc)] rounded-full transition-all duration-300"
                style={{ width: `${(into / 500) * 100}%` }}
              />
            </div>
            <span>{into}/500</span>
          </div>
        </div>
      </div>

      {/* Tombol Aksi Utama Ramah Anak: langsung mulai hafalan atau main puzzle */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4">
        <div
          className="q-card flex flex-col justify-between"
          style={{
            background:
              'linear-gradient(145deg, color-mix(in srgb, #7cb518 14%, var(--card)) 0%, var(--card) 75%)',
          }}
        >
          <div>
            <h2 className="text-[1.08rem] font-extrabold mb-2">Lanjutkan Hafalan</h2>
            <div className="flex items-center gap-3.5">
              <span className="sn big">
                <span>{nx}</span>
              </span>
              <div className="min-w-0">
                <b className="text-[1.02rem] block">Halaman {nx} · Juz {juzOf(nx)}</b>
                <span
                  className="block text-[1.55rem] leading-[1.3]"
                  style={{ fontFamily: 'var(--ar)' }}
                >
                  سورة {snm(nx)}
                </span>
              </div>
            </div>
          </div>
          <div className="grid grid-cols-1 min-[420px]:grid-cols-[1fr_auto] gap-2 mt-3.5">
            <button
              type="button"
              className="q-btn w-full text-[1.02rem] py-3.5 text-white"
              onClick={() => onStartPage(nx)}
            >
              <Icon name="play" />
              Mulai Halaman {nx}
            </button>
            <button
              type="button"
              onClick={onOpenQuran}
              className="q-btn ghost px-4 text-[0.9rem]"
            >
              <Icon name="grid" className="text-[#4a9be0]" />
              Pilih Surat
            </button>
          </div>
        </div>

        <div
          className="q-card flex flex-col justify-between"
          style={{
            background:
              'linear-gradient(145deg, color-mix(in srgb, #4a9be0 14%, var(--card)) 0%, var(--card) 75%)',
          }}
        >
          <div className="flex items-center gap-3.5">
            <span
              className="grid place-items-center w-14 h-14 rounded-2xl text-[1.8rem] text-white shrink-0 shadow-xs"
              style={{
                background: 'linear-gradient(135deg, #ff7a00, #f5b800)',
              }}
            >
              <Icon name="puzzle" />
            </span>
            <div className="min-w-0">
              <h2 className="text-[1.08rem] font-extrabold leading-tight">
                Puzzle &amp; Mini Game
              </h2>
              <p className="text-[0.84rem] text-[var(--mut)] mt-0.5 leading-snug">
                Seret potongan ayat, tebak surat, dan kumpulkan bintang seru!
              </p>
            </div>
          </div>
          <button
            type="button"
            className="q-btn alt w-full mt-3.5 text-[1.02rem] py-3.5 text-white"
            onClick={onOpenGames}
          >
            <Icon name="gamepad" />
            Main Puzzle Al-Qur’an
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
        {statTiles.map((tile) => (
          <div
            key={tile.label}
            className="bg-[var(--card)] rounded-[22px] sm:rounded-[24px] p-3.5 sm:p-4 flex flex-col gap-0.5 shadow-[var(--sh)]"
          >
            <div
              className="grid place-items-center w-10 h-10 rounded-2xl text-[1.25rem] mb-1"
              style={{
                color: tile.color,
                backgroundColor: `color-mix(in srgb, ${tile.color} 15%, transparent)`,
              }}
            >
              <Icon name={tile.icon} />
            </div>
            <b className="font-[var(--hd)] text-[1.24rem] sm:text-[1.42rem] leading-tight tabular">
              {tile.value}
            </b>
            <span className="text-[0.76rem] text-[var(--mut)] font-bold">
              {tile.label}
            </span>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4">
        <div className="q-card">
          <h3 className="text-[1.02rem] font-extrabold mb-2">Target Harian</h3>
          <div className="flex items-center gap-3.5 sm:gap-4">
            <ProgressRing
              progress={targetRatio}
              valueText={today.w}
              subText={`dari ${profile.target} kata`}
            />
            <div className="min-w-0">
              <b className="font-[var(--hd)] text-[1.5rem] sm:text-[1.6rem] tabular">
                {Math.round(targetRatio * 100)}%
              </b>
              <p className="text-[0.86rem] text-[var(--mut)] mt-0.5">
                {today.w >= profile.target
                  ? 'Selesai! Kamu hebat sekali!'
                  : `Tinggal ${profile.target - today.w} kata lagi.`}
              </p>
            </div>
          </div>
        </div>

        <div className="q-card">
          <h3 className="text-[1.02rem] font-extrabold mb-2.5">Tantangan Hari Ini</h3>
          <div>
            {challenges.map(([label, val, max], idx) => {
              const ok = val >= max;
              const checkColors = ['#7cb518', '#4a9be0', '#f5b800'];
              const activeCol = checkColors[idx % checkColors.length];
              return (
                <div
                  key={label}
                  className="flex items-center gap-3 py-2.5 border-b border-[var(--line)] last:border-b-0 text-[0.92rem]"
                >
                  <span
                    className="grid place-items-center w-7 h-7 rounded-full border-2 shrink-0 transition-colors"
                    style={
                      ok
                        ? { backgroundColor: activeCol, borderColor: activeCol, color: '#ffffff' }
                        : { borderColor: 'var(--line)', color: 'transparent' }
                    }
                  >
                    {ok && <Icon name="check" className="[stroke-width:3]" />}
                  </span>
                  <span className="flex-1 font-semibold">{label}</span>
                  <small className="text-[var(--mut)] font-extrabold tabular">
                    {Math.min(val, max)}/{max}
                  </small>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="q-card">
        <h3 className="text-[1.02rem] font-extrabold mb-2.5">Semangat 7 Hari Terakhir</h3>
        <BarChart
          values={days.map((d) => getDay(log, dk(d)).w)}
          labels={days.map((d) => HARI[d.getDay()])}
          ariaLabel="Grafik batang kata per hari selama 7 hari terakhir"
        />
      </div>

      <div className="q-card flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex-1 min-w-0">
          <h3 className="text-[1.02rem] font-extrabold mb-2">Progres Al-Qur’an</h3>
          <div className="h-3.5 bg-[var(--soft)] rounded-full overflow-hidden my-1.5">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${(pd / 604) * 100}%`,
                background: 'linear-gradient(90deg, #7cb518, #4a9be0, #ffd23f)',
              }}
            />
          </div>
          <p className="text-[0.86rem] text-[var(--mut)] mt-2 tabular font-semibold">
            {pd}/604 halaman selesai · {juzDone}/30 juz · {projectsCount} proyek hafalan
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenProjects}
          className="q-btn ghost w-full sm:w-auto shrink-0"
        >
          <Icon name="users" />
          Target Hafalan
        </button>
      </div>
    </div>
  );
}

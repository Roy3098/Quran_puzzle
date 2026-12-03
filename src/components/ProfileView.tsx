import React, { useEffect, useMemo, useState } from 'react';
import { EmailAuthProvider, reauthenticateWithCredential, updatePassword, type User } from 'firebase/auth';
import type {
  DailyLog,
  IconName,
  MemorizationProject,
  Profile,
  ProgressStore,
  ProjectStatus,
  PublicUserProfile,
  ThemeMode,
} from '../types';
import { QARI } from '../utils/quran';
import { AVS, BADGES, computeBadgeCtx, pagesDone, totalXp } from '../utils/storage';
import { AwardsView } from './AwardsView';
import { Avatar, Icon } from './Icons';
import { PWAInstallButton } from './PWAInstallButton';
import { StatsView } from './StatsView';
import {
  DEF_TAFSIR_SETTINGS,
  TAFSIR_SOURCES,
  type TafsirFontSize,
  useTafsirSettings,
} from '../utils/tafsirPrefs';

export type ProfileSection =
  | 'menu'
  | 'settings'
  | 'projects'
  | 'stats'
  | 'awards'
  | 'directory'
  | 'about';

interface ProfileViewProps {
  user: User | null;
  isAuthenticated: boolean;
  st: ProgressStore;
  profile: Profile;
  log: DailyLog;
  directoryUsers: PublicUserProfile[];
  projects: MemorizationProject[];
  activeSection: ProfileSection;
  onChangeSection: (section: ProfileSection) => void;
  onUpdateProfile: (patch: Partial<Profile>) => void;
  onResetAll: () => void;
  onCreateProject: (input: {
    title: string;
    startPage: number;
    endPage: number;
    notes: string;
    status: ProjectStatus;
  }) => Promise<void>;
  onUpdateProject: (
    projectId: string,
    input: {
      title: string;
      startPage: number;
      endPage: number;
      notes: string;
      status: ProjectStatus;
    },
  ) => Promise<void>;
  onDeleteProject: (projectId: string) => Promise<void>;
  onOpenPage: (page: number) => void;
  onSignOut: () => void;
  onOpenAuth: () => void;
  onToast: (msg: string) => void;
}

const STATUS_LABELS: Record<ProjectStatus, string> = {
  aktif: 'Aktif',
  jeda: 'Dijeda',
  selesai: 'Selesai',
};

const SECTION_TITLES: Record<Exclude<ProfileSection, 'menu'>, string> = {
  settings: 'Pengaturan',
  projects: 'Proyek Hafalan Saya',
  stats: 'Statistik',
  awards: 'Pencapaian',
  directory: 'Daftar Pengguna',
  about: 'Info Pengembang',
};

export function ProfileView({
  user,
  isAuthenticated,
  st,
  profile,
  log,
  directoryUsers,
  projects,
  activeSection,
  onChangeSection,
  onUpdateProfile,
  onResetAll,
  onCreateProject,
  onUpdateProject,
  onDeleteProject,
  onOpenPage,
  onSignOut,
  onOpenAuth,
  onToast,
}: ProfileViewProps) {
  const [nameInput, setNameInput] = useState(profile.name);
  const [confirmReset, setConfirmReset] = useState(false);

  // Change password state for email/password accounts
  const [showPassBox, setShowPassBox] = useState(false);
  const [curPass, setCurPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [passBusy, setPassBusy] = useState(false);

  // Projects & directory state
  const [search, setSearch] = useState('');
  const [showNewForm, setShowNewForm] = useState(false);
  const [title, setTitle] = useState('');
  const [startPage, setStartPage] = useState(1);
  const [endPage, setEndPage] = useState(20);
  const [notes, setNotes] = useState('');
  const [savingProject, setSavingProject] = useState(false);
  const [tafsirSettings, updateTafsirSettings, resetTafsirSettings] = useTafsirSettings();

  const hasPasswordProvider = Boolean(
    user?.providerData?.some((p) => p.providerId === 'password'),
  );

  useEffect(() => {
    setNameInput(profile.name);
  }, [profile.name]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return directoryUsers;
    return directoryUsers.filter((u) => u.displayName.toLowerCase().includes(q));
  }, [directoryUsers, search]);

  const badgeCtx = useMemo(() => computeBadgeCtx(st, profile, log), [st, profile, log]);
  const unlockedBadges = useMemo(
    () => BADGES.filter((b) => b.check(badgeCtx)).length,
    [badgeCtx],
  );
  const pd = useMemo(() => pagesDone(st), [st]);
  const xp = useMemo(() => totalXp(log), [log]);

  const handleResetClick = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      return;
    }
    setConfirmReset(false);
    onResetAll();
    onToast('Semua data dihapus');
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !user.email) return;
    if (newPass.length < 6) {
      onToast('Kata sandi baru minimal 6 karakter');
      return;
    }
    setPassBusy(true);
    try {
      const credential = EmailAuthProvider.credential(user.email, curPass);
      await reauthenticateWithCredential(user, credential);
      await updatePassword(user, newPass);
      setCurPass('');
      setNewPass('');
      setShowPassBox(false);
      onToast('Kata sandi berhasil diperbarui');
    } catch {
      onToast('Kata sandi saat ini salah atau perlu login ulang.');
    } finally {
      setPassBusy(false);
    }
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (cleanTitle.length < 2) {
      onToast('Judul proyek minimal 2 huruf');
      return;
    }
    const sp = Math.max(1, Math.min(604, Math.floor(startPage)));
    const ep = Math.max(sp, Math.min(604, Math.floor(endPage)));
    setSavingProject(true);
    try {
      await onCreateProject({
        title: cleanTitle,
        startPage: sp,
        endPage: ep,
        notes: notes.trim(),
        status: 'aktif',
      });
      setTitle('');
      setStartPage(1);
      setEndPage(20);
      setNotes('');
      setShowNewForm(false);
      onToast('Proyek hafalan disimpan ke database');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan proyek');
    } finally {
      setSavingProject(false);
    }
  };

  const handleStatusChange = async (proj: MemorizationProject, nextStatus: ProjectStatus) => {
    if (proj.status === 'selesai') {
      onToast('Proyek yang sudah selesai terkunci.');
      return;
    }
    try {
      await onUpdateProject(proj.id, {
        title: proj.title,
        startPage: proj.startPage,
        endPage: proj.endPage,
        notes: proj.notes,
        status: nextStatus,
      });
      onToast(`Status proyek diubah ke ${STATUS_LABELS[nextStatus]}`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memperbarui proyek');
    }
  };

  const themes: [ThemeMode, string][] = [
    ['auto', 'Otomatis'],
    ['light', 'Terang'],
    ['dark', 'Gelap'],
  ];

  const menuItems: {
    id: Exclude<ProfileSection, 'menu'>;
    label: string;
    desc: string;
    icon: IconName;
    accent: string;
  }[] = [
    {
      id: 'settings',
      label: 'Pengaturan',
      desc: 'Nama, avatar, target harian, tema, huruf Arab & syaikh murottal',
      icon: 'user',
      accent: '#7cb518',
    },
    {
      id: 'projects',
      label: 'Proyek Hafalan',
      desc: `${projects.length} proyek target hafalan pribadi`,
      icon: 'book',
      accent: '#ff7a00',
    },
    {
      id: 'stats',
      label: 'Statistik',
      desc: `${pd}/604 halaman selesai • ${xp.toLocaleString('id-ID')} bintang`,
      icon: 'chart',
      accent: '#4a9be0',
    },
    {
      id: 'awards',
      label: 'Pencapaian',
      desc: `${unlockedBadges} dari ${BADGES.length} lencana terbuka`,
      icon: 'award',
      accent: '#f5b800',
    },
    {
      id: 'directory',
      label: 'Daftar Pengguna',
      desc: `${directoryUsers.length} pengguna publik terdaftar`,
      icon: 'users',
      accent: '#8b5cf6',
    },
    {
      id: 'about',
      label: 'Info Pengembang',
      desc: 'Roy Media · Proyek Tahfidz Tracker, sumber data & lisensi',
      icon: 'info',
      accent: '#0ea5e9',
    },
  ];

  // Sub-page navigation header when inside any menu section
  if (activeSection !== 'menu') {
    return (
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onChangeSection('menu')}
            aria-label="Kembali ke menu Profil"
            className="ac-sq"
          >
            <Icon name="back" />
          </button>
          <div>
            <h2 className="text-[1.48rem] font-extrabold leading-tight">
              {SECTION_TITLES[activeSection]}
            </h2>
            <p className="text-[0.82rem] font-semibold text-[var(--ink)]/75">
              Profil • {profile.name}
            </p>
          </div>
        </div>

        {/* Sub-halaman: Pengaturan */}
        {activeSection === 'settings' && (
          <>
            <div className="q-card flex flex-col gap-4">
              <div className="flex flex-col gap-2">
                <label htmlFor="profile-name" className="font-extrabold text-[0.9rem]">
                  Nama panggilan
                </label>
                <input
                  id="profile-name"
                  type="text"
                  maxLength={40}
                  className="q-input"
                  value={nameInput}
                  onChange={(e) => {
                    setNameInput(e.target.value);
                    onUpdateProfile({ name: e.target.value.trim() || 'Sahabat' });
                  }}
                />
              </div>

              <div className="flex flex-col gap-2">
                <span className="font-extrabold text-[0.9rem]">Avatar</span>
                <div className="flex flex-wrap gap-2.5">
                  {AVS.map(([avId]) => (
                    <button
                      key={avId}
                      type="button"
                      aria-label={`Avatar ${avId}`}
                      aria-pressed={avId === profile.av}
                      onClick={() => onUpdateProfile({ av: avId })}
                      className={`p-0.5 rounded-full border-[3px] transition-colors ${
                        avId === profile.av ? 'border-[var(--p)]' : 'border-transparent'
                      }`}
                    >
                      <Avatar avatar={avId} />
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <span className="font-extrabold text-[0.9rem]">Target harian (kata)</span>
                <div className="flex flex-wrap gap-2">
                  {[20, 50, 100, 200].map((t) => (
                    <button
                      key={t}
                      type="button"
                      className={`q-chip tabular ${t === profile.target ? 'on' : ''}`}
                      onClick={() => onUpdateProfile({ target: t })}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <span className="font-extrabold text-[0.9rem]">Tema</span>
                <div className="flex flex-wrap gap-2">
                  {themes.map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      className={`q-chip ${key === profile.theme ? 'on' : ''}`}
                      onClick={() => onUpdateProfile({ theme: key })}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <label htmlFor="profile-fs" className="font-extrabold text-[0.9rem] tabular">
                  Ukuran huruf Arab ({Math.round(profile.fs * 100)}%)
                </label>
                <input
                  id="profile-fs"
                  type="range"
                  min={0.85}
                  max={1.3}
                  step={0.05}
                  value={profile.fs}
                  onChange={(e) => onUpdateProfile({ fs: Number(e.target.value) })}
                  className="w-full accent-[var(--p)] cursor-pointer min-h-[36px]"
                />
              </div>

              <div className="flex flex-col gap-2">
                <label htmlFor="profile-qari" className="font-extrabold text-[0.9rem]">
                  Syaikh murottal
                </label>
                <select
                  id="profile-qari"
                  className="q-input"
                  value={profile.rq}
                  onChange={(e) => onUpdateProfile({ rq: e.target.value })}
                >
                  {QARI.map(([id, name, note]) => (
                    <option key={id} value={id}>
                      {name}
                      {note ? ` (${note})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-2">
                <span className="font-extrabold text-[0.9rem]">Suara</span>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className={`q-chip ${profile.sound ? 'on' : ''}`}
                    onClick={() => onUpdateProfile({ sound: true })}
                  >
                    Nyala
                  </button>
                  <button
                    type="button"
                    className={`q-chip ${!profile.sound ? 'on' : ''}`}
                    onClick={() => onUpdateProfile({ sound: false })}
                  >
                    Mati
                  </button>
                </div>
              </div>
            </div>

            {/* Pengaturan Tafsir & Terjemahan */}
            <div className="q-card flex flex-col gap-3.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-[1.02rem] font-extrabold">Tafsir &amp; Terjemahan</h3>
                  <p className="text-[0.8rem] text-[var(--mut)]">
                    Pilih kitab tafsir (default Tafsir Ibnu Katsir Indonesia) dan atur mode Terjemah.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    resetTafsirSettings();
                    onToast('Pengaturan tafsir dikembalikan ke awal');
                  }}
                  disabled={JSON.stringify(tafsirSettings) === JSON.stringify(DEF_TAFSIR_SETTINGS)}
                  className="text-[0.78rem] font-bold text-[var(--p2)] hover:underline disabled:opacity-40 shrink-0"
                >
                  Reset
                </button>
              </div>

              <div className="flex flex-col gap-2">
                <span className="font-extrabold text-[0.88rem]">Pilih kitab tafsir</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {TAFSIR_SOURCES.map((src) => {
                    const selected = tafsirSettings.source === src.id;
                    return (
                      <button
                        key={src.id}
                        type="button"
                        onClick={() => updateTafsirSettings({ source: src.id, enabled: true })}
                        className={`flex items-start justify-between gap-2 rounded-2xl border px-3 py-2.5 text-left min-h-[48px] transition-colors ${
                          selected
                            ? 'border-[#528807] bg-[var(--soft)] shadow-xs'
                            : 'border-[var(--line)] bg-[var(--bg)] hover:border-[#7cb518]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <b className="text-[0.85rem] font-extrabold text-[var(--ink)]">
                              {src.name}
                            </b>
                            {src.id === 'ibn_katsir' && (
                              <span className="rounded-lg bg-[#528807] px-1.5 py-0.5 text-[0.65rem] font-extrabold text-white">
                                Default
                              </span>
                            )}
                            <span className="rounded-lg border border-[var(--line)] bg-[var(--card)] px-1.5 py-0.5 text-[0.65rem] font-bold text-[var(--mut)]">
                              {src.langLabel}
                            </span>
                          </div>
                          <span className="block text-[0.73rem] text-[var(--mut)] mt-0.5 leading-snug">
                            {src.author}
                          </span>
                        </div>
                        <span
                          className={`mt-0.5 grid place-items-center w-5 h-5 rounded-full border shrink-0 ${
                            selected
                              ? 'bg-[#528807] border-[#3c6704] text-white'
                              : 'border-[var(--line)] bg-[var(--card)] text-transparent'
                          }`}
                          aria-hidden="true"
                        >
                          <Icon name="check" />
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] px-3.5 py-1">
                {(
                  [
                    [
                      'showTranslation',
                      'Tampilkan Terjemah Indonesia',
                      'Munculkan arti ayat berbahasa Indonesia di mode Terjemah',
                    ],
                    [
                      'enabled',
                      'Aktifkan Fitur Tafsir',
                      'Tampilkan tombol Tafsir pada kartu setiap ayat',
                    ],
                    [
                      'autoExpand',
                      'Buka Tafsir Otomatis',
                      'Langsung buka panel tafsir pada ayat yang sedang dibaca',
                    ],
                    [
                      'showLatinDefault',
                      'Tampilkan Latin Secara Default',
                      'Munculkan bacaan transliterasi Latin saat mode Terjemah dibuka',
                    ],
                    [
                      'showSourceMeta',
                      'Tampilkan Info Surat',
                      'Munculkan arti nama surat, tempat turun, dan jumlah ayat',
                    ],
                  ] as const
                ).map(([field, label, desc]) => {
                  const checked = tafsirSettings[field];
                  return (
                    <div
                      key={field}
                      className="flex items-center justify-between gap-3 py-2.5 border-b border-[var(--line)] last:border-b-0"
                    >
                      <div className="min-w-0">
                        <b className="block text-[0.88rem] font-bold leading-snug">{label}</b>
                        <span className="block text-[0.75rem] text-[var(--mut)] leading-snug">
                          {desc}
                        </span>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={checked}
                        aria-label={label}
                        onClick={() =>
                          updateTafsirSettings({
                            [field]: !checked,
                            ...(field === 'autoExpand' && !checked ? { enabled: true } : {}),
                          })
                        }
                        className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                          checked ? 'bg-[#528807]' : 'bg-[var(--line)]'
                        }`}
                      >
                        <span
                          className={`inline-block h-6 w-6 rounded-full bg-white shadow-sm transition-transform ${
                            checked ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-col gap-2">
                <span className="font-extrabold text-[0.88rem]">Ukuran teks tafsir &amp; terjemah</span>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      ['sm', 'Kecil'],
                      ['md', 'Sedang'],
                      ['lg', 'Besar'],
                    ] as [TafsirFontSize, string][]
                  ).map(([sizeKey, label]) => (
                    <button
                      key={sizeKey}
                      type="button"
                      className={`q-chip text-center ${
                        tafsirSettings.fontSize === sizeKey ? 'on' : ''
                      }`}
                      onClick={() => updateTafsirSettings({ fontSize: sizeKey })}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Aplikasi & Pemasangan Offline (PWA) */}
            <div className="q-card flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-[1rem] font-bold">Aplikasi Perangkat (PWA)</h3>
                <p className="text-[0.82rem] text-[var(--mut)]">
                  Pasang Quran Puzzle ke layar utama agar dapat dibuka cepat dan berjalan offline.
                </p>
              </div>
              <div className="shrink-0">
                <PWAInstallButton showGuideWhenUnavailable />
              </div>
            </div>

            <div className="q-card flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-[1rem] font-bold">Atur ulang progres</h3>
                <p className="text-[0.84rem] text-[var(--mut)]">
                  Menghapus catatan halaman selesai, bintang, dan proyek pada akun ini.
                </p>
              </div>
              <button
                type="button"
                className={`q-btn shrink-0 ${confirmReset ? 'danger' : 'ghost'}`}
                onClick={handleResetClick}
              >
                {confirmReset ? 'Tekan lagi untuk menghapus' : 'Hapus semua data'}
              </button>
            </div>
          </>
        )}

        {/* Sub-halaman: Proyek Hafalan */}
        {activeSection === 'projects' && (
          <section className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <p className="text-[0.88rem] text-[var(--mut)]">
                Rencana hafalan pribadi yang tersimpan di akun Anda.
              </p>
              {isAuthenticated && (
                <button
                  type="button"
                  onClick={() => setShowNewForm((v) => !v)}
                  className="q-btn shrink-0"
                >
                  <Icon name="plus" />
                  {showNewForm ? 'Tutup' : 'Proyek Baru'}
                </button>
              )}
            </div>

            {!isAuthenticated ? (
              <div className="q-card flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-[0.88rem] text-[var(--mut)]">
                  Masuk dengan akun Anda agar proyek hafalan pribadi dapat disimpan ke database.
                </p>
                <button type="button" onClick={onOpenAuth} className="q-btn shrink-0">
                  Masuk / Daftar
                </button>
              </div>
            ) : (
              <>
                {showNewForm && (
                  <form onSubmit={handleCreateProject} className="q-card flex flex-col gap-3">
                    <h4 className="text-[1rem] font-bold">Tambah proyek hafalan</h4>
                    <label className="flex flex-col gap-1 text-[0.85rem] font-bold">
                      Nama proyek
                      <input
                        type="text"
                        required
                        minLength={2}
                        maxLength={80}
                        placeholder="Contoh: Target Juz ‘Amma atau Surat Al-Kahfi"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        className="q-input font-normal"
                      />
                    </label>
                    <div className="grid grid-cols-2 gap-3">
                      <label className="flex flex-col gap-1 text-[0.85rem] font-bold">
                        Dari halaman
                        <input
                          type="number"
                          min={1}
                          max={604}
                          value={startPage}
                          onChange={(e) => setStartPage(Number(e.target.value))}
                          className="q-input font-normal tabular"
                        />
                      </label>
                      <label className="flex flex-col gap-1 text-[0.85rem] font-bold">
                        Sampai halaman
                        <input
                          type="number"
                          min={1}
                          max={604}
                          value={endPage}
                          onChange={(e) => setEndPage(Number(e.target.value))}
                          className="q-input font-normal tabular"
                        />
                      </label>
                    </div>
                    <label className="flex flex-col gap-1 text-[0.85rem] font-bold">
                      Catatan singkat (opsional)
                      <input
                        type="text"
                        maxLength={300}
                        placeholder="Contoh: 1 halaman setiap ba'da Subuh"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        className="q-input font-normal"
                      />
                    </label>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowNewForm(false)}
                        className="q-btn ghost"
                      >
                        Batal
                      </button>
                      <button type="submit" disabled={savingProject} className="q-btn">
                        {savingProject ? 'Menyimpan...' : 'Simpan Proyek'}
                      </button>
                    </div>
                  </form>
                )}

                {projects.length === 0 ? (
                  <div className="q-card text-center py-6">
                    <p className="text-[0.9rem] text-[var(--mut)]">
                      Belum ada proyek hafalan tersimpan. Tekan <strong>Proyek Baru</strong> untuk
                      membuat target pribadi Anda.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {projects.map((proj) => (
                      <div key={proj.id} className="q-card flex flex-col justify-between gap-3">
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <b className="text-[1rem] leading-snug">{proj.title}</b>
                            <span
                              className={`text-[0.75rem] font-extrabold px-2.5 py-1 rounded-lg shrink-0 ${
                                proj.status === 'selesai'
                                  ? 'bg-[var(--soft)] text-[var(--p2)]'
                                  : proj.status === 'jeda'
                                    ? 'bg-[var(--line)] text-[var(--mut)]'
                                    : 'bg-[color-mix(in_srgb,var(--acc)_22%,transparent)] text-[var(--ink)]'
                              }`}
                            >
                              {STATUS_LABELS[proj.status]}
                            </span>
                          </div>
                          <p className="text-[0.84rem] text-[var(--mut)] mt-1 tabular">
                            Halaman {proj.startPage}–{proj.endPage}
                          </p>
                          {proj.notes && (
                            <p className="text-[0.84rem] text-[var(--ink)] mt-1.5">{proj.notes}</p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--line)]">
                          <button
                            type="button"
                            onClick={() => onOpenPage(proj.startPage)}
                            className="q-btn py-2 px-3 min-h-[38px] text-[0.84rem]"
                          >
                            <Icon name="play" />
                            Mulai Hal. {proj.startPage}
                          </button>

                          {proj.status !== 'selesai' && (
                            <select
                              aria-label={`Ubah status proyek ${proj.title}`}
                              value={proj.status}
                              onChange={(e) =>
                                handleStatusChange(proj, e.target.value as ProjectStatus)
                              }
                              className="q-input w-auto min-h-[38px] py-1.5 px-2.5 text-[0.82rem] font-bold"
                            >
                              <option value="aktif">Aktif</option>
                              <option value="jeda">Dijeda</option>
                              <option value="selesai">Selesai</option>
                            </select>
                          )}

                          <button
                            type="button"
                            aria-label={`Hapus proyek ${proj.title}`}
                            onClick={() =>
                              onDeleteProject(proj.id).then(() => onToast('Proyek dihapus'))
                            }
                            className="ml-auto grid place-items-center w-9 h-9 rounded-xl border border-[var(--line)] text-[var(--mut)] hover:text-[var(--pink)]"
                          >
                            <Icon name="trash" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </section>
        )}

        {/* Sub-halaman: Statistik (digabung ke Profil) */}
        {activeSection === 'stats' && <StatsView st={st} profile={profile} log={log} />}

        {/* Sub-halaman: Pencapaian (digabung ke Profil) */}
        {activeSection === 'awards' && <AwardsView st={st} profile={profile} log={log} />}

        {/* Sub-halaman: Daftar Pengguna */}
        {activeSection === 'directory' && (
          <section className="flex flex-col gap-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <p className="text-[0.86rem] text-[var(--mut)]">
                Ringkasan simpel pengguna terdaftar yang membagikan progresnya.
              </p>
              {isAuthenticated && (
                <input
                  type="search"
                  placeholder="Cari nama pengguna..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="q-input sm:max-w-[230px]"
                  aria-label="Cari nama pengguna"
                />
              )}
            </div>

            {!isAuthenticated ? (
              <div className="q-card flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-[0.88rem] text-[var(--mut)]">
                  Masuk dengan akun Anda untuk melihat daftar pengguna terdaftar.
                </p>
                <button type="button" onClick={onOpenAuth} className="q-btn shrink-0">
                  Masuk / Daftar
                </button>
              </div>
            ) : filteredUsers.length === 0 ? (
              <div className="q-card text-center py-6">
                <p className="text-[0.9rem] text-[var(--mut)]">
                  {directoryUsers.length === 0
                    ? 'Belum ada pengguna publik yang terdaftar.'
                    : 'Tidak ada pengguna yang cocok dengan pencarian.'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {filteredUsers.map((u) => {
                  const isMe = u.uid === user?.uid;
                  return (
                    <div
                      key={u.uid}
                      className={`q-card flex items-center gap-3.5 ${
                        isMe ? 'ring-2 ring-[#7cb518] bg-[var(--soft)]' : ''
                      }`}
                    >
                      <Avatar avatar={u.avatar} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <b className="truncate text-[0.96rem]">{u.displayName}</b>
                          {isMe && (
                            <span className="text-[0.72rem] font-extrabold text-[var(--p2)]">
                              (Anda)
                            </span>
                          )}
                        </div>
                        <p className="text-[0.8rem] text-[var(--mut)] tabular mt-0.5">
                          Level {u.level} • {u.pagesDone}/604 halaman
                        </p>
                        <p className="text-[0.78rem] text-[var(--mut)] tabular">
                          {u.totalStars.toLocaleString('id-ID')} bintang • Target {u.target} kata/hari
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Sub-halaman: Info Pengembang (selaras dengan proyek Tahfidz Tracker) */}
        {activeSection === 'about' && (
          <section className="flex flex-col gap-3.5">
            <div className="q-hero">
              <div className="flex items-center gap-3.5 sm:contents">
                <img
                  src="/assets/aistudio/file_00000000ab5c8207baa6ab5aeafbf4b2_69861762.png"
                  alt="Logo Quran Puzzle"
                  className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-contain bg-[#fbf8ef] p-1 shrink-0 shadow-md"
                />
                <div className="min-w-0 sm:hidden">
                  <h3 className="text-[1.28rem] font-extrabold leading-tight">Quran Puzzle</h3>
                  <p className="text-[0.78rem] font-bold text-[var(--acc)] mt-0.5">
                    Piece by Piece, Verse by Verse.
                  </p>
                </div>
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="hidden sm:block text-[1.45rem] font-extrabold leading-tight">
                  Quran Puzzle
                </h3>
                <p className="hidden sm:block text-[0.82rem] font-bold text-[var(--acc)] mt-0.5">
                  Piece by Piece, Verse by Verse.
                </p>
                <p className="text-[0.84rem] sm:text-[0.88rem] opacity-95 mt-1 mb-2 leading-relaxed">
                  Sahabat belajar dan muraja’ah Al-Qur’an interaktif untuk anak hingga dewasa,
                  dilengkapi susun kata per halaman mushaf, audio murottal, dan pilihan Tafsir
                  Al-Qur’an (Tafsir Ibnu Katsir Indonesia, As-Sa’di, Al-Mukhtasar, Al-Jalalayn,
                  Quraish Shihab, Al-Muyassar, dan Al-Qurtubi).
                </p>
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/20 px-2.5 py-1 text-[0.75rem] font-extrabold text-white">
                  Versi 1.0.0 · Siap Offline (PWA)
                </span>
              </div>
            </div>

            <div className="q-card flex flex-col gap-3">
              <div className="flex items-center gap-3">
                <span className="grid place-items-center w-11 h-11 rounded-2xl bg-[var(--soft)] text-[var(--p2)] text-[1.3rem] shrink-0">
                  <Icon name="user" />
                </span>
                <div className="min-w-0">
                  <span className="block text-[0.74rem] font-bold text-[var(--mut)] uppercase tracking-wide">
                    Pengembang
                  </span>
                  <b className="block text-[1.06rem] font-extrabold">Roy Media</b>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-[var(--line)]">
                <a
                  href="mailto:akhirzaman998@gmail.com"
                  className="flex items-center gap-2.5 rounded-2xl border border-[var(--line)] bg-[var(--bg)] px-3.5 py-2.5 hover:border-[var(--p)] transition-colors"
                >
                  <span className="grid place-items-center w-9 h-9 rounded-xl bg-[var(--soft)] text-[var(--p2)] shrink-0">
                    <Icon name="mail" />
                  </span>
                  <div className="min-w-0">
                    <span className="block text-[0.72rem] font-bold text-[var(--mut)]">
                      Email Dukungan &amp; Masukan
                    </span>
                    <b className="block text-[0.84rem] font-extrabold truncate text-[var(--ink)]">
                      akhirzaman998@gmail.com
                    </b>
                  </div>
                </a>

                <div className="flex items-center gap-2.5 rounded-2xl border border-[var(--line)] bg-[var(--bg)] px-3.5 py-2.5">
                  <span className="grid place-items-center w-9 h-9 rounded-xl bg-[#528807] text-white shrink-0">
                    <Icon name="book" />
                  </span>
                  <div className="min-w-0">
                    <span className="block text-[0.72rem] font-bold text-[var(--mut)]">
                      Proyek Terkait
                    </span>
                    <b className="block text-[0.86rem] font-extrabold truncate">Tahfidz Tracker</b>
                  </div>
                </div>
              </div>
            </div>

            <div
              className="q-card flex flex-col gap-2.5"
              style={{
                background:
                  'linear-gradient(145deg, color-mix(in srgb, var(--p) 8%, var(--soft)) 0%, var(--card) 75%)',
              }}
            >
              <div className="flex items-center gap-2">
                <Icon name="award" className="text-[var(--p2)]" />
                <h3 className="text-[1rem] font-extrabold">Tentang Proyek Tahfidz Tracker</h3>
              </div>
              <p className="text-[0.85rem] text-[var(--mut)] leading-relaxed">
                Quran Puzzle dikembangkan dengan nilai yang sama seperti{' '}
                <strong className="text-[var(--ink)]">Tahfidz Tracker</strong>: menghadirkan alat
                bantu menghafal Al-Qur’an yang sepenuhnya bebas iklan, fokus pada kenyamanan
                pengguna, dapat dipasang di perangkat (PWA), dan menghormati privasi data hafalan
                Anda.
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                {[
                  ['Bebas Iklan', '#528807'],
                  ['Mode Offline (PWA)', '#2f78b8'],
                  ['Ramah Anak', '#b45309'],
                  ['Privasi Terjaga', '#7c3aed'],
                ].map(([label, col]) => (
                  <div
                    key={label}
                    className="rounded-xl border border-[var(--line)] bg-[var(--card)] px-2.5 py-2 text-center text-[0.76rem] font-extrabold"
                    style={{ color: col }}
                  >
                    {label}
                  </div>
                ))}
              </div>
            </div>

            <div className="q-card flex flex-col gap-2">
              <h3 className="text-[0.98rem] font-extrabold">Sumber Data &amp; Kredit</h3>
              <ul className="text-[0.82rem] text-[var(--mut)] space-y-1.5 leading-relaxed list-disc pl-4">
                <li>
                  Teks Al-Qur’an: <strong className="text-[var(--ink)]">Tanzil Project</strong>{' '}
                  (tanzil.net), lisensi CC BY 3.0.
                </li>
                <li>
                  Font Mushaf:{' '}
                  <strong className="text-[var(--ink)]">KFGQPC Uthmanic Script HAFS Regular</strong>.
                </li>
                <li>
                  Terjemah &amp; Transliterasi Bahasa Indonesia:{' '}
                  <strong className="text-[var(--ink)]">eQuran.id API</strong>.
                </li>
                <li>
                  Kitab Tafsir Al-Qur’an:{' '}
                  <strong className="text-[var(--ink)]">
                    Tafsir Ibnu Katsir Indonesia (default), Tafsir As-Sa’di, Tafsir Al-Mukhtasar,
                    Tafsir Al-Jalalayn, Tafsir Al-Mishbah (Quraish Shihab), Tafsir Al-Muyassar,
                    &amp; Tafsir Al-Qurtubi
                  </strong>
                  .
                </li>
                <li>
                  Audio Murottal per Ayat: <strong className="text-[var(--ink)]">EveryAyah.com</strong>.
                </li>
              </ul>
            </div>

            <div className="q-card flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <b className="block text-[0.92rem] font-extrabold">Pasang Quran Puzzle</b>
                <span className="text-[0.8rem] text-[var(--mut)]">
                  Akses lebih cepat dari layar utama ponsel atau desktop Anda.
                </span>
              </div>
              <PWAInstallButton showGuideWhenUnavailable />
            </div>
          </section>
        )}
      </div>
    );
  }

  // Menu Utama Profil (Hub)
  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-[1.55rem] font-extrabold">Profil &amp; Pengguna</h2>
        <p className="text-[0.86rem] font-semibold text-[var(--ink)]/75 mt-0.5">
          Kelola akun, pengaturan aplikasi, statistik, pencapaian, proyek, dan daftar pengguna.
        </p>
      </div>

      {/* Ringkasan Akun Terhubung */}
      <div className="q-card flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Avatar avatar={profile.av} />
            <div className="min-w-0">
              <b className="block truncate text-[1rem]">
                {user ? profile.name : 'Mode Tamu (Lokal)'}
              </b>
              <span className="block truncate text-[0.82rem] text-[var(--mut)]">
                {user
                  ? `${user.email || 'Akun Terhubung'} · Tersinkron ke database`
                  : 'Progres hanya tersimpan di browser ini'}
              </span>
            </div>
          </div>

          {user ? (
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto shrink-0">
              <PWAInstallButton compact />
              <button
                type="button"
                onClick={onSignOut}
                className="q-btn ghost flex-1 sm:flex-none"
              >
                <Icon name="logout" />
                Keluar
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto shrink-0">
              <PWAInstallButton compact />
              <button
                type="button"
                onClick={onOpenAuth}
                className="q-btn flex-1 sm:flex-none text-white"
              >
                Masuk / Daftar
              </button>
            </div>
          )}
        </div>

        {user && (
          <div className="pt-3 border-t border-[var(--line)] flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <span className="text-[0.86rem] font-bold leading-snug">
                Tampilkan profil di Daftar Pengguna &amp; Peringkat
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={profile.isPublic}
                aria-label="Tampilkan profil saya di Daftar Pengguna dan Peringkat"
                onClick={() => onUpdateProfile({ isPublic: !profile.isPublic })}
                className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                  profile.isPublic ? 'bg-[#528807]' : 'bg-[var(--line)]'
                }`}
              >
                <span
                  className={`inline-block h-6 w-6 rounded-full bg-white shadow-sm transition-transform ${
                    profile.isPublic ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {hasPasswordProvider && (
              <div>
                <button
                  type="button"
                  onClick={() => setShowPassBox((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-[0.85rem] font-bold text-[var(--p2)] hover:underline"
                >
                  <Icon name="key" />
                  {showPassBox ? 'Tutup ubah kata sandi' : 'Ubah kata sandi'}
                </button>

                {showPassBox && (
                  <form onSubmit={handleChangePassword} className="mt-3 flex flex-col gap-2.5">
                    <input
                      type="password"
                      required
                      placeholder="Kata sandi saat ini"
                      value={curPass}
                      onChange={(e) => setCurPass(e.target.value)}
                      className="q-input"
                    />
                    <input
                      type="password"
                      required
                      minLength={6}
                      placeholder="Kata sandi baru (min. 6 karakter)"
                      value={newPass}
                      onChange={(e) => setNewPass(e.target.value)}
                      className="q-input"
                    />
                    <button type="submit" disabled={passBusy} className="q-btn self-start">
                      {passBusy ? 'Menyimpan...' : 'Simpan kata sandi baru'}
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Menu Navigasi Profil (bukan tab) */}
      <nav aria-label="Menu profil" className="flex flex-col gap-2.5">
        {menuItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              onChangeSection(item.id);
              window.scrollTo(0, 0);
            }}
            className="q-card w-full text-left flex items-center gap-3.5 py-3.5 px-4 hover:border-[var(--p)] active:scale-[0.99] transition-all"
          >
            <span
              className="grid place-items-center w-11 h-11 rounded-2xl text-[1.25rem] shrink-0 text-white shadow-xs"
              style={{
                background: `linear-gradient(135deg, ${item.accent}, color-mix(in srgb, ${item.accent} 70%, #132a3e))`,
              }}
            >
              <Icon name={item.icon} />
            </span>
            <span className="flex-1 min-w-0">
              <b className="block text-[0.96rem] font-extrabold">{item.label}</b>
              <span className="block text-[0.79rem] text-[var(--mut)] truncate mt-0.5">
                {item.desc}
              </span>
            </span>
            <span className="text-[var(--mut)] shrink-0">
              <Icon name="chevronright" />
            </span>
          </button>
        ))}
      </nav>
    </div>
  );
}

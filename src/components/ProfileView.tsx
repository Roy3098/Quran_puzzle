import React, { useEffect, useMemo, useState } from 'react';
import { EmailAuthProvider, reauthenticateWithCredential, updatePassword, type User } from 'firebase/auth';
import type {
  DailyLog,
  MemorizationProject,
  Profile,
  ProgressStore,
  ProjectStatus,
  PublicUserProfile,
  ThemeMode,
} from '../types';
import { QARI } from '../utils/quran';
import { AVS, DEF_PROFILE } from '../utils/storage';
import { Avatar, Icon } from './Icons';

export type ProfileSection = 'settings' | 'projects' | 'directory';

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
  onImportBackup: (data: { st: ProgressStore; P: Profile; log: DailyLog }) => void;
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
  onImportBackup,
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
  const [backupJson, setBackupJson] = useState(() => JSON.stringify({ st, P: profile, log }));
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

  const hasPasswordProvider = Boolean(
    user?.providerData?.some((p) => p.providerId === 'password'),
  );

  useEffect(() => {
    setNameInput(profile.name);
  }, [profile.name]);

  useEffect(() => {
    setBackupJson(JSON.stringify({ st, P: profile, log }));
  }, [st, profile, log]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return directoryUsers;
    return directoryUsers.filter((u) => u.displayName.toLowerCase().includes(q));
  }, [directoryUsers, search]);

  const handleCopyBackup = async () => {
    try {
      await navigator.clipboard.writeText(backupJson);
      onToast('Cadangan disalin ke papan klip');
    } catch {
      onToast('Salin teks dari kotak cadangan');
    }
  };

  const handleImport = () => {
    try {
      const parsed = JSON.parse(backupJson);
      if (
        !parsed ||
        typeof parsed !== 'object' ||
        typeof parsed.st !== 'object' ||
        typeof parsed.log !== 'object'
      ) {
        throw new Error('Format tidak sesuai');
      }
      const nextP: Profile = {
        ...DEF_PROFILE,
        ...(parsed.P || {}),
      };
      if (!AVS.some(([id]) => id === nextP.av)) {
        nextP.av = 'crescent';
      }
      if (!QARI.some(([id]) => id === nextP.rq)) {
        nextP.rq = QARI[0][0];
      }
      onImportBackup({ st: parsed.st, P: nextP, log: parsed.log });
      setConfirmReset(false);
      onToast('Progres dipulihkan');
    } catch {
      onToast('Teks cadangan tidak valid');
    }
  };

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

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-[1.5rem] font-extrabold">Profil & Pengguna</h2>
        <p className="text-[0.86rem] text-[var(--mut)] mt-0.5">
          Kelola akun, pengaturan aplikasi, proyek hafalan pribadi, dan daftar pengguna.
        </p>
      </div>

      {/* Ringkasan Akun Terhubung */}
      <div className="q-card flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3 min-w-0">
            <Avatar avatar={profile.av} />
            <div className="min-w-0">
              <b className="block truncate text-[1rem]">
                {user ? profile.name : 'Mode Tamu (Lokal)'}
              </b>
              <span className="block truncate text-[0.84rem] text-[var(--mut)]">
                {user
                  ? `${user.email || 'Akun Terhubung'} • Tersinkron ke database`
                  : 'Progres hanya tersimpan di browser ini'}
              </span>
            </div>
          </div>

          {user ? (
            <button type="button" onClick={onSignOut} className="q-btn ghost shrink-0">
              <Icon name="logout" />
              Keluar
            </button>
          ) : (
            <button type="button" onClick={onOpenAuth} className="q-btn shrink-0">
              Masuk / Daftar
            </button>
          )}
        </div>

        {user && (
          <div className="pt-2 border-t border-[var(--line)] flex flex-col gap-3">
            <label className="flex items-center justify-between gap-3 cursor-pointer text-[0.88rem] font-bold">
              <span>Tampilkan profil saya di Daftar Pengguna</span>
              <input
                type="checkbox"
                checked={profile.isPublic}
                onChange={(e) => onUpdateProfile({ isPublic: e.target.checked })}
                className="w-5 h-5 accent-[var(--p)]"
              />
            </label>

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

      {/* Tab Gabungan Profil & Pengguna */}
      <div className="q-tabs" role="tablist" aria-label="Bagian profil dan pengguna">
        <button
          type="button"
          role="tab"
          aria-selected={activeSection === 'settings'}
          onClick={() => onChangeSection('settings')}
          className={`q-tab ${activeSection === 'settings' ? 'on' : ''}`}
        >
          <Icon name="user" />
          Pengaturan
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeSection === 'projects'}
          onClick={() => onChangeSection('projects')}
          className={`q-tab ${activeSection === 'projects' ? 'on' : ''}`}
        >
          <Icon name="book" />
          Proyek ({projects.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeSection === 'directory'}
          onClick={() => onChangeSection('directory')}
          className={`q-tab ${activeSection === 'directory' ? 'on' : ''}`}
        >
          <Icon name="users" />
          Daftar Pengguna
        </button>
      </div>

      {/* Section 1: Pengaturan Profil */}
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

          <div className="q-card">
            <h3 className="text-[1.02rem] font-bold mb-1.5">Cadangan progres</h3>
            <p className="text-[0.88rem] text-[var(--mut)] mb-3">
              Salin teks di bawah untuk memindahkan progres secara manual, lalu tempel dan tekan
              Pulihkan.
            </p>
            <textarea
              rows={4}
              value={backupJson}
              onChange={(e) => setBackupJson(e.target.value)}
              className="q-input text-[0.82rem] font-mono"
              aria-label="Data JSON cadangan progres"
            />
            <div className="flex flex-wrap gap-2.5 mt-3">
              <button type="button" className="q-btn ghost" onClick={handleCopyBackup}>
                Salin JSON
              </button>
              <button type="button" className="q-btn" onClick={handleImport}>
                Pulihkan
              </button>
              <button
                type="button"
                className={`q-btn ${confirmReset ? 'danger' : 'ghost'}`}
                onClick={handleResetClick}
              >
                {confirmReset ? 'Tekan lagi untuk menghapus' : 'Hapus semua data'}
              </button>
            </div>
          </div>
        </>
      )}

      {/* Section 2: Proyek Hafalan Saya */}
      {activeSection === 'projects' && (
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-[1.15rem] font-extrabold">Proyek Hafalan Saya</h3>
              <p className="text-[0.84rem] text-[var(--mut)]">
                Rencana hafalan pribadi yang tersimpan di akun Anda.
              </p>
            </div>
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
                                  : 'bg-[color-mix(in_srgb,var(--acc)_20%,transparent)] text-[var(--ink)]'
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

      {/* Section 3: Daftar Data Pengguna Simpel */}
      {activeSection === 'directory' && (
        <section className="flex flex-col gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div>
              <h3 className="text-[1.15rem] font-extrabold">Daftar Pengguna</h3>
              <p className="text-[0.84rem] text-[var(--mut)]">
                Ringkasan simpel pengguna terdaftar yang membagikan progresnya.
              </p>
            </div>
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
                      isMe ? 'border-[var(--p)] bg-[var(--soft)]' : ''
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
    </div>
  );
}

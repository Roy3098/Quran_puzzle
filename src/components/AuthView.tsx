import React, { useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { auth, googleProvider } from '../firebase';
import type { InitialRegistrationPrefs } from '../services/firestoreSync';
import { Icon } from './Icons';

type AuthTab = 'login' | 'register' | 'reset';

interface AuthViewProps {
  unverifiedUser: User | null;
  onSavePendingPrefs: (prefs: InitialRegistrationPrefs) => void;
  onContinueAsGuest?: () => void;
  onToast: (msg: string) => void;
}

function mapFirebaseAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  switch (code) {
    case 'auth/invalid-email':
      return 'Format alamat email tidak valid.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Email atau kata sandi tidak cocok.';
    case 'auth/email-already-in-use':
      return 'Email ini sudah terdaftar. Silakan masuk.';
    case 'auth/weak-password':
      return 'Kata sandi terlalu lemah (minimal 6 karakter).';
    case 'auth/too-many-requests':
      return 'Terlalu banyak percobaan. Coba beberapa saat lagi.';
    case 'auth/popup-closed-by-user':
      return 'Jendela masuk Google ditutup sebelum selesai.';
    case 'auth/popup-blocked':
      return 'Popup masuk Google diblokir oleh browser.';
    case 'auth/operation-not-allowed':
      return 'Login Email/Kata Sandi belum diaktifkan di Firebase Console. Gunakan tombol Masuk dengan Google atau aktifkan Email/Password di Firebase Authentication.';
    case 'auth/network-request-failed':
      return 'Koneksi internet bermasalah. Periksa jaringan Anda.';
    default:
      return err instanceof Error ? err.message : 'Gagal memproses autentikasi.';
  }
}

export function AuthView({
  unverifiedUser,
  onSavePendingPrefs,
  onContinueAsGuest,
  onToast,
}: AuthViewProps) {
  const [tab, setTab] = useState<AuthTab>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [dailyTarget, setDailyTarget] = useState(50);
  const [isPublic, setIsPublic] = useState(true);
  const [showPass, setShowPass] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = window.setTimeout(() => setResendCooldown((c) => c - 1), 1000);
    return () => window.clearTimeout(t);
  }, [resendCooldown]);

  const handleGoogleSignIn = async () => {
    setErrorMsg('');
    setInfoMsg('');
    setBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
      onToast('Berhasil masuk dengan akun Google');
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setErrorMsg('Isi email dan kata sandi terlebih dahulu.');
      return;
    }
    setBusy(true);
    try {
      await signInWithEmailAndPassword(auth, cleanEmail, password);
      onToast('Assalamu’alaikum, selamat datang kembali!');
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    const cleanName = name.trim();
    const cleanEmail = email.trim();

    if (cleanName.length < 2) {
      setErrorMsg('Nama panggilan minimal 2 huruf.');
      return;
    }
    if (!cleanEmail) {
      setErrorMsg('Alamat email wajib diisi.');
      return;
    }
    if (password.length < 6) {
      setErrorMsg('Kata sandi minimal 6 karakter.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('Konfirmasi kata sandi tidak sama.');
      return;
    }

    setBusy(true);
    try {
      onSavePendingPrefs({
        displayName: cleanName.slice(0, 40),
        target: dailyTarget,
        isPublic,
      });
      const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
      await updateProfile(cred.user, { displayName: cleanName.slice(0, 40) });
      await sendEmailVerification(cred.user);
      setResendCooldown(30);
      onToast('Akun dibuat! Cek kotak masuk email Anda untuk verifikasi.');
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setErrorMsg('Masukkan email akun Anda.');
      return;
    }
    setBusy(true);
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      setInfoMsg(
        `Tautan atur ulang kata sandi telah dikirim ke ${cleanEmail}. Periksa folder kotak masuk atau spam.`,
      );
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCheckVerification = async () => {
    if (!unverifiedUser) return;
    setBusy(true);
    setErrorMsg('');
    try {
      await unverifiedUser.reload();
      const refreshed = auth.currentUser;
      if (refreshed?.emailVerified) {
        await refreshed.getIdToken(true);
        onToast('Email berhasil diverifikasi!');
        window.location.reload();
      } else {
        setErrorMsg('Email belum terverifikasi. Klik tautan di email Anda lalu tekan tombol ini lagi.');
      }
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleResendVerification = async () => {
    if (!unverifiedUser || resendCooldown > 0) return;
    setBusy(true);
    setErrorMsg('');
    try {
      await sendEmailVerification(unverifiedUser);
      setResendCooldown(30);
      setInfoMsg('Email verifikasi baru telah dikirim.');
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const passwordStrength =
    password.length >= 10 && /[A-Z]/.test(password) && /\d/.test(password)
      ? { label: 'Kuat', pct: 100, color: 'var(--p)' }
      : password.length >= 6
        ? { label: 'Cukup', pct: 60, color: 'var(--acc)' }
        : password.length > 0
          ? { label: 'Lemah', pct: 28, color: 'var(--pink)' }
          : null;

  if (unverifiedUser) {
    return (
      <div className="min-h-dvh flex items-center justify-center p-4 bg-[var(--bg)]">
        <div className="max-w-md w-full flex flex-col gap-4">
          <div className="q-hero flex-col text-center gap-2 py-7">
            <span className="grid place-items-center w-14 h-14 rounded-2xl bg-white/20 text-[#ffd447] text-[1.7rem]">
              <Icon name="mail" />
            </span>
            <h1 className="text-[1.5rem] font-extrabold">Verifikasi Email Anda</h1>
            <p className="text-[0.9rem] opacity-90">
              Kami telah mengirim tautan verifikasi ke{' '}
              <strong className="font-bold">{unverifiedUser.email}</strong>.
            </p>
          </div>

          <div className="q-card flex flex-col gap-3">
            {errorMsg && (
              <div className="rounded-xl p-3 text-[0.86rem] bg-[color-mix(in_srgb,var(--pink)_14%,transparent)] text-[var(--ink)] font-medium">
                {errorMsg}
              </div>
            )}
            {infoMsg && (
              <div className="rounded-xl p-3 text-[0.86rem] bg-[var(--soft)] text-[var(--p2)] font-medium">
                {infoMsg}
              </div>
            )}

            <p className="text-[0.88rem] text-[var(--mut)]">
              Demi keamanan data hafalan Anda, silakan buka email lalu klik tautan verifikasi
              sebelum mulai menyimpan progres ke database.
            </p>

            <button
              type="button"
              disabled={busy}
              onClick={handleCheckVerification}
              className="q-btn w-full"
            >
              <Icon name="checkc" />
              {busy ? 'Memeriksa...' : 'Saya sudah verifikasi'}
            </button>

            <button
              type="button"
              disabled={busy || resendCooldown > 0}
              onClick={handleResendVerification}
              className="q-btn ghost w-full"
            >
              {resendCooldown > 0
                ? `Kirim ulang dalam ${resendCooldown} dtk`
                : 'Kirim ulang email verifikasi'}
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => signOut(auth)}
              className="text-[0.86rem] font-bold text-[var(--mut)] py-2 hover:text-[var(--ink)]"
            >
              Keluar dan ganti akun
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh flex items-center justify-center p-4">
      <div className="max-w-md w-full flex flex-col gap-4 my-4">
        <div className="q-hero">
          <div className="flex items-center gap-3.5 sm:contents">
            <img
              src="/assets/aistudio/file_00000000ab5c8207baa6ab5aeafbf4b2_69861762.png"
              alt="Logo Quran Puzzle"
              className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-contain bg-[#fbf8ef] p-1 shrink-0 shadow-md"
            />
            <div className="min-w-0 sm:hidden">
              <h1 className="text-[1.42rem] font-extrabold leading-tight">Quran Puzzle</h1>
              <p className="text-[0.8rem] font-bold text-[var(--acc)] mt-0.5">
                Piece by Piece, Verse by Verse.
              </p>
            </div>
          </div>
          <div className="flex-1 min-w-0">
            <h1 className="hidden sm:block text-[1.55rem] font-extrabold leading-tight">
              Quran Puzzle
            </h1>
            <p className="hidden sm:block text-[0.82rem] font-bold text-[var(--acc)] mt-0.5 mb-1">
              Piece by Piece, Verse by Verse.
            </p>
            <p className="text-[0.84rem] sm:text-[0.86rem] opacity-90 m-0 leading-relaxed">
              Simpan progres hafalan mushaf, proyek target, dan statistik per akun Anda.
            </p>
          </div>
        </div>

        <div className="q-card flex flex-col gap-4">
          {tab !== 'reset' && (
            <div className="q-tabs" role="tablist" aria-label="Pilih masuk atau daftar akun">
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'login'}
                onClick={() => {
                  setTab('login');
                  setErrorMsg('');
                  setInfoMsg('');
                }}
                className={`q-tab ${tab === 'login' ? 'on' : ''}`}
              >
                Masuk
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'register'}
                onClick={() => {
                  setTab('register');
                  setErrorMsg('');
                  setInfoMsg('');
                }}
                className={`q-tab ${tab === 'register' ? 'on' : ''}`}
              >
                Daftar Akun
              </button>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl p-3 text-[0.86rem] bg-[color-mix(in_srgb,var(--pink)_14%,transparent)] text-[var(--ink)] font-medium"
            >
              {errorMsg}
            </div>
          )}

          {infoMsg && (
            <div className="rounded-xl p-3 text-[0.86rem] bg-[var(--soft)] text-[var(--p2)] font-medium">
              {infoMsg}
            </div>
          )}

          {tab !== 'reset' && (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={handleGoogleSignIn}
                className="q-btn ghost w-full"
              >
                <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.8-5.4 3.8-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.3 14.6 2.4 12 2.4A9.6 9.6 0 0 0 2.4 12 9.6 9.6 0 0 0 12 21.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-2H12z"
                  />
                </svg>
                {tab === 'login' ? 'Masuk dengan Google' : 'Daftar cepat dengan Google'}
              </button>

              <div className="flex items-center gap-3 text-[0.78rem] text-[var(--mut)] font-semibold">
                <span className="flex-1 h-px bg-[var(--line)]" />
                <span>atau dengan email</span>
                <span className="flex-1 h-px bg-[var(--line)]" />
              </div>
            </>
          )}

          {tab === 'login' && (
            <form className="flex flex-col gap-3" onSubmit={handleLoginSubmit}>
              <label className="flex flex-col gap-1 text-[0.86rem] font-bold">
                Email
                <input
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="nama@email.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="q-input font-normal"
                />
              </label>

              <label className="flex flex-col gap-1 text-[0.86rem] font-bold">
                Kata sandi
                <div className="relative">
                  <input
                    type={showPass ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    placeholder="Masukkan kata sandi"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="q-input font-normal pr-11"
                  />
                  <button
                    type="button"
                    aria-label={showPass ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                    onClick={() => setShowPass((v) => !v)}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 grid place-items-center w-9 h-9 rounded-lg text-[var(--mut)]"
                  >
                    <Icon name={showPass ? 'eyeoff' : 'eye'} />
                  </button>
                </div>
              </label>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setTab('reset');
                    setErrorMsg('');
                    setInfoMsg('');
                  }}
                  className="text-[0.84rem] font-bold text-[var(--p2)] hover:underline"
                >
                  Lupa kata sandi?
                </button>
              </div>

              <button type="submit" disabled={busy} className="q-btn w-full">
                {busy ? 'Memproses...' : 'Masuk'}
              </button>
            </form>
          )}

          {tab === 'register' && (
            <form className="flex flex-col gap-3" onSubmit={handleRegisterSubmit}>
              <label className="flex flex-col gap-1 text-[0.86rem] font-bold">
                Nama panggilan
                <input
                  type="text"
                  required
                  maxLength={40}
                  autoComplete="name"
                  placeholder="Contoh: Ahmad"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="q-input font-normal"
                />
              </label>

              <label className="flex flex-col gap-1 text-[0.86rem] font-bold">
                Email
                <input
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="nama@email.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="q-input font-normal"
                />
              </label>

              <label className="flex flex-col gap-1 text-[0.86rem] font-bold">
                Kata sandi
                <div className="relative">
                  <input
                    type={showPass ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    placeholder="Minimal 6 karakter"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="q-input font-normal pr-11"
                  />
                  <button
                    type="button"
                    aria-label={showPass ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                    onClick={() => setShowPass((v) => !v)}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 grid place-items-center w-9 h-9 rounded-lg text-[var(--mut)]"
                  >
                    <Icon name={showPass ? 'eyeoff' : 'eye'} />
                  </button>
                </div>
                {passwordStrength && (
                  <div className="flex items-center gap-2 mt-1">
                    <div className="flex-1 h-1.5 rounded-full bg-[var(--line)] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${passwordStrength.pct}%`,
                          backgroundColor: passwordStrength.color,
                        }}
                      />
                    </div>
                    <span className="text-[0.74rem] text-[var(--mut)] font-semibold">
                      {passwordStrength.label}
                    </span>
                  </div>
                )}
              </label>

              <label className="flex flex-col gap-1 text-[0.86rem] font-bold">
                Konfirmasi kata sandi
                <input
                  type={showPass ? 'text' : 'password'}
                  required
                  autoComplete="new-password"
                  placeholder="Ulangi kata sandi"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="q-input font-normal"
                />
              </label>

              <div className="flex flex-col gap-1.5">
                <span className="text-[0.86rem] font-bold">Target harian (kata)</span>
                <div className="grid grid-cols-4 gap-1.5">
                  {[20, 50, 100, 200].map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setDailyTarget(t)}
                      className={`q-chip tabular ${dailyTarget === t ? 'on' : ''}`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-center gap-2.5 text-[0.84rem] text-[var(--mut)] pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPublic}
                  onChange={(e) => setIsPublic(e.target.checked)}
                  className="w-4 h-4 accent-[var(--p)]"
                />
                Tampilkan nama dan progres saya di halaman Daftar Pengguna
              </label>

              <button type="submit" disabled={busy} className="q-btn w-full mt-1">
                {busy ? 'Mendaftarkan...' : 'Buat Akun'}
              </button>
            </form>
          )}

          {tab === 'reset' && (
            <form className="flex flex-col gap-3" onSubmit={handleResetSubmit}>
              <div>
                <h2 className="text-[1.2rem] font-extrabold">Atur ulang kata sandi</h2>
                <p className="text-[0.85rem] text-[var(--mut)] mt-0.5">
                  Masukkan email akun Anda untuk menerima tautan reset kata sandi.
                </p>
              </div>
              <label className="flex flex-col gap-1 text-[0.86rem] font-bold">
                Email
                <input
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="nama@email.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="q-input font-normal"
                />
              </label>
              <button type="submit" disabled={busy} className="q-btn w-full">
                {busy ? 'Mengirim...' : 'Kirim Tautan Reset'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('login');
                  setErrorMsg('');
                  setInfoMsg('');
                }}
                className="q-btn ghost w-full"
              >
                Kembali ke Masuk
              </button>
            </form>
          )}
        </div>

        {onContinueAsGuest && (
          <button
            type="button"
            onClick={onContinueAsGuest}
            className="text-center text-[0.85rem] font-bold text-[var(--mut)] hover:text-[var(--ink)] py-2"
          >
            Lanjutkan tanpa akun (tersimpan lokal di perangkat ini)
          </button>
        )}
      </div>
    </div>
  );
}

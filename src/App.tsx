import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AuthView } from './components/AuthView';
import { AwardsView } from './components/AwardsView';
import { GameView } from './components/GameView';
import { HomeView } from './components/HomeView';
import { Avatar, Icon } from './components/Icons';
import { LearnView } from './components/LearnView';
import { LevelsView } from './components/LevelsView';
import { ProfileView, type ProfileSection } from './components/ProfileView';
import { StatsView } from './components/StatsView';
import { auth } from './firebase';
import {
  createMemorizationProject,
  deleteMemorizationProject,
  ensureUserAccount,
  resetUserCloudProgress,
  subscribeDailyLogs,
  subscribeProjects,
  subscribePublicDirectory,
  subscribeUserAccount,
  syncDailyLogToCloud,
  syncUserStateToCloud,
  updateMemorizationProject,
  type InitialRegistrationPrefs,
} from './services/firestoreSync';
import type {
  BrowseMode,
  DailyLog,
  IconName,
  LevelsContext,
  MemorizationProject,
  NavTab,
  Profile,
  ProgressStore,
  PublicUserProfile,
} from './types';
import { QARI } from './utils/quran';
import {
  AVS,
  BADGES,
  DEF_PROFILE,
  applyTheme,
  calcStreak,
  computeBadgeCtx,
  dk,
  levelOf,
  loadLS,
  playTone,
  saveAll,
  totalXp,
  zeroDay,
} from './utils/storage';

const NAV_ITEMS: { id: NavTab; label: string; icon: IconName }[] = [
  { id: 'home', label: 'Beranda', icon: 'home' },
  { id: 'learn', label: 'Belajar', icon: 'book' },
  { id: 'stats', label: 'Statistik', icon: 'chart' },
  { id: 'awards', label: 'Pencapaian', icon: 'award' },
  { id: 'profile', label: 'Profil', icon: 'user' },
];

export default function App() {
  const [st, setSt] = useState<ProgressStore>(() => loadLS<ProgressStore>('sa3', {}));
  const [profile, setProfile] = useState<Profile>(() => {
    const raw = loadLS<Partial<Profile>>('sa4p', {});
    const merged: Profile = { ...DEF_PROFILE, ...raw };
    if (!AVS.some(([id]) => id === merged.av)) merged.av = 'crescent';
    if (!QARI.some(([id]) => id === merged.rq)) merged.rq = QARI[0][0];
    return merged;
  });
  const [log, setLog] = useState<DailyLog>(() => loadLS<DailyLog>('sa4l', {}));

  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [cloudReady, setCloudReady] = useState(false);
  const [guestMode, setGuestMode] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const pendingRegPrefsRef = useRef<InitialRegistrationPrefs | null>(null);

  const [projects, setProjects] = useState<MemorizationProject[]>([]);
  const [directoryUsers, setDirectoryUsers] = useState<PublicUserProfile[]>([]);

  const [tab, setTab] = useState<NavTab>('home');
  const [profileSection, setProfileSection] = useState<ProfileSection>('settings');
  const [levelsCtx, setLevelsCtx] = useState<LevelsContext | null>(null);
  const [filterJuz, setFilterJuz] = useState(0);
  const [filterSurah, setFilterSurah] = useState(0);
  const [activeGame, setActiveGame] = useState<{
    page: number;
    readMode: boolean;
    returnTo: 'home' | 'learn' | 'levels' | 'profile';
  } | null>(null);

  const [toastMsg, setToastMsg] = useState('');
  const [toastVisible, setToastVisible] = useState(false);
  const toastTimerRef = useRef<number | null>(null);

  const stRef = useRef(st);
  const logRef = useRef(log);
  const profileRef = useRef(profile);
  stRef.current = st;
  logRef.current = log;
  profileRef.current = profile;

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setToastVisible(true);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastVisible(false);
    }, 3000);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    applyTheme(profile.theme, profile.fs);
  }, [profile.theme, profile.fs]);

  useEffect(() => {
    saveAll(st, profile, log);
  }, [st, profile, log]);

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(
      auth,
      (user) => {
        setAuthUser(user);
        setAuthReady(true);
        if (user) {
          setShowAuthModal(false);
          setGuestMode(false);
        } else {
          setCloudReady(false);
          setProjects([]);
          setDirectoryUsers([]);
        }
      },
      (err) => {
        console.error('Auth listener error:', err);
        setAuthReady(true);
      },
    );
    return () => unsub();
  }, []);

  const isVerifiedSignedIn = Boolean(authUser && authUser.emailVerified);

  // Initialize user Firestore account & attach real-time listeners once verified & signed in
  useEffect(() => {
    if (!authReady || !authUser || !authUser.emailVerified) return;

    let cancelled = false;
    let unsubAccount: (() => void) | undefined;
    let unsubLogs: (() => void) | undefined;
    let unsubProjects: (() => void) | undefined;
    let unsubDirectory: (() => void) | undefined;

    (async () => {
      await ensureUserAccount(authUser, pendingRegPrefsRef.current, {
        st: stRef.current,
        profile: profileRef.current,
        log: logRef.current,
      });
      pendingRegPrefsRef.current = null;
      if (cancelled) return;

      unsubAccount = subscribeUserAccount(authUser.uid, ({ profile: nextP, st: nextSt }) => {
        profileRef.current = nextP;
        stRef.current = nextSt;
        setProfile(nextP);
        setSt(nextSt);
        setCloudReady(true);
      });

      unsubLogs = subscribeDailyLogs(authUser.uid, (nextLog) => {
        logRef.current = nextLog;
        setLog(nextLog);
      });

      unsubProjects = subscribeProjects(authUser.uid, (nextProjects) => {
        setProjects(nextProjects);
      });

      unsubDirectory = subscribePublicDirectory((nextUsers) => {
        setDirectoryUsers(nextUsers);
      });
    })();

    return () => {
      cancelled = true;
      unsubAccount?.();
      unsubLogs?.();
      unsubProjects?.();
      unsubDirectory?.();
    };
  }, [authReady, authUser]);

  const syncStateIfSignedIn = useCallback(
    (nextP: Profile, nextSt: ProgressStore, nextLog: DailyLog) => {
      if (authUser && authUser.emailVerified && cloudReady) {
        void syncUserStateToCloud(authUser.uid, nextP, nextSt, nextLog);
      }
    },
    [authUser, cloudReady],
  );

  const browseMode: BrowseMode =
    st.mode === 'juz' || st.mode === 'surah' || st.mode === 'page' ? st.mode : 'juz';
  const learnRead = Boolean(st.rd);

  const handleNavigate = (nextTab: NavTab, section?: ProfileSection) => {
    setTab(nextTab);
    if (nextTab === 'profile' && section) {
      setProfileSection(section);
    }
    setLevelsCtx(null);
    window.scrollTo(0, 0);
  };

  const handlePlayPage = (
    page: number,
    read: boolean,
    returnTo: 'home' | 'learn' | 'levels' | 'profile',
  ) => {
    setActiveGame({ page, readMode: read, returnTo });
  };

  const handleRecordProgress = useCallback(
    (delta: { w?: number; c?: number; x?: number; s?: number; p?: number; t?: number }) => {
      const key = dk(new Date());
      const currentDay = logRef.current[key] || zeroDay();
      const nextDay = { ...currentDay };
      (Object.keys(delta) as (keyof typeof delta)[]).forEach((field) => {
        const val = delta[field] || 0;
        nextDay[field] = (nextDay[field] || 0) + val;
      });
      const hitTarget = Boolean(
        delta.w &&
          currentDay.w < profileRef.current.target &&
          nextDay.w === profileRef.current.target,
      );

      const updatedLog = { ...logRef.current, [key]: nextDay };
      logRef.current = updatedLog;
      setLog(updatedLog);

      if (authUser && authUser.emailVerified && cloudReady) {
        void syncDailyLogToCloud(authUser.uid, key, nextDay);
        if (delta.s) {
          void syncUserStateToCloud(authUser.uid, profileRef.current, stRef.current, updatedLog);
        }
      }

      return hitTarget ? nextDay.w : 0;
    },
    [authUser, cloudReady],
  );

  const handleFinishPage = useCallback(
    (page: number, perfect: boolean) => {
      const key = dk(new Date());
      const nextSt: ProgressStore = { ...stRef.current, [page]: 1 };
      const prevDay = logRef.current[key] || zeroDay();
      const nextDay = {
        ...prevDay,
        p: (prevDay.p || 0) + 1,
        s: (prevDay.s || 0) + 50,
      };
      const nextLog: DailyLog = {
        ...logRef.current,
        [key]: nextDay,
      };
      const nextProfile: Profile = {
        ...profileRef.current,
        perfect: profileRef.current.perfect + (perfect ? 1 : 0),
      };

      const ctx = computeBadgeCtx(nextSt, nextProfile, nextLog);
      const newlyUnlocked = BADGES.filter(
        (b) => b.check(ctx) && !nextProfile.badges.includes(b.name),
      );
      if (newlyUnlocked.length > 0) {
        nextProfile.badges = [...nextProfile.badges, ...newlyUnlocked.map((b) => b.name)];
      }

      stRef.current = nextSt;
      logRef.current = nextLog;
      profileRef.current = nextProfile;

      setSt(nextSt);
      setLog(nextLog);
      setProfile(nextProfile);

      if (authUser && authUser.emailVerified && cloudReady) {
        void syncDailyLogToCloud(authUser.uid, key, nextDay);
        void syncUserStateToCloud(authUser.uid, nextProfile, nextSt, nextLog);
      }

      newlyUnlocked.forEach((b, i) => {
        window.setTimeout(() => showToast(`Pencapaian baru: ${b.name}`), 600 + i * 3200);
      });
    },
    [authUser, cloudReady, showToast],
  );

  const handleSaveLastPage = useCallback(
    (page: number) => {
      if (profileRef.current.last === page) return;
      const nextProfile = { ...profileRef.current, last: page };
      profileRef.current = nextProfile;
      setProfile(nextProfile);
      syncStateIfSignedIn(nextProfile, stRef.current, logRef.current);
    },
    [syncStateIfSignedIn],
  );

  const handleUpdateProfile = (patch: Partial<Profile>) => {
    const nextProfile = { ...profileRef.current, ...patch };
    profileRef.current = nextProfile;
    setProfile(nextProfile);
    syncStateIfSignedIn(nextProfile, stRef.current, logRef.current);
  };

  const handleUpdateSt = (updater: (prev: ProgressStore) => ProgressStore) => {
    const nextSt = updater(stRef.current);
    stRef.current = nextSt;
    setSt(nextSt);
    syncStateIfSignedIn(profileRef.current, nextSt, logRef.current);
  };

  const handleImportBackup = async (data: {
    st: ProgressStore;
    P: Profile;
    log: DailyLog;
  }) => {
    stRef.current = data.st;
    profileRef.current = data.P;
    logRef.current = data.log;
    setSt(data.st);
    setProfile(data.P);
    setLog(data.log);

    if (authUser && authUser.emailVerified && cloudReady) {
      await syncUserStateToCloud(authUser.uid, data.P, data.st, data.log);
      const entries = Object.entries(data.log).filter(([k]) => /^\d{4}-\d{2}-\d{2}$/.test(k));
      for (const [k, entry] of entries) {
        await syncDailyLogToCloud(authUser.uid, k, entry);
      }
    }
  };

  const handleResetAll = async () => {
    const freshProfile: Profile = {
      ...DEF_PROFILE,
      name: authUser?.displayName || DEF_PROFILE.name,
    };
    stRef.current = {};
    logRef.current = {};
    profileRef.current = freshProfile;
    setSt({});
    setLog({});
    setProfile(freshProfile);

    if (authUser && authUser.emailVerified && cloudReady) {
      await resetUserCloudProgress(authUser.uid, freshProfile);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setGuestMode(false);
    setShowAuthModal(false);
    setTab('home');
    showToast('Anda telah keluar dari akun');
  };

  if (!authReady) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-[var(--bg)] text-[var(--mut)] font-bold">
        Memuat Quran Puzzle...
      </div>
    );
  }

  // Show verification screen whenever signed in with unverified email
  if (authUser && !authUser.emailVerified) {
    return (
      <>
        <AuthView
          unverifiedUser={authUser}
          onSavePendingPrefs={(prefs) => {
            pendingRegPrefsRef.current = prefs;
            try {
              localStorage.setItem('myquran_pending_reg', JSON.stringify(prefs));
            } catch {
              // Ignore storage errors
            }
          }}
          onToast={showToast}
        />
        <div
          role="status"
          aria-live="polite"
          className={`fixed left-1/2 bottom-[90px] -translate-x-1/2 bg-[var(--ink)] text-[var(--bg)] px-4 py-2.5 rounded-full text-[0.88rem] font-semibold max-w-[90vw] text-center z-50 pointer-events-none transition-all duration-300 ${
            toastVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-5'
          }`}
        >
          {toastMsg}
        </div>
      </>
    );
  }

  // Show dedicated login & registration page if signed out and not explicitly browsing as guest
  if ((!authUser && !guestMode) || showAuthModal) {
    return (
      <>
        <AuthView
          unverifiedUser={null}
          onSavePendingPrefs={(prefs) => {
            pendingRegPrefsRef.current = prefs;
            try {
              localStorage.setItem('myquran_pending_reg', JSON.stringify(prefs));
            } catch {
              // Ignore storage errors
            }
          }}
          onContinueAsGuest={() => {
            setGuestMode(true);
            setShowAuthModal(false);
          }}
          onToast={showToast}
        />
        <div
          role="status"
          aria-live="polite"
          className={`fixed left-1/2 bottom-[90px] -translate-x-1/2 bg-[var(--ink)] text-[var(--bg)] px-4 py-2.5 rounded-full text-[0.88rem] font-semibold max-w-[90vw] text-center z-50 pointer-events-none transition-all duration-300 ${
            toastVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-5'
          }`}
        >
          {toastMsg}
        </div>
      </>
    );
  }

  const streak = calcStreak(log);
  const lvl = levelOf(totalXp(log));
  const activeNavTab: NavTab = levelsCtx ? 'learn' : tab;

  return (
    <>
      {!activeGame ? (
        <div className="app-shell">
          <aside className="app-nav" aria-label="Navigasi utama">
            <div className="brand-lockup sidebar-brand">
              <img
                src="/assets/aistudio/file_00000000ab5c8207baa6ab5aeafbf4b2_69861762.png"
                alt="Logo Quran Puzzle"
                className="w-10 h-10 rounded-xl object-contain bg-[#fbf8ef] p-0.5 shrink-0 border border-[var(--line)]"
              />
              <span>Quran Puzzle</span>
            </div>

            {NAV_ITEMS.map((item) => {
              const active = activeNavTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigate(item.id)}
                  className={`nav-btn ${active ? 'on' : ''}`}
                  aria-current={active ? 'page' : undefined}
                >
                  <span className="nav-btn-icon">
                    <Icon name={item.icon} />
                  </span>
                  <span>{item.label}</span>
                </button>
              );
            })}

            {!isVerifiedSignedIn && (
              <button
                type="button"
                onClick={() => setShowAuthModal(true)}
                className="hidden min-[900px]:flex items-center justify-center gap-2 mt-2 q-btn w-full py-2.5 text-[0.9rem]"
              >
                <Icon name="user" />
                Masuk / Daftar
              </button>
            )}

            <button
              type="button"
              onClick={() => handleNavigate('profile')}
              className="sidebar-profile"
            >
              <Avatar avatar={profile.av} />
              <div className="min-w-0">
                <b className="block truncate text-[0.95rem]">{profile.name}</b>
                <small className="block text-[0.78rem] text-[var(--mut)] tabular">
                  Level {lvl} {isVerifiedSignedIn ? '• Cloud' : '• Lokal'}
                </small>
              </div>
            </button>
          </aside>

          <div>
            <header className="mobile-topbar">
              <div className="brand-lockup">
                <img
                  src="/assets/aistudio/file_00000000ab5c8207baa6ab5aeafbf4b2_69861762.png"
                  alt="Logo Quran Puzzle"
                  className="w-9 h-9 rounded-xl object-contain bg-[#fbf8ef] p-0.5 shrink-0 border border-[var(--line)]"
                />
                <span>Quran Puzzle</span>
              </div>
              <div className="flex items-center gap-2">
                {!isVerifiedSignedIn && (
                  <button
                    type="button"
                    onClick={() => setShowAuthModal(true)}
                    className="inline-flex items-center gap-1 bg-[var(--p)] text-white rounded-xl px-3 py-1.5 text-[0.8rem] font-extrabold min-h-[38px]"
                  >
                    Masuk
                  </button>
                )}
                <span
                  className="inline-flex items-center gap-1.5 bg-[var(--card)] border border-[var(--line)] rounded-xl px-2.5 py-1.5 text-[0.85rem] font-bold text-[#e2603f] tabular"
                  aria-label={`${streak} hari beruntun`}
                >
                  <Icon name="flame" />
                  {streak}
                </span>
                <button
                  type="button"
                  onClick={() => handleNavigate('profile')}
                  className="inline-flex items-center gap-1.5 bg-[var(--card)] border border-[var(--line)] rounded-xl pl-1.5 pr-3 py-1 text-[0.85rem] font-bold min-h-[38px]"
                >
                  <Avatar avatar={profile.av} size="sm" />
                  <span className="max-w-[96px] truncate">{profile.name}</span>
                </button>
              </div>
            </header>

            <main className="app-main">
              {tab === 'home' && !levelsCtx && (
                <HomeView
                  st={st}
                  profile={profile}
                  log={log}
                  projectsCount={projects.length}
                  onStartPage={(p) => handlePlayPage(p, false, 'home')}
                  onOpenProjects={() => handleNavigate('profile', 'projects')}
                />
              )}

              {tab === 'learn' && !levelsCtx && (
                <LearnView
                  st={st}
                  learnRead={learnRead}
                  mode={browseMode}
                  filterJuz={filterJuz}
                  filterSurah={filterSurah}
                  onChangeLearnRead={(rd) => handleUpdateSt((prev) => ({ ...prev, rd }))}
                  onChangeMode={(mode) => handleUpdateSt((prev) => ({ ...prev, mode }))}
                  onChangeFilterJuz={setFilterJuz}
                  onChangeFilterSurah={setFilterSurah}
                  onOpenLevels={(ctx) => {
                    setLevelsCtx(ctx);
                    window.scrollTo(0, 0);
                  }}
                  onPlayPage={handlePlayPage}
                  onToast={showToast}
                />
              )}

              {levelsCtx && (
                <LevelsView
                  st={st}
                  ctx={levelsCtx}
                  learnRead={learnRead}
                  onBack={() => {
                    setLevelsCtx(null);
                    setTab('learn');
                    window.scrollTo(0, 0);
                  }}
                  onPlayPage={(p, rd, origin) => handlePlayPage(p, rd, origin)}
                />
              )}

              {tab === 'stats' && !levelsCtx && <StatsView st={st} profile={profile} log={log} />}

              {tab === 'awards' && !levelsCtx && <AwardsView st={st} profile={profile} log={log} />}

              {tab === 'profile' && !levelsCtx && (
                <ProfileView
                  user={authUser}
                  isAuthenticated={isVerifiedSignedIn}
                  st={st}
                  profile={profile}
                  log={log}
                  directoryUsers={directoryUsers}
                  projects={projects}
                  activeSection={profileSection}
                  onChangeSection={setProfileSection}
                  onUpdateProfile={handleUpdateProfile}
                  onImportBackup={handleImportBackup}
                  onResetAll={handleResetAll}
                  onCreateProject={async (input) => {
                    if (!authUser) return;
                    await createMemorizationProject(authUser.uid, input);
                  }}
                  onUpdateProject={async (projectId, input) => {
                    if (!authUser) return;
                    await updateMemorizationProject(authUser.uid, projectId, input);
                  }}
                  onDeleteProject={async (projectId) => {
                    if (!authUser) return;
                    await deleteMemorizationProject(authUser.uid, projectId);
                  }}
                  onOpenPage={(p) => handlePlayPage(p, learnRead, 'profile')}
                  onSignOut={handleSignOut}
                  onOpenAuth={() => setShowAuthModal(true)}
                  onToast={showToast}
                />
              )}
            </main>
          </div>
        </div>
      ) : (
        <GameView
          initialPage={activeGame.page}
          readMode={activeGame.readMode}
          qari={profile.rq}
          fontScale={profile.fs}
          soundEnabled={profile.sound}
          onChangeQari={(rq) => handleUpdateProfile({ rq })}
          onRecordProgress={handleRecordProgress}
          onFinishPage={handleFinishPage}
          onSaveLastPage={handleSaveLastPage}
          onPlayTone={(freq, dur) => playTone(profile.sound, freq, dur)}
          onToast={showToast}
          onExit={() => {
            const ret = activeGame.returnTo;
            setActiveGame(null);
            if (ret === 'home') {
              setTab('home');
              setLevelsCtx(null);
            } else if (ret === 'profile') {
              setTab('profile');
              setLevelsCtx(null);
            } else if (ret === 'learn') {
              setTab('learn');
              setLevelsCtx(null);
            } else {
              setTab('learn');
            }
            window.scrollTo(0, 0);
          }}
        />
      )}

      <div
        role="status"
        aria-live="polite"
        className={`fixed left-1/2 bottom-[90px] -translate-x-1/2 bg-[var(--ink)] text-[var(--bg)] px-4 py-2.5 rounded-full text-[0.88rem] font-semibold max-w-[90vw] text-center z-50 pointer-events-none transition-all duration-300 ${
          toastVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-5'
        }`}
      >
        {toastMsg}
      </div>
    </>
  );
}

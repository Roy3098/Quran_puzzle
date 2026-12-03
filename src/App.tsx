import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AuthView } from './components/AuthView';
import { CompeteView } from './components/CompeteView';
import { GameView } from './components/GameView';
import { HomeView } from './components/HomeView';
import { Avatar, Icon } from './components/Icons';
import { LearnView } from './components/LearnView';
import { LevelsView } from './components/LevelsView';
import { MiniGamesView } from './components/MiniGamesView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { ProfileView, type ProfileSection } from './components/ProfileView';
import { auth } from './firebase';
import {
  createMemorizationProject,
  deleteMemorizationProject,
  ensureUserAccount,
  removeFriendRequest,
  resetUserCloudProgress,
  respondFriendRequest,
  sendFriendRequest,
  subscribeDailyLogs,
  subscribeFriendRequests,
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
  FriendRequest,
  IconName,
  LearnMode,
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
  { id: 'quran', label: 'My Quran', icon: 'quran' },
  { id: 'games', label: 'Mini Game', icon: 'gamepad' },
  { id: 'compete', label: 'Kompetisi', icon: 'trophy' },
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
  const [friendRequests, setFriendRequests] = useState<FriendRequest[]>([]);

  const [tab, setTab] = useState<NavTab>('home');
  const [profileSection, setProfileSection] = useState<ProfileSection>('menu');
  const [levelsCtx, setLevelsCtx] = useState<LevelsContext | null>(null);
  const [filterJuz, setFilterJuz] = useState(0);
  const [filterSurah, setFilterSurah] = useState(0);
  const [learnMode, setLearnMode] = useState<LearnMode>(() => {
    const saved = loadLS<string>('sa4_lm', '');
    if (saved === 'test' || saved === 'read' || saved === 'memorize') return saved;
    return st.rd ? 'read' : 'test';
  });
  const [activeGame, setActiveGame] = useState<{
    page: number;
    learnMode: LearnMode;
    returnTo: 'home' | 'quran' | 'levels' | 'profile';
    startSurah?: number;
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
          setFriendRequests([]);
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
    let unsubFriends: (() => void) | undefined;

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
        setLearnMode((prev) => {
          if (!nextSt.rd) return 'test';
          return prev === 'memorize' ? 'memorize' : 'read';
        });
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

      unsubFriends = subscribeFriendRequests(authUser.uid, (nextReqs) => {
        setFriendRequests(nextReqs);
      });
    })();

    return () => {
      cancelled = true;
      unsubAccount?.();
      unsubLogs?.();
      unsubProjects?.();
      unsubDirectory?.();
      unsubFriends?.();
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

  const handleChangeLearnMode = (mode: LearnMode) => {
    setLearnMode(mode);
    try {
      localStorage.setItem('sa4_lm', JSON.stringify(mode));
    } catch {
      // Ignore storage errors
    }
    handleUpdateSt((prev) => ({ ...prev, rd: mode !== 'test' }));
  };

  const handleNavigate = (nextTab: NavTab, section?: ProfileSection) => {
    setTab(nextTab);
    if (nextTab === 'profile') {
      setProfileSection(section ?? 'menu');
    }
    setLevelsCtx(null);
    window.scrollTo(0, 0);
  };

  const handlePlayPage = (
    page: number,
    lm: LearnMode,
    returnTo: 'home' | 'quran' | 'levels' | 'profile',
    startSurah?: number,
  ) => {
    setActiveGame({ page, learnMode: lm, returnTo, startSurah });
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
    setProfileSection('menu');
    showToast('Anda telah keluar dari akun');
  };

  if (!authReady) {
    return (
      <div className="min-h-dvh flex items-center justify-center text-[var(--ink)] font-extrabold">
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
  const activeNavTab: NavTab = levelsCtx ? 'quran' : tab;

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
                  data-nav={item.id}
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

            <div className="hidden min-[900px]:flex flex-col gap-2 mt-2">
              <PWAInstallButton compact fullWidth />
              {!isVerifiedSignedIn && (
                <button
                  type="button"
                  onClick={() => setShowAuthModal(true)}
                  className="q-btn w-full py-2.5 text-[0.9rem] text-white"
                >
                  <Icon name="user" />
                  Masuk / Daftar
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => handleNavigate('profile', 'menu')}
              className="sidebar-profile"
            >
              <Avatar avatar={profile.av} />
              <div className="min-w-0">
                <b className="block truncate text-[0.95rem]">{profile.name}</b>
                <small className="block text-[0.78rem] text-[var(--mut)] tabular">
                  Level {lvl} {isVerifiedSignedIn ? '· Cloud' : '· Lokal'}
                </small>
              </div>
            </button>
          </aside>

          <div>
            <header className="mobile-topbar">
              <div className="brand-lockup min-w-0">
                <img
                  src="/assets/aistudio/file_00000000ab5c8207baa6ab5aeafbf4b2_69861762.png"
                  alt="Logo Quran Puzzle"
                  className="w-8 h-8 rounded-xl object-contain bg-[#fbf8ef] p-0.5 shrink-0 border border-[var(--line)]"
                />
                <span className="truncate text-[0.98rem]">Quran Puzzle</span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <PWAInstallButton compact />
                {!isVerifiedSignedIn && (
                  <button
                    type="button"
                    onClick={() => setShowAuthModal(true)}
                    className="btn-green inline-flex items-center gap-1 border-b-[3px] text-white rounded-xl px-2.5 py-1.5 text-[0.76rem] font-extrabold min-h-[36px] active:translate-y-[2px] transition-transform"
                  >
                    Masuk
                  </button>
                )}
                <span
                  className="inline-flex items-center gap-1 bg-[#fff4ed] dark:bg-[#2a1d19] border border-[#ffd8bf] dark:border-[#ff7a00]/35 rounded-xl px-2.5 py-1 text-[0.82rem] font-extrabold text-[#ea580c] dark:text-[#ff9248] tabular min-h-[36px] shadow-[0_2px_0_rgba(19,42,62,0.08)]"
                  aria-label={`${streak} hari beruntun`}
                >
                  <Icon name="flame" />
                  {streak}
                </span>
                <button
                  type="button"
                  onClick={() => handleNavigate('profile', 'menu')}
                  className="inline-flex items-center gap-1.5 bg-[var(--card)] border border-[var(--line)] rounded-xl pl-1.5 pr-2.5 py-1 text-[0.82rem] font-bold min-h-[36px] shadow-[0_2px_0_rgba(19,42,62,0.08)] active:scale-[0.97] transition-transform"
                >
                  <Avatar avatar={profile.av} size="sm" />
                  <span className="max-w-[78px] truncate">{profile.name}</span>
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
                  onStartPage={(p) => handlePlayPage(p, 'test', 'home')}
                  onOpenProjects={() => handleNavigate('profile', 'projects')}
                />
              )}

              {tab === 'quran' && !levelsCtx && (
                <LearnView
                  st={st}
                  learnMode={learnMode}
                  mode={browseMode}
                  filterJuz={filterJuz}
                  filterSurah={filterSurah}
                  onChangeLearnMode={handleChangeLearnMode}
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
                  learnMode={learnMode}
                  onBack={() => {
                    setLevelsCtx(null);
                    setTab('quran');
                    window.scrollTo(0, 0);
                  }}
                  onPlayPage={(p, lm, origin) => handlePlayPage(p, lm, origin)}
                />
              )}

              {tab === 'games' && !levelsCtx && (
                <MiniGamesView
                  st={st}
                  projects={projects}
                  qari={profile.rq}
                  bestMiniGameScore={profile.miniGameScore || 0}
                  onRecordAnswer={(correct, starsEarned) => {
                    handleRecordProgress(correct ? { c: 1, s: starsEarned } : { x: 1 });
                  }}
                  onFinishGame={(roundScore) => {
                    if (roundScore > 0) {
                      handleUpdateProfile({
                        miniGameScore: (profileRef.current.miniGameScore || 0) + roundScore,
                      });
                    }
                  }}
                  onPlayTone={(freq, dur) => playTone(profile.sound, freq, dur)}
                  onGoLearn={() => handleNavigate('quran')}
                  onToast={showToast}
                />
              )}

              {tab === 'compete' && !levelsCtx && (
                <CompeteView
                  isAuthenticated={isVerifiedSignedIn}
                  currentUid={authUser?.uid || null}
                  directoryUsers={directoryUsers}
                  friendRequests={friendRequests}
                  onSendFriendRequest={async (toUser) => {
                    if (!authUser) return;
                    await sendFriendRequest(
                      {
                        uid: authUser.uid,
                        name: profileRef.current.name,
                        avatar: profileRef.current.av,
                      },
                      {
                        uid: toUser.uid,
                        name: toUser.displayName,
                        avatar: toUser.avatar,
                      },
                    );
                  }}
                  onRespondFriendRequest={async (requestId, status) => {
                    await respondFriendRequest(requestId, status);
                  }}
                  onRemoveFriend={async (requestId) => {
                    await removeFriendRequest(requestId);
                  }}
                  onPlayMiniGame={() => handleNavigate('games')}
                  onOpenAuth={() => setShowAuthModal(true)}
                  onToast={showToast}
                />
              )}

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
                  onOpenPage={(p) => handlePlayPage(p, learnMode, 'profile')}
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
          initialSurah={activeGame.startSurah}
          learnMode={activeGame.learnMode}
          qari={profile.rq}
          fontScale={profile.fs}
          soundEnabled={profile.sound}
          onToggleSound={() => handleUpdateProfile({ sound: !profileRef.current.sound })}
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
            } else if (ret === 'quran') {
              setTab('quran');
              setLevelsCtx(null);
            } else {
              setTab('quran');
            }
            window.scrollTo(0, 0);
          }}
        />
      )}

      <OfflineIndicator />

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

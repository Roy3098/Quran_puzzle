import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from '../firebase';
import type {
  AvatarId,
  BrowseMode,
  DailyEntry,
  DailyLog,
  FriendRequest,
  FriendRequestStatus,
  MemorizationProject,
  Profile,
  ProgressStore,
  ProjectStatus,
  PublicUserProfile,
  ThemeMode,
} from '../types';
import { QARI, rng } from '../utils/quran';
import { OperationType, handleFirestoreError } from '../utils/firestoreErrors';
import { AVS, DEF_PROFILE, levelOf, pagesDone, totalXp } from '../utils/storage';

const VALID_AVATARS = new Set<AvatarId>(AVS.map(([id]) => id));
const VALID_TARGETS = new Set([20, 50, 100, 200]);
const VALID_THEMES = new Set<ThemeMode>(['auto', 'light', 'dark']);
const VALID_STATUS = new Set<ProjectStatus>(['aktif', 'jeda', 'selesai']);
const VALID_FR_STATUS = new Set<FriendRequestStatus>(['pending', 'accepted', 'declined']);

export function sanitizeDisplayName(raw: string | null | undefined): string {
  const cleaned = (raw || '').trim().slice(0, 40);
  return cleaned.length >= 1 ? cleaned : 'Sahabat';
}

export function sanitizeAvatar(raw: unknown): AvatarId {
  return typeof raw === 'string' && VALID_AVATARS.has(raw as AvatarId)
    ? (raw as AvatarId)
    : 'crescent';
}

export function sanitizeTarget(raw: unknown): number {
  const num = Number(raw);
  return VALID_TARGETS.has(num) ? num : 50;
}

export function sanitizeTheme(raw: unknown): ThemeMode {
  return typeof raw === 'string' && VALID_THEMES.has(raw as ThemeMode)
    ? (raw as ThemeMode)
    : 'auto';
}

export function sanitizeFontScale(raw: unknown): number {
  const num = Number(raw);
  if (!Number.isFinite(num)) return 1;
  return Math.min(1.3, Math.max(0.85, Math.round(num * 100) / 100));
}

export function sanitizeQari(raw: unknown): string {
  return typeof raw === 'string' && QARI.some(([id]) => id === raw) ? raw : QARI[0][0];
}

export function sanitizeBrowseMode(raw: unknown): BrowseMode {
  return raw === 'surah' || raw === 'page' ? raw : 'juz';
}

export function extractCompletedPages(st: ProgressStore): number[] {
  return rng(1, 604).filter((p) => Boolean(st[p]));
}

export function buildProgressStoreFromCloud(
  completedPages: number[],
  browseMode: unknown,
  learnRead: boolean,
): ProgressStore {
  const next: ProgressStore = {
    mode: sanitizeBrowseMode(browseMode),
    rd: Boolean(learnRead),
  };
  completedPages.forEach((p) => {
    const num = Math.floor(Number(p));
    if (num >= 1 && num <= 604) {
      next[num] = 1;
    }
  });
  return next;
}

function sanitizeCompletedList(pages: number[]): number[] {
  const uniq = new Set<number>();
  for (const p of pages) {
    const n = Math.floor(Number(p));
    if (n >= 1 && n <= 604) uniq.add(n);
  }
  return Array.from(uniq).sort((a, b) => a - b).slice(0, 604);
}

function sanitizeBadges(badges: string[]): string[] {
  return Array.from(new Set(badges.map((b) => String(b).slice(0, 60)).filter(Boolean))).slice(
    0,
    10,
  );
}

function clampNum(val: unknown, min: number, max: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

export interface InitialRegistrationPrefs {
  displayName?: string;
  target?: number;
  isPublic?: boolean;
}

export async function ensureUserAccount(
  user: User,
  regPrefs?: InitialRegistrationPrefs | null,
  localSeed?: { st: ProgressStore; profile: Profile; log: DailyLog },
): Promise<void> {
  const userPath = `users/${user.uid}`;
  const publicPath = `publicProfiles/${user.uid}`;

  try {
    const userRef = doc(db, 'users', user.uid);
    const snap = await getDoc(userRef);

    if (!snap.exists()) {
      const seedProfile = localSeed?.profile || DEF_PROFILE;
      const seedSt = localSeed?.st || {};
      const seedLog = localSeed?.log || {};

      const displayName = sanitizeDisplayName(
        regPrefs?.displayName || user.displayName || seedProfile.name,
      );
      const email = (user.email || 'user@quranpuzzle.app').slice(0, 254);
      const avatar = sanitizeAvatar(seedProfile.av);
      const target = sanitizeTarget(regPrefs?.target ?? seedProfile.target);
      const completedPages = sanitizeCompletedList(extractCompletedPages(seedSt));
      const badges = sanitizeBadges(seedProfile.badges);
      const isPublic = regPrefs?.isPublic ?? seedProfile.isPublic ?? true;
      const lastPage = Math.floor(clampNum(seedProfile.last, 0, 604));
      const perfectCount = Math.floor(clampNum(seedProfile.perfect, 0, 100000));
      const miniGameScore = Math.floor(clampNum(seedProfile.miniGameScore, 0, 100000000));

      await setDoc(userRef, {
        uid: user.uid,
        email,
        displayName,
        avatar,
        target,
        sound: Boolean(seedProfile.sound),
        theme: sanitizeTheme(seedProfile.theme),
        fs: sanitizeFontScale(seedProfile.fs),
        rq: sanitizeQari(seedProfile.rq),
        lastPage,
        perfectCount,
        miniGameScore,
        badges,
        completedPages,
        browseMode: sanitizeBrowseMode(seedSt.mode),
        learnRead: Boolean(seedSt.rd),
        isPublic,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const logEntries = Object.entries(seedLog).filter(([dateKey]) =>
        /^\d{4}-\d{2}-\d{2}$/.test(dateKey),
      );
      for (const [dateKey, entry] of logEntries) {
        const logPath = `users/${user.uid}/dailyLogs/${dateKey}`;
        try {
          await setDoc(doc(db, 'users', user.uid, 'dailyLogs', dateKey), {
            userId: user.uid,
            dateKey,
            w: clampNum(entry.w, 0, 1000000),
            c: clampNum(entry.c, 0, 1000000),
            x: clampNum(entry.x, 0, 1000000),
            s: clampNum(entry.s, 0, 10000000),
            p: clampNum(entry.p, 0, 10000),
            t: clampNum(entry.t, 0, 8640000),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, logPath);
        }
      }

      const xp = totalXp(seedLog);
      await setDoc(doc(db, 'publicProfiles', user.uid), {
        uid: user.uid,
        displayName,
        avatar,
        level: levelOf(xp),
        pagesDone: completedPages.length,
        totalStars: xp,
        miniGameScore,
        target,
        isPublic,
        updatedAt: serverTimestamp(),
      });
    } else {
      const data = snap.data();
      const pubRef = doc(db, 'publicProfiles', user.uid);
      const pubSnap = await getDoc(pubRef);
      if (!pubSnap.exists()) {
        await setDoc(pubRef, {
          uid: user.uid,
          displayName: sanitizeDisplayName(data.displayName),
          avatar: sanitizeAvatar(data.avatar),
          level: 1,
          pagesDone: Array.isArray(data.completedPages) ? data.completedPages.length : 0,
          totalStars: 0,
          miniGameScore: Math.floor(clampNum(data.miniGameScore, 0, 100000000)),
          target: sanitizeTarget(data.target),
          isPublic: Boolean(data.isPublic),
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${userPath} / ${publicPath}`);
  }
}

export function subscribeUserAccount(
  uid: string,
  onData: (payload: { profile: Profile; st: ProgressStore }) => void,
): Unsubscribe {
  const path = `users/${uid}`;
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      if (!snap.exists()) return;
      const d = snap.data();
      const profile: Profile = {
        name: sanitizeDisplayName(d.displayName),
        av: sanitizeAvatar(d.avatar),
        target: sanitizeTarget(d.target),
        sound: Boolean(d.sound),
        theme: sanitizeTheme(d.theme),
        fs: sanitizeFontScale(d.fs),
        last: Math.floor(clampNum(d.lastPage, 0, 604)),
        perfect: Math.floor(clampNum(d.perfectCount, 0, 100000)),
        miniGameScore: Math.floor(clampNum(d.miniGameScore, 0, 100000000)),
        badges: Array.isArray(d.badges) ? sanitizeBadges(d.badges) : [],
        rq: sanitizeQari(d.rq),
        isPublic: d.isPublic !== false,
      };
      const st = buildProgressStoreFromCloud(
        Array.isArray(d.completedPages) ? d.completedPages : [],
        d.browseMode,
        Boolean(d.learnRead),
      );
      onData({ profile, st });
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    },
  );
}

export function subscribeDailyLogs(
  uid: string,
  onData: (log: DailyLog) => void,
): Unsubscribe {
  const path = `users/${uid}/dailyLogs`;
  const q = query(collection(db, 'users', uid, 'dailyLogs'), where('userId', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const nextLog: DailyLog = {};
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        const k = String(d.dateKey || docSnap.id);
        nextLog[k] = {
          w: Number(d.w) || 0,
          c: Number(d.c) || 0,
          x: Number(d.x) || 0,
          s: Number(d.s) || 0,
          p: Number(d.p) || 0,
          t: Number(d.t) || 0,
        };
      });
      onData(nextLog);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export function subscribeProjects(
  uid: string,
  onData: (projects: MemorizationProject[]) => void,
): Unsubscribe {
  const path = `users/${uid}/projects`;
  const q = query(collection(db, 'users', uid, 'projects'), where('userId', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const list: MemorizationProject[] = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        const status: ProjectStatus = VALID_STATUS.has(d.status) ? d.status : 'aktif';
        const startPage = Math.floor(clampNum(d.startPage, 1, 604));
        const endPage = Math.floor(clampNum(d.endPage, startPage, 604));
        list.push({
          id: docSnap.id,
          userId: String(d.userId || uid),
          title: String(d.title || 'Proyek Hafalan'),
          startPage,
          endPage,
          notes: String(d.notes || ''),
          status,
        });
      });
      list.sort((a, b) => a.startPage - b.startPage);
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export function subscribePublicDirectory(
  onData: (users: PublicUserProfile[]) => void,
): Unsubscribe {
  const path = 'publicProfiles';
  const q = query(collection(db, 'publicProfiles'), where('isPublic', '==', true));
  return onSnapshot(
    q,
    (snap) => {
      const list: PublicUserProfile[] = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data();
        list.push({
          uid: String(d.uid || docSnap.id),
          displayName: sanitizeDisplayName(d.displayName),
          avatar: sanitizeAvatar(d.avatar),
          level: Math.max(1, Math.floor(Number(d.level) || 1)),
          pagesDone: Math.floor(clampNum(d.pagesDone, 0, 604)),
          totalStars: Math.max(0, Number(d.totalStars) || 0),
          miniGameScore: Math.max(0, Number(d.miniGameScore) || 0),
          target: sanitizeTarget(d.target),
          isPublic: Boolean(d.isPublic),
        });
      });
      list.sort((a, b) => b.totalStars - a.totalStars || b.pagesDone - a.pagesDone);
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export function subscribeFriendRequests(
  uid: string,
  onData: (requests: FriendRequest[]) => void,
): Unsubscribe {
  const path = 'friendRequests';
  let incomingMap: Record<string, FriendRequest> = {};
  let outgoingMap: Record<string, FriendRequest> = {};

  const emit = () => {
    const merged = new Map<string, FriendRequest>();
    Object.values(incomingMap).forEach((r) => merged.set(r.id, r));
    Object.values(outgoingMap).forEach((r) => merged.set(r.id, r));
    onData(Array.from(merged.values()));
  };

  const toReq = (docSnap: { id: string; data: () => Record<string, unknown> }): FriendRequest => {
    const d = docSnap.data();
    const status: FriendRequestStatus = VALID_FR_STATUS.has(d.status as FriendRequestStatus)
      ? (d.status as FriendRequestStatus)
      : 'pending';
    return {
      id: docSnap.id,
      fromUid: String(d.fromUid || ''),
      fromName: sanitizeDisplayName(d.fromName as string),
      fromAvatar: sanitizeAvatar(d.fromAvatar),
      toUid: String(d.toUid || ''),
      toName: sanitizeDisplayName(d.toName as string),
      toAvatar: sanitizeAvatar(d.toAvatar),
      status,
    };
  };

  const unsubIn = onSnapshot(
    query(collection(db, 'friendRequests'), where('toUid', '==', uid)),
    (snap) => {
      const next: Record<string, FriendRequest> = {};
      snap.forEach((docSnap) => {
        next[docSnap.id] = toReq(docSnap);
      });
      incomingMap = next;
      emit();
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );

  const unsubOut = onSnapshot(
    query(collection(db, 'friendRequests'), where('fromUid', '==', uid)),
    (snap) => {
      const next: Record<string, FriendRequest> = {};
      snap.forEach((docSnap) => {
        next[docSnap.id] = toReq(docSnap);
      });
      outgoingMap = next;
      emit();
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );

  return () => {
    unsubIn();
    unsubOut();
  };
}

export async function sendFriendRequest(
  fromUser: { uid: string; name: string; avatar: AvatarId },
  toUser: { uid: string; name: string; avatar: AvatarId },
): Promise<void> {
  if (fromUser.uid === toUser.uid) return;
  const reqId = `fr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `friendRequests/${reqId}`;
  try {
    await setDoc(doc(db, 'friendRequests', reqId), {
      fromUid: fromUser.uid,
      fromName: sanitizeDisplayName(fromUser.name),
      fromAvatar: sanitizeAvatar(fromUser.avatar),
      toUid: toUser.uid,
      toName: sanitizeDisplayName(toUser.name),
      toAvatar: sanitizeAvatar(toUser.avatar),
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function respondFriendRequest(
  requestId: string,
  status: 'accepted' | 'declined',
): Promise<void> {
  const path = `friendRequests/${requestId}`;
  try {
    await updateDoc(doc(db, 'friendRequests', requestId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function removeFriendRequest(requestId: string): Promise<void> {
  const path = `friendRequests/${requestId}`;
  try {
    await deleteDoc(doc(db, 'friendRequests', requestId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function syncUserStateToCloud(
  uid: string,
  profile: Profile,
  st: ProgressStore,
  log: DailyLog,
): Promise<void> {
  const userPath = `users/${uid}`;
  const publicPath = `publicProfiles/${uid}`;
  const completedPages = sanitizeCompletedList(extractCompletedPages(st));
  const displayName = sanitizeDisplayName(profile.name);
  const avatar = sanitizeAvatar(profile.av);
  const target = sanitizeTarget(profile.target);
  const xp = totalXp(log);
  const pd = pagesDone(st);
  const miniGameScore = Math.floor(clampNum(profile.miniGameScore, 0, 100000000));

  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName,
      avatar,
      target,
      sound: Boolean(profile.sound),
      theme: sanitizeTheme(profile.theme),
      fs: sanitizeFontScale(profile.fs),
      rq: sanitizeQari(profile.rq),
      lastPage: Math.floor(clampNum(profile.last, 0, 604)),
      perfectCount: Math.floor(clampNum(profile.perfect, 0, 100000)),
      miniGameScore,
      badges: sanitizeBadges(profile.badges),
      completedPages,
      browseMode: sanitizeBrowseMode(st.mode),
      learnRead: Boolean(st.rd),
      isPublic: Boolean(profile.isPublic),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, userPath);
  }

  try {
    await updateDoc(doc(db, 'publicProfiles', uid), {
      displayName,
      avatar,
      level: levelOf(xp),
      pagesDone: pd,
      totalStars: xp,
      miniGameScore,
      target,
      isPublic: Boolean(profile.isPublic),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, publicPath);
  }
}

export async function syncDailyLogToCloud(
  uid: string,
  dateKey: string,
  entry: DailyEntry,
): Promise<void> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return;
  const path = `users/${uid}/dailyLogs/${dateKey}`;
  const payload = {
    w: clampNum(entry.w, 0, 1000000),
    c: clampNum(entry.c, 0, 1000000),
    x: clampNum(entry.x, 0, 1000000),
    s: clampNum(entry.s, 0, 10000000),
    p: clampNum(entry.p, 0, 10000),
    t: clampNum(entry.t, 0, 8640000),
    updatedAt: serverTimestamp(),
  };

  try {
    const ref = doc(db, 'users', uid, 'dailyLogs', dateKey);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, {
        userId: uid,
        dateKey,
        ...payload,
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function createMemorizationProject(
  uid: string,
  input: {
    title: string;
    startPage: number;
    endPage: number;
    notes: string;
    status: ProjectStatus;
  },
): Promise<void> {
  const projectId = `proj_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `users/${uid}/projects/${projectId}`;
  const title = input.title.trim().slice(0, 80);
  if (title.length < 2) {
    throw new Error('Judul proyek minimal 2 huruf.');
  }
  const startPage = Math.floor(clampNum(input.startPage, 1, 604));
  const endPage = Math.floor(clampNum(input.endPage, startPage, 604));
  const notes = input.notes.trim().slice(0, 300);
  const status: ProjectStatus = VALID_STATUS.has(input.status) ? input.status : 'aktif';

  try {
    await setDoc(doc(db, 'users', uid, 'projects', projectId), {
      userId: uid,
      title,
      startPage,
      endPage,
      notes,
      status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateMemorizationProject(
  uid: string,
  projectId: string,
  input: {
    title: string;
    startPage: number;
    endPage: number;
    notes: string;
    status: ProjectStatus;
  },
): Promise<void> {
  const path = `users/${uid}/projects/${projectId}`;
  const title = input.title.trim().slice(0, 80);
  if (title.length < 2) {
    throw new Error('Judul proyek minimal 2 huruf.');
  }
  const startPage = Math.floor(clampNum(input.startPage, 1, 604));
  const endPage = Math.floor(clampNum(input.endPage, startPage, 604));
  const notes = input.notes.trim().slice(0, 300);
  const status: ProjectStatus = VALID_STATUS.has(input.status) ? input.status : 'aktif';

  try {
    await updateDoc(doc(db, 'users', uid, 'projects', projectId), {
      title,
      startPage,
      endPage,
      notes,
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteMemorizationProject(uid: string, projectId: string): Promise<void> {
  const path = `users/${uid}/projects/${projectId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'projects', projectId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function resetUserCloudProgress(
  uid: string,
  profile: Profile,
): Promise<void> {
  const userPath = `users/${uid}`;
  try {
    const batch = writeBatch(db);
    const logsSnap = await getDocs(
      query(collection(db, 'users', uid, 'dailyLogs'), where('userId', '==', uid)),
    );
    logsSnap.forEach((d) => batch.delete(d.ref));

    const projectsSnap = await getDocs(
      query(collection(db, 'users', uid, 'projects'), where('userId', '==', uid)),
    );
    projectsSnap.forEach((d) => batch.delete(d.ref));

    batch.update(doc(db, 'users', uid), {
      displayName: sanitizeDisplayName(profile.name),
      avatar: sanitizeAvatar(profile.av),
      target: sanitizeTarget(profile.target),
      sound: Boolean(profile.sound),
      theme: sanitizeTheme(profile.theme),
      fs: sanitizeFontScale(profile.fs),
      rq: sanitizeQari(profile.rq),
      lastPage: 0,
      perfectCount: 0,
      miniGameScore: 0,
      badges: [],
      completedPages: [],
      browseMode: 'juz',
      learnRead: false,
      isPublic: Boolean(profile.isPublic),
      updatedAt: serverTimestamp(),
    });

    batch.update(doc(db, 'publicProfiles', uid), {
      displayName: sanitizeDisplayName(profile.name),
      avatar: sanitizeAvatar(profile.av),
      level: 1,
      pagesDone: 0,
      totalStars: 0,
      miniGameScore: 0,
      target: sanitizeTarget(profile.target),
      isPublic: Boolean(profile.isPublic),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, userPath);
  }
}

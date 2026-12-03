import { useMemo, useState } from 'react';
import type { FriendRequest, PublicUserProfile } from '../types';
import { Avatar, Icon } from './Icons';

interface CompeteViewProps {
  isAuthenticated: boolean;
  currentUid: string | null;
  directoryUsers: PublicUserProfile[];
  friendRequests: FriendRequest[];
  onSendFriendRequest: (toUser: PublicUserProfile) => Promise<void>;
  onRespondFriendRequest: (requestId: string, status: 'accepted' | 'declined') => Promise<void>;
  onRemoveFriend: (requestId: string) => Promise<void>;
  onPlayMiniGame: () => void;
  onOpenAuth: () => void;
  onToast: (msg: string) => void;
}

type CompeteTab = 'leaderboard' | 'friends';
type RankScope = 'all' | 'friends';
type RankMetric = 'totalStars' | 'miniGameScore' | 'pagesDone';

export function CompeteView({
  isAuthenticated,
  currentUid,
  directoryUsers,
  friendRequests,
  onSendFriendRequest,
  onRespondFriendRequest,
  onRemoveFriend,
  onPlayMiniGame,
  onOpenAuth,
  onToast,
}: CompeteViewProps) {
  const [subTab, setSubTab] = useState<CompeteTab>('leaderboard');
  const [scope, setScope] = useState<RankScope>('all');
  const [metric, setMetric] = useState<RankMetric>('totalStars');
  const [friendSearch, setFriendSearch] = useState('');

  const acceptedFriendUids = useMemo(() => {
    const map = new Map<string, string>(); // friendUid -> requestId
    if (!currentUid) return map;
    for (const r of friendRequests) {
      if (r.status === 'accepted') {
        const other = r.fromUid === currentUid ? r.toUid : r.fromUid;
        map.set(other, r.id);
      }
    }
    return map;
  }, [friendRequests, currentUid]);

  const pendingOutgoingUids = useMemo(() => {
    const set = new Set<string>();
    if (!currentUid) return set;
    for (const r of friendRequests) {
      if (r.status === 'pending' && r.fromUid === currentUid) {
        set.add(r.toUid);
      }
    }
    return set;
  }, [friendRequests, currentUid]);

  const incomingRequests = useMemo(() => {
    if (!currentUid) return [];
    return friendRequests.filter((r) => r.status === 'pending' && r.toUid === currentUid);
  }, [friendRequests, currentUid]);

  const rankedUsers = useMemo(() => {
    const base =
      scope === 'friends' && currentUid
        ? directoryUsers.filter((u) => u.uid === currentUid || acceptedFriendUids.has(u.uid))
        : directoryUsers;
    return [...base].sort((a, b) => {
      if (metric === 'miniGameScore') return b.miniGameScore - a.miniGameScore || b.totalStars - a.totalStars;
      if (metric === 'pagesDone') return b.pagesDone - a.pagesDone || b.totalStars - a.totalStars;
      return b.totalStars - a.totalStars || b.pagesDone - a.pagesDone;
    });
  }, [directoryUsers, scope, currentUid, acceptedFriendUids, metric]);

  const myProfile = useMemo(
    () => directoryUsers.find((u) => u.uid === currentUid) || null,
    [directoryUsers, currentUid],
  );

  const myRank = useMemo(() => {
    if (!currentUid) return null;
    const idx = rankedUsers.findIndex((u) => u.uid === currentUid);
    return idx >= 0 ? idx + 1 : null;
  }, [rankedUsers, currentUid]);

  const friendUsers = useMemo(() => {
    return directoryUsers.filter((u) => acceptedFriendUids.has(u.uid));
  }, [directoryUsers, acceptedFriendUids]);

  const discoverUsers = useMemo(() => {
    const q = friendSearch.trim().toLowerCase();
    return directoryUsers.filter((u) => {
      if (u.uid === currentUid) return false;
      if (acceptedFriendUids.has(u.uid)) return false;
      if (!q) return true;
      return u.displayName.toLowerCase().includes(q);
    });
  }, [directoryUsers, currentUid, acceptedFriendUids, friendSearch]);

  if (!isAuthenticated) {
    return (
      <div className="q-card text-center flex flex-col items-center gap-3 py-8">
        <span className="grid place-items-center w-14 h-14 rounded-2xl bg-[var(--soft)] text-[var(--p2)] text-[1.6rem]">
          <Icon name="trophy" />
        </span>
        <h2 className="text-[1.4rem] font-extrabold">Persaingan & Pertemanan</h2>
        <p className="text-[0.9rem] text-[var(--mut)] max-w-md">
          Masuk dengan akun Anda untuk bersaing di papan peringkat, menambah teman, dan mengadu
          skor mini game maupun hafalan halaman mushaf.
        </p>
        <button type="button" onClick={onOpenAuth} className="q-btn">
          Masuk / Daftar
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="q-hero sun">
        <div className="flex items-center gap-3 sm:contents">
          <span className="grid place-items-center w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-white/20 text-[#fff3b0] text-[1.5rem] sm:text-[1.75rem] shrink-0">
            <Icon name="trophy" />
          </span>
          <h2 className="text-[1.32rem] sm:hidden font-extrabold leading-tight">
            Kompetisi &amp; Teman
          </h2>
        </div>
        <div className="flex-1 min-w-0">
          <h2 className="hidden sm:block text-[1.45rem] font-extrabold leading-tight">
            Kompetisi &amp; Teman
          </h2>
          <p className="text-[0.86rem] sm:text-[0.88rem] opacity-90 sm:mt-0.5 mb-1.5 leading-relaxed">
            Fastabiqul khairat — berlomba dalam kebaikan menghafal Al-Qur’an bersama teman.
          </p>
          <p className="text-[0.78rem] sm:text-[0.82rem] font-bold text-[var(--acc)] m-0 tabular">
            {myRank ? `Peringkat Anda #${myRank}` : 'Aktifkan profil publik untuk masuk peringkat'} ·{' '}
            {acceptedFriendUids.size} teman terhubung
            {incomingRequests.length > 0 ? ` · ${incomingRequests.length} permintaan masuk` : ''}
          </p>
        </div>
      </div>

      <div className="q-tabs" role="tablist" aria-label="Pilih kompetisi atau teman">
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'leaderboard'}
          onClick={() => setSubTab('leaderboard')}
          className={`q-tab ${subTab === 'leaderboard' ? 'on' : ''}`}
        >
          <Icon name="trophy" />
          Papan Peringkat
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'friends'}
          onClick={() => setSubTab('friends')}
          className={`q-tab ${subTab === 'friends' ? 'on' : ''}`}
        >
          <Icon name="users" />
          Pertemanan ({acceptedFriendUids.size})
        </button>
      </div>

      {subTab === 'leaderboard' && (
        <div className="flex flex-col gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="grid grid-cols-2 sm:flex gap-2">
              <button
                type="button"
                onClick={() => setScope('all')}
                className={`q-chip whitespace-nowrap text-[0.82rem] sm:text-[0.88rem] ${
                  scope === 'all' ? 'on' : ''
                }`}
              >
                Semua Pengguna
              </button>
              <button
                type="button"
                onClick={() => setScope('friends')}
                className={`q-chip whitespace-nowrap text-[0.82rem] sm:text-[0.88rem] ${
                  scope === 'friends' ? 'on' : ''
                }`}
              >
                Khusus Teman
              </button>
            </div>

            <select
              aria-label="Urutkan peringkat berdasarkan"
              value={metric}
              onChange={(e) => setMetric(e.target.value as RankMetric)}
              className="q-input w-full sm:w-auto min-h-[40px] py-1.5 px-3 text-[0.85rem] font-bold"
            >
              <option value="totalStars">Total Bintang</option>
              <option value="miniGameScore">Skor Mini Game</option>
              <option value="pagesDone">Halaman Selesai</option>
            </select>
          </div>

          {rankedUsers.length === 0 ? (
            <div className="q-card text-center py-6">
              <p className="text-[0.9rem] text-[var(--mut)]">
                Belum ada peserta di daftar peringkat ini.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              {rankedUsers.map((u, idx) => {
                const rank = idx + 1;
                const isMe = u.uid === currentUid;
                const isFriend = acceptedFriendUids.has(u.uid);
                const isPending = pendingOutgoingUids.has(u.uid);

                return (
                  <div
                    key={u.uid}
                    className={`q-card p-3.5 sm:px-4 sm:py-3.5 ${
                      isMe ? 'border-[var(--p)] bg-[var(--soft)]' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2.5 sm:gap-3">
                      <span
                        className={`grid place-items-center w-8 h-8 rounded-xl font-extrabold text-[0.85rem] tabular shrink-0 ${
                          rank === 1
                            ? 'bg-[#ffb72b] text-[#132a3e] shadow-xs'
                            : rank === 2
                              ? 'bg-[#2f95ff] text-white shadow-xs'
                              : rank === 3
                                ? 'bg-[#ff7a45] text-white shadow-xs'
                                : 'bg-[var(--bg)] text-[var(--mut)] border border-[var(--line)]'
                        }`}
                      >
                        #{rank}
                      </span>

                      <Avatar avatar={u.avatar} />

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <b className="truncate text-[0.95rem]">{u.displayName}</b>
                          {isMe && (
                            <span className="text-[0.72rem] font-extrabold text-[var(--p2)] shrink-0">
                              (Anda)
                            </span>
                          )}
                          {isFriend && (
                            <span className="text-[0.72rem] font-bold text-[var(--mut)] shrink-0">
                              · Teman
                            </span>
                          )}
                        </div>
                        <p className="text-[0.76rem] text-[var(--mut)] tabular truncate mt-0.5">
                          Lv.{u.level} · {u.pagesDone}/604 hal · MG{' '}
                          {u.miniGameScore.toLocaleString('id-ID')}
                        </p>
                      </div>

                      <div className="text-right shrink-0 pl-1">
                        <b className="block font-[var(--hd)] text-[1rem] sm:text-[1.05rem] text-[var(--p2)] tabular">
                          {metric === 'miniGameScore'
                            ? `${u.miniGameScore.toLocaleString('id-ID')} pt`
                            : metric === 'pagesDone'
                              ? `${u.pagesDone} hal`
                              : `${u.totalStars.toLocaleString('id-ID')}`}
                        </b>
                        <span className="block text-[0.7rem] text-[var(--mut)]">
                          {metric === 'miniGameScore'
                            ? 'Mini Game'
                            : metric === 'pagesDone'
                              ? 'Halaman'
                              : 'Bintang'}
                        </span>
                      </div>

                      {!isMe && !isFriend && (
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() =>
                            onSendFriendRequest(u).then(() =>
                              onToast(`Permintaan teman dikirim ke ${u.displayName}`),
                            )
                          }
                          aria-label={`Tambah ${u.displayName} sebagai teman`}
                          className="hidden sm:inline-flex q-btn ghost min-h-[38px] px-3 py-1.5 text-[0.78rem] shrink-0 whitespace-nowrap"
                        >
                          <Icon name="userplus" />
                          {isPending ? 'Terkirim' : 'Teman'}
                        </button>
                      )}
                    </div>

                    {!isMe && !isFriend && (
                      <div className="flex sm:hidden items-center justify-between gap-2 mt-2.5 pt-2.5 border-t border-[var(--line)]/70">
                        <span className="text-[0.74rem] text-[var(--mut)]">
                          {isPending ? 'Permintaan teman terkirim' : 'Belum terhubung sebagai teman'}
                        </span>
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() =>
                            onSendFriendRequest(u).then(() =>
                              onToast(`Permintaan teman dikirim ke ${u.displayName}`),
                            )
                          }
                          className="q-btn ghost min-h-[36px] px-3 py-1 text-[0.76rem] shrink-0 whitespace-nowrap"
                        >
                          <Icon name="userplus" />
                          {isPending ? 'Terkirim' : 'Tambah Teman'}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {subTab === 'friends' && (
        <div className="flex flex-col gap-4">
          {/* Permintaan Masuk */}
          {incomingRequests.length > 0 && (
            <section className="flex flex-col gap-2">
              <h3 className="text-[1rem] font-extrabold">
                Permintaan Pertemanan Masuk ({incomingRequests.length})
              </h3>
              {incomingRequests.map((req) => (
                <div
                  key={req.id}
                  className="q-card flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar avatar={req.fromAvatar} />
                    <div className="min-w-0">
                      <b className="block truncate">{req.fromName}</b>
                      <span className="text-[0.8rem] text-[var(--mut)]">
                        Ingin berteman dengan Anda
                      </span>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 sm:flex gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        onRespondFriendRequest(req.id, 'accepted').then(() =>
                          onToast(`${req.fromName} sekarang berteman dengan Anda`),
                        )
                      }
                      className="q-btn min-h-[38px] px-3 py-1.5 text-[0.82rem]"
                    >
                      Terima
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onRespondFriendRequest(req.id, 'declined').then(() =>
                          onToast('Permintaan ditolak'),
                        )
                      }
                      className="q-btn ghost min-h-[38px] px-3 py-1.5 text-[0.82rem]"
                    >
                      Tolak
                    </button>
                  </div>
                </div>
              ))}
            </section>
          )}

          {/* Daftar Teman & Duel Perbandingan */}
          <section className="flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[1rem] font-extrabold">Teman &amp; Duel Skor</h3>
              <button
                type="button"
                onClick={onPlayMiniGame}
                className="text-[0.82rem] font-extrabold text-[var(--p2)] hover:underline"
              >
                Main Mini Game untuk naikkan skor
              </button>
            </div>

            {friendUsers.length === 0 ? (
              <div className="q-card text-center py-5">
                <p className="text-[0.88rem] text-[var(--mut)]">
                  Anda belum memiliki teman terhubung. Tambahkan teman di bawah untuk saling
                  berkompetisi!
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {friendUsers.map((f) => {
                  const reqId = acceptedFriendUids.get(f.uid);
                  const myStars = myProfile?.totalStars || 0;
                  const ahead = myStars >= f.totalStars;
                  return (
                    <div key={f.uid} className="q-card flex flex-col gap-2.5">
                      <div className="flex items-center gap-3">
                        <Avatar avatar={f.avatar} />
                        <div className="flex-1 min-w-0">
                          <b className="block truncate text-[0.98rem]">{f.displayName}</b>
                          <span className="text-[0.78rem] text-[var(--mut)] tabular">
                            Level {f.level} • {f.pagesDone}/604 halaman
                          </span>
                        </div>
                        {reqId && (
                          <button
                            type="button"
                            aria-label={`Hapus teman ${f.displayName}`}
                            onClick={() =>
                              onRemoveFriend(reqId).then(() =>
                                onToast(`${f.displayName} dihapus dari daftar teman`),
                              )
                            }
                            className="grid place-items-center w-9 h-9 rounded-xl border border-[var(--line)] text-[var(--mut)] hover:text-[var(--pink)]"
                          >
                            <Icon name="trash" />
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-[0.8rem] bg-[var(--bg)] rounded-xl p-2.5 border border-[var(--line)] tabular">
                        <div>
                          <span className="text-[var(--mut)] block">Bintang</span>
                          <b>
                            {f.totalStars.toLocaleString('id-ID')}
                            {myProfile && (
                              <small className="ml-1 text-[var(--p2)]">
                                ({ahead ? 'Anda unggul' : 'Kejar!'})
                              </small>
                            )}
                          </b>
                        </div>
                        <div>
                          <span className="text-[var(--mut)] block">Skor Mini Game</span>
                          <b>{f.miniGameScore.toLocaleString('id-ID')} pt</b>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Tambah Teman Baru */}
          <section className="flex flex-col gap-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h3 className="text-[1rem] font-extrabold">Cari & Tambah Teman</h3>
              <input
                type="search"
                value={friendSearch}
                onChange={(e) => setFriendSearch(e.target.value)}
                placeholder="Cari nama teman..."
                className="q-input sm:max-w-[230px]"
                aria-label="Cari pengguna untuk ditambah sebagai teman"
              />
            </div>

            {discoverUsers.length === 0 ? (
              <div className="q-card text-center py-5">
                <p className="text-[0.88rem] text-[var(--mut)]">
                  Tidak ada pengguna lain yang ditemukan saat ini.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {discoverUsers.map((u) => {
                  const isPending = pendingOutgoingUids.has(u.uid);
                  return (
                    <div key={u.uid} className="q-card flex items-center justify-between gap-3 py-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar avatar={u.avatar} />
                        <div className="min-w-0">
                          <b className="block truncate text-[0.94rem]">{u.displayName}</b>
                          <span className="block text-[0.78rem] text-[var(--mut)] tabular">
                            Level {u.level} • {u.pagesDone} hal
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() =>
                          onSendFriendRequest(u).then(() =>
                            onToast(`Permintaan teman dikirim ke ${u.displayName}`),
                          )
                        }
                        className={`q-btn min-h-[38px] px-3 py-1.5 text-[0.8rem] shrink-0 ${
                          isPending ? 'ghost' : ''
                        }`}
                      >
                        <Icon name="userplus" />
                        {isPending ? 'Menunggu' : 'Tambah'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

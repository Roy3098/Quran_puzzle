import { useEffect, useMemo, useState } from 'react';
import {
  fetchSurahTafsir,
  fetchSurahTranslation,
  type SurahTranslationData,
} from '../services/quranTextApi';
import { AR, BSM, PSU, pageAyahs, sName } from '../utils/quran';
import {
  TAFSIR_SOURCES,
  getTafsirSourceMeta,
  useTafsirSettings,
  type TafsirSourceId,
} from '../utils/tafsirPrefs';
import { Icon } from './Icons';

interface MushafTranslationPaneProps {
  page: number;
  activeAudioSurah: number;
  activeAudioAyah: number;
  isAudioPlaying: boolean;
  isMemorizeMasked: boolean;
  revealedAyahKey: string | null;
  onTogglePeekAyah: (ayahKey: string) => void;
  onPlayAyah: (s: number, a: number) => void;
  onOpenTafsirSettings?: () => void;
}

export function MushafTranslationPane({
  page,
  activeAudioSurah,
  activeAudioAyah,
  isAudioPlaying,
  isMemorizeMasked,
  revealedAyahKey,
  onTogglePeekAyah,
  onPlayAyah,
  onOpenTafsirSettings,
}: MushafTranslationPaneProps) {
  const ayahs = useMemo(() => pageAyahs(page), [page]);
  const surahsOnPage = useMemo(() => PSU[page] || [], [page]);
  const [tafsirSettings, updateTafsirSettings] = useTafsirSettings();
  const activeTafsir = useMemo(
    () => getTafsirSourceMeta(tafsirSettings.source),
    [tafsirSettings.source],
  );

  const [translations, setTranslations] = useState<Record<number, SurahTranslationData>>({});
  const [loadingTrans, setLoadingTrans] = useState(false);
  const [transError, setTransError] = useState(false);
  const [retryTick, setRetryTick] = useState(0);

  const [tafsirByKey, setTafsirByKey] = useState<Record<string, Record<number, string>>>({});
  const [loadingTafsirKey, setLoadingTafsirKey] = useState<string | null>(null);
  const [openTafsirKeys, setOpenTafsirKeys] = useState<Set<string>>(() => new Set());
  const [closedAutoKeys, setClosedAutoKeys] = useState<Set<string>>(() => new Set());
  const [showLatin, setShowLatin] = useState(tafsirSettings.showLatinDefault);

  useEffect(() => {
    setShowLatin(tafsirSettings.showLatinDefault);
  }, [tafsirSettings.showLatinDefault]);

  useEffect(() => {
    let cancelled = false;
    const missing = surahsOnPage.filter((s) => !translations[s]);
    if (missing.length === 0) {
      setLoadingTrans(false);
      setTransError(false);
      return;
    }

    setLoadingTrans(true);
    setTransError(false);
    Promise.all(missing.map((s) => fetchSurahTranslation(s)))
      .then((results) => {
        if (cancelled) return;
        setTranslations((prev) => {
          const next = { ...prev };
          for (const item of results) {
            next[item.nomor] = item;
          }
          return next;
        });
        setLoadingTrans(false);
      })
      .catch(() => {
        if (cancelled) return;
        setLoadingTrans(false);
        setTransError(true);
      });

    return () => {
      cancelled = true;
    };
  }, [surahsOnPage, translations, retryTick]);

  // Auto-load tafsir when autoExpand is enabled OR when open cards exist and source switches
  useEffect(() => {
    if (!tafsirSettings.enabled) return;
    const openSurahs = new Set<number>();
    if (tafsirSettings.autoExpand) {
      for (const s of surahsOnPage) openSurahs.add(s);
    } else {
      for (const k of openTafsirKeys) {
        const sNum = Number(k.split(':')[0]);
        if (surahsOnPage.includes(sNum)) openSurahs.add(sNum);
      }
    }

    const missing = Array.from(openSurahs).filter(
      (s) => !tafsirByKey[`${activeTafsir.id}:${s}`],
    );
    if (missing.length === 0) return;

    let cancelled = false;
    const firstCacheKey = `${activeTafsir.id}:${missing[0]}`;
    setLoadingTafsirKey(firstCacheKey);

    Promise.all(
      missing.map(async (s) => ({
        cacheKey: `${activeTafsir.id}:${s}`,
        map: await fetchSurahTafsir(s, activeTafsir.id),
      })),
    )
      .then((items) => {
        if (cancelled) return;
        setTafsirByKey((prev) => {
          const next = { ...prev };
          for (const item of items) next[item.cacheKey] = item.map;
          return next;
        });
      })
      .catch(() => {
        // Handled per card gracefully
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingTafsirKey((cur) => (cur === firstCacheKey ? null : cur));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    surahsOnPage,
    tafsirByKey,
    tafsirSettings.enabled,
    tafsirSettings.autoExpand,
    openTafsirKeys,
    activeTafsir.id,
  ]);

  const handleToggleTafsir = async (s: number, a: number) => {
    const key = `${s}:${a}`;
    if (tafsirSettings.autoExpand) {
      setClosedAutoKeys((prev) => {
        const next = new Set(prev);
        if (next.has(key)) next.delete(key);
        else next.add(key);
        return next;
      });
    } else {
      setOpenTafsirKeys((prev) => {
        const next = new Set(prev);
        if (next.has(key)) next.delete(key);
        else next.add(key);
        return next;
      });
    }

    const cacheKey = `${activeTafsir.id}:${s}`;
    if (tafsirByKey[cacheKey]) return;

    setLoadingTafsirKey(cacheKey);
    try {
      const map = await fetchSurahTafsir(s, activeTafsir.id);
      setTafsirByKey((prev) => ({ ...prev, [cacheKey]: map }));
    } catch {
      // Handled smoothly in inline panel
    } finally {
      setLoadingTafsirKey((cur) => (cur === cacheKey ? null : cur));
    }
  };

  const handleReloadTafsir = async (s: number) => {
    const cacheKey = `${activeTafsir.id}:${s}`;
    setLoadingTafsirKey(cacheKey);
    try {
      const map = await fetchSurahTafsir(s, activeTafsir.id);
      setTafsirByKey((prev) => ({ ...prev, [cacheKey]: map }));
    } catch {
      // Handled smoothly in inline panel
    } finally {
      setLoadingTafsirKey((cur) => (cur === cacheKey ? null : cur));
    }
  };

  const proseSizeClass =
    tafsirSettings.fontSize === 'sm'
      ? 'text-[0.82rem] sm:text-[0.84rem]'
      : tafsirSettings.fontSize === 'lg'
        ? 'text-[1rem] sm:text-[1.05rem]'
        : 'text-[0.88rem] sm:text-[0.94rem]';

  const tafsirSizeClass =
    tafsirSettings.fontSize === 'sm'
      ? 'text-[0.8rem]'
      : tafsirSettings.fontSize === 'lg'
        ? 'text-[0.96rem]'
        : 'text-[0.86rem]';

  return (
    <div className="flex flex-col gap-2.5 sm:gap-3">
      {/* Compact reading bar inside translation & tafsir mode */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="text-[0.74rem] sm:text-[0.78rem] font-extrabold text-[var(--mut)]">
            Terjemah &amp; {activeTafsir.name}
          </span>
          {tafsirSettings.enabled && (
            <select
              aria-label="Pilih kitab tafsir"
              value={activeTafsir.id}
              onChange={(e) =>
                updateTafsirSettings({ source: e.target.value as TafsirSourceId })
              }
              className="rounded-xl border border-[var(--line)] bg-[var(--card)] px-2.5 py-1 min-h-[36px] text-[0.75rem] font-extrabold text-[var(--ink)] focus:outline-none focus:border-[#7cb518]"
            >
              {TAFSIR_SOURCES.map((src) => (
                <option key={src.id} value={src.id}>
                  {src.name} ({src.langLabel})
                </option>
              ))}
            </select>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowLatin((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 min-h-[36px] text-[0.74rem] font-extrabold transition-colors ${
              showLatin
                ? 'bg-[#528807] border-[#3c6704] text-white shadow-xs'
                : 'bg-[var(--card)] border-[var(--line)] text-[var(--mut)] hover:border-[#7cb518]'
            }`}
          >
            <Icon name="type" />
            {showLatin ? 'Latin Aktif' : 'Latin'}
          </button>

          {onOpenTafsirSettings && (
            <button
              type="button"
              onClick={onOpenTafsirSettings}
              aria-label="Atur tampilan tafsir dan terjemahan"
              className="inline-flex items-center gap-1 rounded-xl border border-[var(--line)] bg-[var(--card)] px-2.5 py-1 min-h-[36px] text-[0.74rem] font-extrabold text-[var(--ink)] hover:border-[var(--p)] transition-colors"
            >
              <Icon name="sliders" className="text-[var(--p2)]" />
              Atur Tafsir
            </button>
          )}
        </div>
      </div>

      {transError && (
        <div className="rounded-2xl border border-[var(--pink)]/40 bg-[color-mix(in_srgb,var(--pink)_10%,transparent)] px-3.5 py-2.5 flex items-center justify-between gap-2 text-[0.82rem]">
          <span>Terjemahan gagal dimuat. Periksa koneksi internet Anda.</span>
          <button
            type="button"
            onClick={() => setRetryTick((t) => t + 1)}
            className="font-extrabold text-[var(--p2)] underline shrink-0"
          >
            Coba lagi
          </button>
        </div>
      )}

      {ayahs.map((ayah) => {
        const s = ayah.s;
        const a = ayah.i;
        const key = `${s}:${a}`;
        const surahData = translations[s];
        const ayahTrans = surahData?.ayatByNumber?.[a];
        const isCurrentAudio = activeAudioSurah === s && activeAudioAyah === a;
        const isTafsirOpen =
          tafsirSettings.enabled &&
          (tafsirSettings.autoExpand ? !closedAutoKeys.has(key) : openTafsirKeys.has(key));
        const cacheKey = `${activeTafsir.id}:${s}`;
        const tafsirText = tafsirByKey[cacheKey]?.[a];
        const isBlurred =
          isMemorizeMasked &&
          revealedAyahKey !== key &&
          !(isAudioPlaying && isCurrentAudio);

        return (
          <div key={key} className="flex flex-col gap-2.5">
            {a === 1 && (
              <div className="rounded-[20px] bg-[#fbf3df] dark:bg-[#24384a] text-[#3a3a2a] dark:text-[#f4f8ff] shadow-[0_4px_0_#e2d2a8] dark:shadow-[0_4px_0_#13202d] px-3.5 py-3 text-center">
                <div className="flex items-center justify-center gap-2 flex-wrap">
                  <b className="text-[0.98rem] font-extrabold">{sName(s)}</b>
                  <span className="opacity-60">·</span>
                  <span
                    className="text-[1.35rem] leading-none"
                    style={{ fontFamily: 'var(--ar)', direction: 'rtl' }}
                  >
                    سورة {AR[s - 1]}
                  </span>
                </div>
                {tafsirSettings.showSourceMeta && surahData && (
                  <p className="text-[0.75rem] opacity-75 mt-0.5">
                    {surahData.arti} · {surahData.tempatTurun} · {surahData.jumlahAyat} ayat
                  </p>
                )}
                {s !== 1 && s !== 9 && (
                  <p
                    className="mt-2 pt-2 border-t border-black/10 dark:border-white/10 text-[1.35rem] leading-[1.85]"
                    style={{ fontFamily: 'var(--ar)', direction: 'rtl' }}
                  >
                    {BSM}
                  </p>
                )}
              </div>
            )}

            <article
              data-s={s}
              data-a={a}
              className={`rounded-[20px] border p-3 sm:p-4 shadow-[var(--sh)] transition-colors ${
                isCurrentAudio
                  ? 'border-[var(--p)] bg-[var(--soft)]'
                  : 'border-[var(--line)] bg-[var(--card)]'
              }`}
            >
              {/* Header Strip */}
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--line)]/70">
                <span className="inline-flex items-center gap-1.5 text-[0.8rem] font-extrabold text-[var(--p2)] tabular min-w-0">
                  <span className="grid place-items-center min-w-[34px] h-7 px-2 rounded-lg bg-[var(--soft)] border border-[var(--p)]/30 shrink-0">
                    {s}:{a}
                  </span>
                  <span className="text-[var(--mut)] font-semibold truncate">{sName(s)}</span>
                </span>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onPlayAyah(s, a)}
                    aria-label={isCurrentAudio && isAudioPlaying ? 'Jeda ayat' : `Putar ayat ${s}:${a}`}
                    className={`inline-flex items-center gap-1 min-h-[36px] px-2.5 rounded-xl border text-[0.74rem] font-extrabold transition-colors ${
                      isCurrentAudio && isAudioPlaying
                        ? 'bg-[#528807] text-white border-[#3c6704]'
                        : 'bg-[var(--bg)] text-[var(--ink)] border-[var(--line)] hover:border-[#7cb518]'
                    }`}
                  >
                    <Icon name={isCurrentAudio && isAudioPlaying ? 'pause' : 'play'} />
                    {isCurrentAudio && isAudioPlaying ? 'Jeda' : 'Dengar'}
                  </button>

                  {tafsirSettings.enabled && (
                    <button
                      type="button"
                      onClick={() => void handleToggleTafsir(s, a)}
                      aria-expanded={isTafsirOpen}
                      className={`inline-flex items-center gap-1 min-h-[36px] px-2.5 rounded-xl border text-[0.74rem] font-extrabold transition-colors ${
                        isTafsirOpen
                          ? 'bg-[#528807] text-white border-[#3c6704]'
                          : 'bg-[var(--bg)] text-[var(--p2)] border-[var(--line)] hover:border-[#7cb518]'
                      }`}
                    >
                      <Icon name="book" />
                      {isTafsirOpen ? 'Tutup' : 'Tafsir'}
                    </button>
                  )}
                </div>
              </div>

              {/* Arabic Text */}
              <p
                onClick={isMemorizeMasked ? () => onTogglePeekAyah(key) : undefined}
                className={`mt-2.5 text-right leading-[2.1] text-[var(--ink)] transition-all ${
                  isBlurred ? 'blur-mem select-none cursor-pointer' : ''
                }`}
                style={{
                  fontFamily: 'var(--ar)',
                  fontSize: 'calc(clamp(1.4rem, 5vw, 1.88rem) * var(--fs, 1))',
                  direction: 'rtl',
                }}
              >
                {ayah.t}
              </p>

              {/* Optional Transliteration */}
              {showLatin && ayahTrans?.teksLatin && (
                <p className="mt-2 text-[0.82rem] italic text-[var(--p2)] leading-relaxed">
                  {ayahTrans.teksLatin}
                </p>
              )}

              {/* Indonesian Translation */}
              {tafsirSettings.showTranslation && (
                <div className={`mt-2 ${proseSizeClass} text-[var(--ink)] leading-relaxed`}>
                  {ayahTrans ? (
                    <p>{ayahTrans.teksIndonesia}</p>
                  ) : loadingTrans ? (
                    <div className="flex flex-col gap-1.5 py-1">
                      <div className="h-3.5 w-full rounded bg-[var(--line)]/70 animate-pulse" />
                      <div className="h-3.5 w-3/4 rounded bg-[var(--line)]/70 animate-pulse" />
                    </div>
                  ) : (
                    <p className="text-[var(--mut)] text-[0.84rem]">
                      Terjemahan belum dimuat.
                    </p>
                  )}
                </div>
              )}

              {/* Inline Tafsir Panel */}
              {isTafsirOpen && (
                <div
                  className={`mt-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3 sm:p-3.5 ${tafsirSizeClass} leading-relaxed`}
                >
                  <div className="flex items-center justify-between gap-2 mb-2 pb-1.5 border-b border-[var(--line)]">
                    <b className="text-[0.82rem] font-extrabold text-[var(--p2)]">
                      {activeTafsir.name} · {sName(s)} Ayat {a}
                    </b>
                    {onOpenTafsirSettings && (
                      <button
                        type="button"
                        onClick={onOpenTafsirSettings}
                        className="text-[0.74rem] font-bold text-[var(--mut)] hover:text-[var(--p2)]"
                      >
                        Ganti / Atur
                      </button>
                    )}
                  </div>
                  {loadingTafsirKey === cacheKey && !tafsirText ? (
                    <p className="text-[var(--mut)]">Memuat {activeTafsir.name}...</p>
                  ) : tafsirText ? (
                    <p
                      dir={activeTafsir.rtl ? 'rtl' : 'ltr'}
                      className={`whitespace-pre-line text-[var(--ink)] ${
                        activeTafsir.rtl ? 'text-right leading-[1.95]' : ''
                      }`}
                      style={activeTafsir.rtl ? { fontFamily: 'var(--ar)' } : undefined}
                    >
                      {tafsirText}
                    </p>
                  ) : (
                    <div className="flex items-center justify-between gap-2 text-[var(--mut)]">
                      <span>{activeTafsir.name} tidak dapat dimuat saat ini.</span>
                      <button
                        type="button"
                        onClick={() => void handleReloadTafsir(s)}
                        className="font-bold text-[var(--p2)] underline"
                      >
                        Muat ulang
                      </button>
                    </div>
                  )}
                </div>
              )}
            </article>
          </div>
        );
      })}
    </div>
  );
}

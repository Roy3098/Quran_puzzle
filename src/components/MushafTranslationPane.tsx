import { useEffect, useMemo, useState } from 'react';
import {
  fetchSurahTafsir,
  fetchSurahTranslation,
  type SurahTranslationData,
} from '../services/quranTextApi';
import { AR, BSM, PSU, pageAyahs, sName } from '../utils/quran';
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
}: MushafTranslationPaneProps) {
  const ayahs = useMemo(() => pageAyahs(page), [page]);
  const surahsOnPage = useMemo(() => PSU[page] || [], [page]);

  const [translations, setTranslations] = useState<Record<number, SurahTranslationData>>({});
  const [loadingTrans, setLoadingTrans] = useState(false);
  const [transError, setTransError] = useState(false);
  const [retryTick, setRetryTick] = useState(0);

  const [tafsirBySurah, setTafsirBySurah] = useState<Record<number, Record<number, string>>>({});
  const [loadingTafsirSurah, setLoadingTafsirSurah] = useState<number | null>(null);
  const [openTafsirKey, setOpenTafsirKey] = useState<string | null>(null);
  const [showLatin, setShowLatin] = useState(false);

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

  const handleToggleTafsir = async (s: number, a: number) => {
    const key = `${s}:${a}`;
    if (openTafsirKey === key) {
      setOpenTafsirKey(null);
      return;
    }
    setOpenTafsirKey(key);
    if (tafsirBySurah[s]) return;

    setLoadingTafsirSurah(s);
    try {
      const map = await fetchSurahTafsir(s);
      setTafsirBySurah((prev) => ({ ...prev, [s]: map }));
    } catch {
      // Handled smoothly in inline panel
    } finally {
      setLoadingTafsirSurah((cur) => (cur === s ? null : cur));
    }
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Compact reading bar inside translation mode */}
      <div className="flex items-center justify-between gap-2 px-1">
        <span className="text-[0.76rem] font-semibold text-[var(--mut)]">
          Terjemah &amp; Tafsir Kemenag RI
        </span>
        <button
          type="button"
          onClick={() => setShowLatin((v) => !v)}
          className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-[0.76rem] font-bold transition-colors ${
            showLatin
              ? 'bg-[var(--soft)] border-[var(--p)] text-[var(--p2)]'
              : 'bg-[var(--card)] border-[var(--line)] text-[var(--mut)]'
          }`}
        >
          <Icon name="type" />
          {showLatin ? 'Latin Aktif' : 'Tampilkan Latin'}
        </button>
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
        const isTafsirOpen = openTafsirKey === key;
        const tafsirText = tafsirBySurah[s]?.[a];
        const isBlurred =
          isMemorizeMasked &&
          revealedAyahKey !== key &&
          !(isAudioPlaying && isCurrentAudio);

        return (
          <div key={key} className="flex flex-col gap-2.5">
            {a === 1 && (
              <div className="rounded-[20px] border border-[#c9a54a]/50 bg-[var(--soft)] px-4 py-3 text-center shadow-[var(--sh)]">
                <div className="flex items-center justify-center gap-2 flex-wrap">
                  <b className="text-[1rem] font-extrabold text-[var(--ink)]">{sName(s)}</b>
                  <span className="text-[0.8rem] text-[var(--mut)]">·</span>
                  <span
                    className="text-[1.35rem] leading-none"
                    style={{ fontFamily: 'var(--ar)', direction: 'rtl' }}
                  >
                    سورة {AR[s - 1]}
                  </span>
                </div>
                {surahData && (
                  <p className="text-[0.76rem] text-[var(--mut)] mt-0.5">
                    {surahData.arti} · {surahData.tempatTurun} · {surahData.jumlahAyat} ayat
                  </p>
                )}
                {s !== 1 && s !== 9 && (
                  <p
                    className="mt-2 pt-2 border-t border-[var(--line)] text-[1.4rem] leading-[1.9] text-[var(--ink)]"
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
              className={`rounded-[20px] border p-3.5 sm:p-4 shadow-[var(--sh)] transition-colors ${
                isCurrentAudio
                  ? 'border-[var(--p)] bg-[var(--soft)]'
                  : 'border-[var(--line)] bg-[var(--card)]'
              }`}
            >
              {/* Header Strip */}
              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[var(--line)]/70">
                <span className="inline-flex items-center gap-1.5 text-[0.82rem] font-extrabold text-[var(--p2)] tabular">
                  <span className="grid place-items-center min-w-[34px] h-7 px-2 rounded-lg bg-[var(--soft)] border border-[var(--p)]/30">
                    {s}:{a}
                  </span>
                  <span className="text-[var(--mut)] font-semibold truncate">{sName(s)}</span>
                </span>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onPlayAyah(s, a)}
                    aria-label={isCurrentAudio && isAudioPlaying ? 'Jeda ayat' : `Putar ayat ${s}:${a}`}
                    className={`inline-flex items-center gap-1 min-h-[34px] px-2.5 rounded-xl border text-[0.76rem] font-bold transition-colors ${
                      isCurrentAudio && isAudioPlaying
                        ? 'bg-[var(--deep)] text-white border-[var(--deep)]'
                        : 'bg-[var(--bg)] text-[var(--ink)] border-[var(--line)] hover:border-[var(--p)]'
                    }`}
                  >
                    <Icon name={isCurrentAudio && isAudioPlaying ? 'pause' : 'play'} />
                    {isCurrentAudio && isAudioPlaying ? 'Jeda' : 'Dengar'}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleToggleTafsir(s, a)}
                    aria-expanded={isTafsirOpen}
                    className={`inline-flex items-center gap-1 min-h-[34px] px-2.5 rounded-xl border text-[0.76rem] font-bold transition-colors ${
                      isTafsirOpen
                        ? 'bg-[var(--p)] text-white border-[var(--p)]'
                        : 'bg-[var(--bg)] text-[var(--p2)] border-[var(--line)] hover:border-[var(--p)]'
                    }`}
                  >
                    <Icon name="book" />
                    {isTafsirOpen ? 'Tutup' : 'Tafsir'}
                  </button>
                </div>
              </div>

              {/* Arabic Text */}
              <p
                onClick={isMemorizeMasked ? () => onTogglePeekAyah(key) : undefined}
                className={`mt-3 text-right leading-[2.15] text-[var(--ink)] transition-all ${
                  isBlurred ? 'blur-mem select-none cursor-pointer' : ''
                }`}
                style={{
                  fontFamily: 'var(--ar)',
                  fontSize: 'calc(clamp(1.45rem, 5.2vw, 1.9rem) * var(--fs, 1))',
                  direction: 'rtl',
                }}
              >
                {ayah.t}
              </p>

              {/* Optional Transliteration */}
              {showLatin && ayahTrans?.teksLatin && (
                <p className="mt-2 text-[0.84rem] italic text-[var(--p2)] leading-relaxed">
                  {ayahTrans.teksLatin}
                </p>
              )}

              {/* Indonesian Translation */}
              <div className="mt-2.5 text-[0.9rem] sm:text-[0.94rem] text-[var(--ink)] leading-relaxed">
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

              {/* Inline Tafsir Panel */}
              {isTafsirOpen && (
                <div className="mt-3 rounded-xl border border-[var(--line)] bg-[var(--bg)] p-3.5 text-[0.86rem] leading-relaxed">
                  <div className="flex items-center justify-between gap-2 mb-2 pb-1.5 border-b border-[var(--line)]">
                    <b className="text-[0.84rem] font-extrabold text-[var(--p2)]">
                      Tafsir Kemenag · {sName(s)} Ayat {a}
                    </b>
                  </div>
                  {loadingTafsirSurah === s && !tafsirText ? (
                    <p className="text-[var(--mut)]">Memuat tafsir ayat...</p>
                  ) : tafsirText ? (
                    <p className="whitespace-pre-line text-[var(--ink)]">{tafsirText}</p>
                  ) : (
                    <div className="flex items-center justify-between gap-2 text-[var(--mut)]">
                      <span>Tafsir tidak dapat dimuat saat ini.</span>
                      <button
                        type="button"
                        onClick={() => {
                          setOpenTafsirKey(null);
                          window.setTimeout(() => void handleToggleTafsir(s, a), 50);
                        }}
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

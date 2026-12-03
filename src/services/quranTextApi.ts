import { getTafsirSourceMeta, type TafsirSourceId } from '../utils/tafsirPrefs';

export interface AyahTranslationEntry {
  nomorAyat: number;
  teksLatin: string;
  teksIndonesia: string;
}

export interface SurahTranslationData {
  nomor: number;
  arti: string;
  tempatTurun: string;
  jumlahAyat: number;
  ayatByNumber: Record<number, AyahTranslationEntry>;
}

const translationCache = new Map<number, SurahTranslationData>();
const translationInFlight = new Map<number, Promise<SurahTranslationData>>();

const tafsirCache = new Map<string, Record<number, string>>();
const tafsirInFlight = new Map<string, Promise<Record<number, string>>>();

function cleanTafsirText(raw: string): string {
  return raw
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\/\s*(p|div|li|h[1-6])\s*>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export async function fetchSurahTranslation(surah: number): Promise<SurahTranslationData> {
  const cached = translationCache.get(surah);
  if (cached) return cached;

  const existing = translationInFlight.get(surah);
  if (existing) return existing;

  const promise = fetch(`https://equran.id/api/v2/surat/${surah}`)
    .then(async (res) => {
      if (!res.ok) throw new Error(`Gagal memuat terjemahan (${res.status})`);
      const json = (await res.json()) as {
        data?: {
          nomor: number;
          arti: string;
          tempatTurun: string;
          jumlahAyat: number;
          ayat: AyahTranslationEntry[];
        };
      };
      if (!json?.data?.ayat) throw new Error('Data terjemahan tidak tersedia');

      const ayatByNumber: Record<number, AyahTranslationEntry> = {};
      for (const item of json.data.ayat) {
        ayatByNumber[item.nomorAyat] = {
          nomorAyat: item.nomorAyat,
          teksLatin: item.teksLatin,
          teksIndonesia: item.teksIndonesia,
        };
      }

      const result: SurahTranslationData = {
        nomor: json.data.nomor,
        arti: json.data.arti,
        tempatTurun: json.data.tempatTurun,
        jumlahAyat: json.data.jumlahAyat,
        ayatByNumber,
      };
      translationCache.set(surah, result);
      return result;
    })
    .finally(() => {
      translationInFlight.delete(surah);
    });

  translationInFlight.set(surah, promise);
  return promise;
}

interface RawTafsirItem {
  ayah?: number;
  text?: string;
}

export async function fetchSurahTafsir(
  surah: number,
  sourceId: TafsirSourceId = 'ibn_katsir',
): Promise<Record<number, string>> {
  const source = getTafsirSourceMeta(sourceId);
  const cacheKey = `${source.id}:${surah}`;

  const cached = tafsirCache.get(cacheKey);
  if (cached) return cached;

  const existing = tafsirInFlight.get(cacheKey);
  if (existing) return existing;

  const url = source.localDir
    ? `${source.localDir}/${surah}.json`
    : `https://cdn.jsdelivr.net/gh/spa5k/tafsir_api@main/tafsir/${source.slug}/${surah}.json`;

  const promise = fetch(url)
    .then(async (res) => {
      if (!res.ok) throw new Error(`Gagal memuat ${source.name} (${res.status})`);
      const json = (await res.json()) as
        | Record<string, string>
        | RawTafsirItem[]
        | { ayahs?: RawTafsirItem[] };

      const map: Record<number, string> = {};
      if (source.localDir && json && !Array.isArray(json) && !('ayahs' in json)) {
        for (const [k, v] of Object.entries(json as Record<string, string>)) {
          const ayahNum = Number(k);
          if (Number.isFinite(ayahNum) && typeof v === 'string' && v.trim()) {
            map[ayahNum] = cleanTafsirText(v);
          }
        }
      } else {
        const items = Array.isArray(json)
          ? json
          : Array.isArray((json as { ayahs?: RawTafsirItem[] })?.ayahs)
            ? (json as { ayahs: RawTafsirItem[] }).ayahs
            : [];
        for (const item of items) {
          if (typeof item.ayah === 'number' && typeof item.text === 'string' && item.text.trim()) {
            map[item.ayah] = cleanTafsirText(item.text);
          }
        }
      }

      if (Object.keys(map).length === 0) {
        throw new Error(`Data ${source.name} kosong`);
      }
      tafsirCache.set(cacheKey, map);
      return map;
    })
    .finally(() => {
      tafsirInFlight.delete(cacheKey);
    });

  tafsirInFlight.set(cacheKey, promise);
  return promise;
}

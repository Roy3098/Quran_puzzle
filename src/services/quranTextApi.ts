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

const tafsirCache = new Map<number, Record<number, string>>();
const tafsirInFlight = new Map<number, Promise<Record<number, string>>>();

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

export async function fetchSurahTafsir(surah: number): Promise<Record<number, string>> {
  const cached = tafsirCache.get(surah);
  if (cached) return cached;

  const existing = tafsirInFlight.get(surah);
  if (existing) return existing;

  const promise = fetch(`https://equran.id/api/v2/tafsir/${surah}`)
    .then(async (res) => {
      if (!res.ok) throw new Error(`Gagal memuat tafsir (${res.status})`);
      const json = (await res.json()) as {
        data?: {
          tafsir?: { ayat: number; teks: string }[];
        };
      };
      if (!json?.data?.tafsir) throw new Error('Data tafsir tidak tersedia');

      const map: Record<number, string> = {};
      for (const item of json.data.tafsir) {
        map[item.ayat] = item.teks;
      }
      tafsirCache.set(surah, map);
      return map;
    })
    .finally(() => {
      tafsirInFlight.delete(surah);
    });

  tafsirInFlight.set(surah, promise);
  return promise;
}

import { useEffect, useState } from 'react';

export type TafsirFontSize = 'sm' | 'md' | 'lg';

export type TafsirSourceId =
  | 'ibn_katsir'
  | 'as_sadi'
  | 'al_mukhtasar'
  | 'al_jalalayn'
  | 'quraish_shihab'
  | 'ibn_katsir_en'
  | 'ibn_katsir_ar'
  | 'al_muyassar'
  | 'al_qurtubi';

export interface TafsirSourceMeta {
  id: TafsirSourceId;
  localDir?: string;
  slug?: string;
  name: string;
  shortName: string;
  author: string;
  langLabel: string;
  rtl: boolean;
  description: string;
}

export const TAFSIR_SOURCES: TafsirSourceMeta[] = [
  {
    id: 'ibn_katsir',
    localDir: '/tafsir/ibnu-katsir',
    name: 'Tafsir Ibnu Katsir',
    shortName: 'Ibnu Katsir',
    author: 'Al-Hafizh Ibnu Katsir',
    langLabel: 'Indonesia',
    rtl: false,
    description: 'Tafsir bil ma’tsur klasik berbahasa Indonesia berbasis Al-Qur’an dan hadits.',
  },
  {
    id: 'as_sadi',
    slug: 'id-tafsir-as-saadi',
    name: 'Tafsir As-Sa’di',
    shortName: 'As-Sa’di',
    author: 'Syaikh Abdurrahman As-Sa’di',
    langLabel: 'Indonesia',
    rtl: false,
    description: 'Penjelasan makna ayat yang jernih, lembut, dan mudah dipahami.',
  },
  {
    id: 'al_mukhtasar',
    slug: 'indonesian-mokhtasar',
    name: 'Tafsir Al-Mukhtasar',
    shortName: 'Al-Mukhtasar',
    author: 'Pusat Studi Tafsir Al-Qur’an',
    langLabel: 'Indonesia',
    rtl: false,
    description: 'Ringkasan tafsir ayat per ayat dalam bahasa Indonesia yang ringkas.',
  },
  {
    id: 'al_jalalayn',
    localDir: '/tafsir/jalalain',
    name: 'Tafsir Al-Jalalayn',
    shortName: 'Al-Jalalayn',
    author: 'Imam Al-Mahalli & As-Suyuthi',
    langLabel: 'Indonesia',
    rtl: false,
    description: 'Tafsir klasik padat makna karya dua ulama besar dalam bahasa Indonesia.',
  },
  {
    id: 'quraish_shihab',
    localDir: '/tafsir/quraish-shihab',
    name: 'Tafsir Al-Mishbah (Quraish Shihab)',
    shortName: 'Quraish Shihab',
    author: 'M. Quraish Shihab',
    langLabel: 'Indonesia',
    rtl: false,
    description: 'Tafsir kontemporer Indonesia yang kontekstual dan menyentuh kehidupan sehari-hari.',
  },
  {
    id: 'ibn_katsir_en',
    slug: 'en-tafisr-ibn-kathir',
    name: 'Tafsir Ibn Kathir',
    shortName: 'Ibn Kathir (EN)',
    author: 'Al-Hafizh Ibnu Katsir',
    langLabel: 'Inggris',
    rtl: false,
    description: 'Edisi ringkas Tafsir Ibnu Katsir dalam bahasa Inggris.',
  },
  {
    id: 'ibn_katsir_ar',
    slug: 'ar-tafsir-ibn-kathir',
    name: 'Tafsir Ibnu Katsir (Arab)',
    shortName: 'Ibnu Katsir (Arab)',
    author: 'Al-Hafizh Ibnu Katsir',
    langLabel: 'Arab',
    rtl: true,
    description: 'Teks kitab asli Tafsir Al-Qur’an Al-‘Azhim berbahasa Arab.',
  },
  {
    id: 'al_muyassar',
    slug: 'ar-tafsir-muyassar',
    name: 'Tafsir Al-Muyassar',
    shortName: 'Al-Muyassar',
    author: 'Kompleks Al-Qur’an Raja Fahd',
    langLabel: 'Arab',
    rtl: true,
    description: 'Tafsir bahasa Arab kontemporer yang ringkas dan mudah dicerna.',
  },
  {
    id: 'al_qurtubi',
    slug: 'ar-tafseer-al-qurtubi',
    name: 'Tafsir Al-Qurtubi',
    shortName: 'Al-Qurtubi',
    author: 'Imam Al-Qurtubi',
    langLabel: 'Arab',
    rtl: true,
    description: 'Tafsir klasik mendalam mengenai hukum dan hikmah ayat.',
  },
];

const VALID_TAFSIR_IDS = new Set<string>(TAFSIR_SOURCES.map((item) => item.id));

export function getTafsirSourceMeta(id?: string): TafsirSourceMeta {
  return TAFSIR_SOURCES.find((item) => item.id === id) ?? TAFSIR_SOURCES[0];
}

export interface TafsirSettings {
  enabled: boolean;
  source: TafsirSourceId;
  autoExpand: boolean;
  fontSize: TafsirFontSize;
  showTranslation: boolean;
  showLatinDefault: boolean;
  showSourceMeta: boolean;
}

export const DEF_TAFSIR_SETTINGS: TafsirSettings = {
  enabled: true,
  source: 'ibn_katsir',
  autoExpand: false,
  fontSize: 'md',
  showTranslation: true,
  showLatinDefault: false,
  showSourceMeta: true,
};

const STORAGE_KEY = 'qp_tafsir_cfg_v1';
const CHANGE_EVENT = 'qp-tafsir-cfg-changed';

export function loadTafsirSettings(): TafsirSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEF_TAFSIR_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<TafsirSettings>;
    const source =
      typeof parsed.source === 'string' && VALID_TAFSIR_IDS.has(parsed.source)
        ? (parsed.source as TafsirSourceId)
        : DEF_TAFSIR_SETTINGS.source;
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : DEF_TAFSIR_SETTINGS.enabled,
      source,
      autoExpand:
        typeof parsed.autoExpand === 'boolean'
          ? parsed.autoExpand
          : DEF_TAFSIR_SETTINGS.autoExpand,
      fontSize:
        parsed.fontSize === 'sm' || parsed.fontSize === 'md' || parsed.fontSize === 'lg'
          ? parsed.fontSize
          : DEF_TAFSIR_SETTINGS.fontSize,
      showTranslation:
        typeof parsed.showTranslation === 'boolean'
          ? parsed.showTranslation
          : DEF_TAFSIR_SETTINGS.showTranslation,
      showLatinDefault:
        typeof parsed.showLatinDefault === 'boolean'
          ? parsed.showLatinDefault
          : DEF_TAFSIR_SETTINGS.showLatinDefault,
      showSourceMeta:
        typeof parsed.showSourceMeta === 'boolean'
          ? parsed.showSourceMeta
          : DEF_TAFSIR_SETTINGS.showSourceMeta,
    };
  } catch {
    return DEF_TAFSIR_SETTINGS;
  }
}

export function saveTafsirSettings(next: TafsirSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent<TafsirSettings>(CHANGE_EVENT, { detail: next }));
  } catch {
    // Ignore storage errors
  }
}

export function useTafsirSettings(): [
  TafsirSettings,
  (patch: Partial<TafsirSettings>) => void,
  () => void,
] {
  const [settings, setSettings] = useState<TafsirSettings>(() => loadTafsirSettings());

  useEffect(() => {
    const onCustomChange = (e: Event) => {
      const detail = (e as CustomEvent<TafsirSettings>).detail;
      if (detail) setSettings(detail);
      else setSettings(loadTafsirSettings());
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) setSettings(loadTafsirSettings());
    };
    window.addEventListener(CHANGE_EVENT, onCustomChange);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(CHANGE_EVENT, onCustomChange);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const update = (patch: Partial<TafsirSettings>) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    saveTafsirSettings(next);
  };

  const reset = () => {
    setSettings(DEF_TAFSIR_SETTINGS);
    saveTafsirSettings(DEF_TAFSIR_SETTINGS);
  };

  return [settings, update, reset];
}

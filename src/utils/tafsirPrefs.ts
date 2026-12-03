import { useEffect, useState } from 'react';

export type TafsirFontSize = 'sm' | 'md' | 'lg';

export interface TafsirSettings {
  enabled: boolean;
  autoExpand: boolean;
  fontSize: TafsirFontSize;
  showTranslation: boolean;
  showLatinDefault: boolean;
  showSourceMeta: boolean;
}

export const DEF_TAFSIR_SETTINGS: TafsirSettings = {
  enabled: true,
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
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : DEF_TAFSIR_SETTINGS.enabled,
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

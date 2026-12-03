import {
  DEF_TAFSIR_SETTINGS,
  TAFSIR_SOURCES,
  type TafsirFontSize,
  type TafsirSettings,
} from '../utils/tafsirPrefs';
import { Icon } from './Icons';

interface TafsirSettingsModalProps {
  open: boolean;
  onClose: () => void;
  settings: TafsirSettings;
  onUpdate: (patch: Partial<TafsirSettings>) => void;
  onReset: () => void;
}

const FONT_SIZES: [TafsirFontSize, string][] = [
  ['sm', 'Kecil'],
  ['md', 'Sedang'],
  ['lg', 'Besar'],
];

export function TafsirSettingsModal({
  open,
  onClose,
  settings,
  onUpdate,
  onReset,
}: TafsirSettingsModalProps) {
  if (!open) return null;

  const ToggleRow = ({
    label,
    desc,
    checked,
    onToggle,
  }: {
    label: string;
    desc: string;
    checked: boolean;
    onToggle: () => void;
  }) => (
    <div className="flex items-center justify-between gap-3 py-2.5 border-b border-[var(--line)] last:border-b-0">
      <div className="min-w-0">
        <b className="block text-[0.9rem] font-extrabold leading-snug">{label}</b>
        <span className="block text-[0.76rem] text-[var(--mut)] leading-snug mt-0.5">{desc}</span>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={onToggle}
        className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors ${
          checked ? 'bg-[#528807]' : 'bg-[var(--line)]'
        }`}
      >
        <span
          className={`inline-block h-6 w-6 rounded-full bg-white shadow-sm transition-transform ${
            checked ? 'translate-x-5' : 'translate-x-0'
          }`}
        />
      </button>
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tafsir-settings-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-[var(--card)] text-[var(--ink)] w-full sm:max-w-[460px] max-h-[90dvh] rounded-t-[28px] sm:rounded-[28px] flex flex-col shadow-2xl border border-[var(--line)] overflow-hidden">
        <div
          className="w-10 h-1 rounded-full bg-[var(--line)] mx-auto mt-2.5 sm:hidden shrink-0"
          aria-hidden="true"
        />
        <div className="flex items-center justify-between px-5 pt-3.5 sm:pt-4 pb-2.5 border-b border-[var(--line)] shrink-0">
          <div>
            <h3 id="tafsir-settings-title" className="text-[1.1rem] font-extrabold">
              Pengaturan Tafsir &amp; Terjemah
            </h3>
            <p className="text-[0.76rem] text-[var(--mut)]">
              Pilih kitab tafsir (default Ibnu Katsir Indonesia) dan tampilan bacaan
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pengaturan tafsir"
            className="grid place-items-center w-10 h-10 -mr-1.5 rounded-full text-[var(--mut)] hover:bg-[var(--soft)] hover:text-[var(--ink)]"
          >
            <Icon name="close" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-3 flex flex-col gap-3.5">
          {/* Pilihan Kitab Tafsir */}
          <div className="flex flex-col gap-2">
            <span className="text-[0.86rem] font-extrabold">Pilih Kitab Tafsir</span>
            <div className="grid grid-cols-1 gap-2">
              {TAFSIR_SOURCES.map((src) => {
                const selected = settings.source === src.id;
                return (
                  <button
                    key={src.id}
                    type="button"
                    onClick={() => onUpdate({ source: src.id, enabled: true })}
                    className={`flex items-start justify-between gap-2.5 rounded-2xl border px-3.5 py-2.5 text-left min-h-[48px] transition-colors ${
                      selected
                        ? 'border-[#528807] bg-[var(--soft)] shadow-xs'
                        : 'border-[var(--line)] bg-[var(--bg)] hover:border-[#7cb518]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <b className="text-[0.88rem] font-extrabold text-[var(--ink)]">
                          {src.name}
                        </b>
                        {src.id === 'ibn_katsir' && (
                          <span className="rounded-lg bg-[#528807] px-1.5 py-0.5 text-[0.68rem] font-extrabold text-white">
                            Default
                          </span>
                        )}
                        <span className="rounded-lg border border-[var(--line)] bg-[var(--card)] px-1.5 py-0.5 text-[0.68rem] font-bold text-[var(--mut)]">
                          {src.langLabel}
                        </span>
                      </div>
                      <span className="block text-[0.74rem] text-[var(--mut)] mt-0.5 leading-snug">
                        {src.author} · {src.description}
                      </span>
                    </div>
                    <span
                      className={`mt-0.5 grid place-items-center w-6 h-6 rounded-full border shrink-0 ${
                        selected
                          ? 'bg-[#528807] border-[#3c6704] text-white'
                          : 'border-[var(--line)] bg-[var(--card)] text-transparent'
                      }`}
                      aria-hidden="true"
                    >
                      <Icon name="check" />
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] px-3.5 py-1">
            <ToggleRow
              label="Tampilkan Terjemah Indonesia"
              desc="Menampilkan terjemahan bahasa Indonesia di bawah setiap ayat"
              checked={settings.showTranslation}
              onToggle={() => onUpdate({ showTranslation: !settings.showTranslation })}
            />
            <ToggleRow
              label="Aktifkan Fitur Tafsir"
              desc="Menampilkan tombol Tafsir pada kartu setiap ayat"
              checked={settings.enabled}
              onToggle={() => onUpdate({ enabled: !settings.enabled })}
            />
            <ToggleRow
              label="Buka Tafsir Otomatis"
              desc="Langsung menampilkan panel tafsir pada ayat yang terbuka"
              checked={settings.autoExpand}
              onToggle={() =>
                onUpdate({
                  autoExpand: !settings.autoExpand,
                  enabled: !settings.autoExpand ? true : settings.enabled,
                })
              }
            />
            <ToggleRow
              label="Tampilkan Latin Secara Default"
              desc="Selalu munculkan bacaan transliterasi Latin saat membuka mode Terjemah"
              checked={settings.showLatinDefault}
              onToggle={() => onUpdate({ showLatinDefault: !settings.showLatinDefault })}
            />
            <ToggleRow
              label="Info Surat (Arti &amp; Jumlah Ayat)"
              desc="Menampilkan keterangan arti surat dan tempat turun pada awal surat"
              checked={settings.showSourceMeta}
              onToggle={() => onUpdate({ showSourceMeta: !settings.showSourceMeta })}
            />
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-[0.86rem] font-extrabold">Ukuran Teks Tafsir &amp; Terjemah</span>
            <div className="grid grid-cols-3 gap-2">
              {FONT_SIZES.map(([sizeKey, label]) => {
                const active = settings.fontSize === sizeKey;
                return (
                  <button
                    key={sizeKey}
                    type="button"
                    onClick={() => onUpdate({ fontSize: sizeKey })}
                    className={`q-chip text-center ${active ? 'on' : ''}`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-[var(--line)] bg-[var(--card)] flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onReset}
            disabled={JSON.stringify(settings) === JSON.stringify(DEF_TAFSIR_SETTINGS)}
            className="q-btn ghost flex-1 min-h-[44px]"
          >
            Reset
          </button>
          <button type="button" onClick={onClose} className="q-btn flex-1 min-h-[44px] text-white">
            Selesai
          </button>
        </div>
      </div>
    </div>
  );
}

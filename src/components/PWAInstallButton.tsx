import React, { useState } from 'react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import { Icon } from './Icons';

interface PWAInstallButtonProps {
  compact?: boolean;
  fullWidth?: boolean;
  showGuideWhenUnavailable?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  fullWidth = false,
  showGuideWhenUnavailable = false,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    if (!showGuideWhenUnavailable) return null;
    return (
      <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#528807] shadow-[0_2px_0_#3c6704] px-3 py-1.5 text-[0.78rem] font-extrabold text-white">
        <Icon name="checkc" />
        Terpasang sebagai Aplikasi
      </span>
    );
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`q-btn text-white ${
          compact ? 'min-h-[36px] px-3 py-1.5 text-[0.78rem] rounded-xl' : ''
        } ${fullWidth ? 'w-full' : ''}`}
      >
        <Icon name="download" />
        {compact ? 'Pasang App' : 'Pasang Aplikasi (PWA)'}
      </button>
    );
  }

  if (isIOS || showGuideWhenUnavailable) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowGuide(true)}
          className={`inline-flex items-center justify-center gap-1.5 rounded-2xl border border-[var(--line)] bg-[var(--card)] font-extrabold text-[var(--ink)] hover:border-[var(--p)] transition-colors ${
            compact
              ? 'min-h-[36px] px-2.5 py-1 text-[0.76rem] rounded-xl'
              : 'min-h-[42px] px-3.5 py-2 text-[0.84rem]'
          } ${fullWidth ? 'w-full' : ''}`}
        >
          <Icon name="smartphone" className="text-[var(--p2)]" />
          {isIOS ? 'Pasang di iOS' : 'Cara Pasang App'}
        </button>

        {showGuide && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-guide-title"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowGuide(false);
            }}
          >
            <div className="w-full sm:max-w-sm rounded-t-[26px] sm:rounded-[26px] bg-[var(--card)] text-[var(--ink)] border border-[var(--line)] p-5 shadow-2xl">
              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[var(--line)]">
                <h3 id="pwa-guide-title" className="text-[1.08rem] font-extrabold">
                  {isIOS ? 'Pasang di iPhone / iPad' : 'Pasang Quran Puzzle'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  aria-label="Tutup panduan pasang aplikasi"
                  className="grid place-items-center w-9 h-9 rounded-full text-[var(--mut)] hover:bg-[var(--soft)]"
                >
                  <Icon name="close" />
                </button>
              </div>
              <div className="mt-3 text-[0.88rem] text-[var(--mut)] leading-relaxed space-y-2">
                {isIOS ? (
                  <>
                    <p>
                      1. Ketuk tombol <strong className="text-[var(--ink)]">Bagikan (Share)</strong>{' '}
                      pada bilah browser Safari.
                    </p>
                    <p>
                      2. Gulir ke bawah lalu pilih{' '}
                      <strong className="text-[var(--ink)]">Tambah ke Layar Utama</strong>.
                    </p>
                  </>
                ) : (
                  <>
                    <p>
                      1. Buka menu browser (ikon tiga titik atau ikon pasang di bilah alamat).
                    </p>
                    <p>
                      2. Pilih <strong className="text-[var(--ink)]">Pasang Aplikasi / Install App</strong>{' '}
                      agar Quran Puzzle dapat diakses langsung seperti aplikasi native dan tetap
                      berjalan saat offline.
                    </p>
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="q-btn w-full mt-4 text-white"
              >
                Mengerti
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-[86px] min-[900px]:bottom-4 left-3.5 sm:left-5 z-40 inline-flex items-center gap-2 rounded-2xl bg-[#d97706] px-3 py-2 text-[0.76rem] font-extrabold text-white shadow-lg border border-white/25"
    >
      <Icon name="wifioff" />
      <span>Mode Offline · Data tersimpan dipakai</span>
    </div>
  );
};

import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Terjadi kesalahan pada aplikasi.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      let friendly = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed && typeof parsed.error === 'string') {
          if (parsed.error.includes('Quota exceeded')) {
            friendly =
              'Kuota harian database Firestore telah tercapai dan akan direset besok.';
          } else if (parsed.error.includes('Missing or insufficient permissions')) {
            friendly =
              'Akses database ditolak oleh aturan keamanan. Pastikan akun terverifikasi.';
          } else {
            friendly = parsed.error;
          }
        }
      } catch {
        // Non-JSON error message
      }

      return (
        <div className="min-h-dvh flex items-center justify-center p-5 bg-[var(--bg)] text-[var(--ink)]">
          <div className="q-card max-w-md w-full text-center flex flex-col gap-3">
            <h2 className="text-[1.35rem] font-extrabold text-[var(--pink)]">
              Terjadi Gangguan Koneksi
            </h2>
            <p className="text-[0.92rem] text-[var(--mut)]">{friendly}</p>
            <button
              type="button"
              className="q-btn w-full"
              onClick={() => window.location.reload()}
            >
              Muat ulang halaman
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

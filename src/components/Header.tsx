import { HelpCircle, RotateCcw, ShieldCheck, Sparkles } from 'lucide-react';

interface HeaderProps {
  hasImage: boolean;
  onResetAll: () => void;
  onOpenHelp: () => void;
}

export function Header({ hasImage, onResetAll, onOpenHelp }: HeaderProps) {
  return (
    <header className="app-header">
      <div className="brand-group">
        <img src="/logo.svg" alt="Logo jinggel-jinggel" className="brand-logo" />
        <div className="brand-text">
          <h1 className="brand-title">
            jinggel-jinggel
            <Sparkles size={15} className="brand-sparkle" aria-hidden="true" />
          </h1>
          <p className="brand-subtitle">Editor pipi elastis &amp; animasi squish</p>
        </div>
      </div>

      <div className="header-actions">
        <span
          className="privacy-pill"
          title="Semua gambar diproses 100% lokal di browser Anda dan tidak dikirim ke server"
        >
          <ShieldCheck size={14} aria-hidden="true" />
          <span className="privacy-pill-text">100% Lokal &amp; Privat</span>
        </span>

        <button
          type="button"
          className="header-btn"
          onClick={onOpenHelp}
          aria-label="Buka panduan penggunaan"
        >
          <HelpCircle size={17} aria-hidden="true" />
          <span>Bantuan</span>
        </button>

        {hasImage && (
          <button
            type="button"
            className="header-btn header-btn-soft"
            onClick={onResetAll}
            aria-label="Reset gambar dan pengaturan"
          >
            <RotateCcw size={16} aria-hidden="true" />
            <span>Reset</span>
          </button>
        )}
      </div>
    </header>
  );
}

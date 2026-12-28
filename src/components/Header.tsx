import { useEffect, useState } from 'react';
import { Sparkles } from './Deco';
import { HelpCircle, Moon, Sun, RotateCcw, ShieldCheck, } from 'lucide-react';

interface HeaderProps {
  hasImage: boolean;
  onResetAll: () => void;
  onOpenHelp: () => void;
}

function useTheme() {
  const [dark, setDark] = useState(() => document.documentElement.dataset.theme === 'dark');
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    try { localStorage.setItem('tema', dark ? 'dark' : 'light'); } catch { /* abaikan */ }
  }, [dark]);
  return [dark, () => setDark((d) => !d)] as const;
}

export function Header({ hasImage, onResetAll, onOpenHelp }: HeaderProps) {
  const [dark, toggleTheme] = useTheme();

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
          onClick={toggleTheme}
          aria-label={dark ? 'Ganti ke mode terang' : 'Ganti ke mode gelap'}
        >
          {dark ? <Sun size={17} aria-hidden="true" /> : <Moon size={17} aria-hidden="true" />}
        </button>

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

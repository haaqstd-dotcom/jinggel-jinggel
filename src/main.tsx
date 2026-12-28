import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';
import './theme-neraka.css';

try {
  document.documentElement.dataset.theme = localStorage.getItem('tema') ?? 'light';
} catch {
  /* abaikan */
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);

if (import.meta.env.PROD && !('Capacitor' in window && (window as any).Capacitor.isNativePlatform()) && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

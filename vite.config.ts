import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

// Membuat sw.js saat build agar aplikasi bisa dibuka tanpa internet.
function serviceWorker(): Plugin {
  return {
    name: 'jinggel-sw',
    apply: 'build',
    generateBundle(_, bundle) {
      const files = [
        './', 'manifest.webmanifest', 'logo.svg', 'icon-192.png', 'icon-512.png',
        'samples/mochi-cat-neraka.svg', 'samples/pastel-bunny-neraka.svg', 'samples/chibi-bear-neraka.svg',
        'samples/mochi-cat.svg', 'samples/pastel-bunny.svg', 'samples/chibi-bear.svg',
        ...Object.keys(bundle).filter((f) => f !== 'index.html'),
      ];
      const version = Date.now().toString(36);
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: `const CACHE = 'jinggel-${version}';
const FILES = ${JSON.stringify(files)};
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(
    keys.filter((k) => k.startsWith('jinggel-') && k !== CACHE).map((k) => caches.delete(k))
  )).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request, { ignoreVary: true }).then((hit) => hit || fetch(e.request).then((res) => {
    if (/fonts\\.(googleapis|gstatic)\\.com/.test(e.request.url)) {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(e.request, copy));
    }
    return res;
  })));
});
`,
      });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), serviceWorker()],
  server: {
    port: 5173,
    open: false,
  },
});

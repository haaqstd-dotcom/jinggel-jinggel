# jinggel-jinggel

Aplikasi web editor gambar interaktif dengan efek pipi elastis (*squish*), *spring physics*, *wobble*, *auto bounce*, perekaman kanvas, dan export **PNG / GIF / MP4 (atau WebM fallback)** yang berjalan **100% lokal di browser**.

> Semua gambar diproses langsung di perangkat pengguna dan tidak pernah dikirim ke server mana pun.

## Fitur Utama

- **Upload Gambar**: Pilih file, drag-and-drop, atau tempel (`Ctrl+V`) untuk format **JPG, PNG, dan WebP** (maks. 15 MB, otomatis dioptimalkan jika sangat besar).
- **Contoh Karakter Siap Pakai**: Tersedia 3 ilustrasi pastel original (*Kucing Mochi*, *Kelinci Pastel*, *Beruang Chibi*) untuk langsung mencoba efek squish.
- **Place Area, Brush & Eraser**: Tandai titik pipi atau lukis/hapus area deformasi elastis dengan kuas lembut.
- **Deformasi Mesh & Spring Physics**: Mesh segitiga bertekstur pada Canvas 2D dengan falloff Gaussian, volume-preserving squish bulge, `stiffness`, `damping`, `mass`, `wobble`, dan `bounce`.
- **Preset Tekstur**: *Mochi Segar*, *Jeli Kenyal*, *Marshmallow*, dan *Ekstra Membal*.
- **Auto Bounce**: Putar animasi otomatis dengan pola *Bergantian*, *Dua Pipi*, atau *Joget* dilengkapi timeline fase.
- **Recording**: Rekam gerakan kanvas bersih (tanpa garis bantu/overlay) hingga 10 detik, plus tombol cepat **Auto 3d** dan preview loop langsung.
- **Export Media**:
  - **PNG**: Gambar diam dengan pilihan rasio (`Asli`, `1:1`, `4:5`, `16:9`, `9:16`) dan kualitas.
  - **GIF**: Encoder JavaScript lokal (`gifenc`) dengan progress bar dan looping otomatis.
  - **MP4 / WebM**: Menggunakan `MediaRecorder API` dengan deteksi otomatis format yang didukung browser, plus fallback **Urutan PNG**.
- **Multi-Touch & Responsif**: Mendukung mouse, stylus, dan layar sentuh (bisa menarik dua pipi bersamaan di ponsel/tablet).

## Struktur Folder

```text
jinggel-jinggel/
├── public/
│   ├── logo.svg
│   └── samples/
│       ├── mochi-cat.svg
│       ├── pastel-bunny.svg
│       └── chibi-bear.svg
├── src/
│   ├── components/
│   │   ├── Header.tsx
│   │   ├── UploadPhoto.tsx
│   │   ├── EditorCanvas.tsx
│   │   ├── Toolbar.tsx
│   │   ├── CheekControls.tsx
│   │   ├── RecordingPanel.tsx
│   │   └── ExportPanel.tsx
│   ├── engine/
│   │   ├── imageLoader.ts
│   │   ├── deformation.ts
│   │   ├── springPhysics.ts
│   │   ├── animation.ts
│   │   └── exportGif.ts
│   ├── hooks/
│   │   └── usePointerInteraction.ts
│   ├── types.ts
│   ├── gifenc.d.ts
│   ├── App.tsx
│   ├── main.tsx
│   └── styles.css
├── package.json
├── tsconfig.json
└── index.html
```

## Instalasi & Menjalankan Secara Lokal

```bash
cd jinggel-jinggel
npm install
npm run dev
```

Buka alamat lokal yang ditampilkan Vite (biasanya `http://localhost:5173`).

## Build Produksi

```bash
npm run build
npm run preview
```

Hasil build statis siap deploy berada di folder `dist/`.

## Deploy ke Vercel

1. Push folder `jinggel-jinggel` ke repository GitHub/GitLab/Bitbucket.
2. Buka Vercel → **Add New Project** → pilih repository.
3. Pastikan pengaturan:
   - **Framework Preset**: Vite
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
4. Klik **Deploy**.

Tidak membutuhkan backend maupun environment variable apa pun.

## Checklist Pengujian

- [x] Build TypeScript & Vite (`npm run build`) lolos tanpa error
- [ ] Upload gambar lokal (JPG/PNG/WebP), drag-and-drop, dan tempel `Ctrl+V`
- [ ] Pilih contoh karakter *Kucing Mochi*, *Kelinci Pastel*, *Beruang Chibi*
- [ ] Mode **Tarik** (mouse drag & lepas membal dengan spring physics)
- [ ] Mode **Area (Place)** menambah, menggeser, dan menghapus titik pipi
- [ ] Mode **Brush** dan **Eraser** mengubah area deformasi + **Undo**
- [ ] Slider *Softness*, *Squish*, *Wobble*, *Bounce*, *Area Size*, *Brush Width*, *Stiffness*, *Damping*, *Mass*
- [ ] **Auto Bounce** Start/Stop & ganti pola (*Bergantian*, *Dua Pipi*, *Joget*)
- [ ] **Recording** Start/Stop, tombol **Auto 3d**, dan preview rekaman
- [ ] Export **PNG**, **GIF** (progress bar), dan **MP4/WebM** (serta fallback browser)
- [ ] Tampilan responsif desktop & mobile

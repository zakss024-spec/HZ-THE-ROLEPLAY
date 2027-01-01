# ASTERRA ROLEPLAY

<img src="assets/brand/app-icon.svg" alt="Logo ASTERRA ROLEPLAY" width="96">

ASTERRA ROLEPLAY (ARP) adalah game roleplay kota 3D untuk **ASTERRA ROLEPLAY COMMUNITY**, dibuat dengan **Three.js**, **JavaScript**, **Supabase**, dan **Capacitor** (APK Android).

## Fitur saat ini

- Kota luas (10 × 10 blok) berwarna kalem: pusat pertokoan, perumahan, sawah, Kantor Polisi, Rumah Sakit, Pasar Rakyat, Masjid Raya, Markas TNI, dan alun-alun.
- 14 pilihan karakter pria dan wanita, warna baju, celana, dan rambut bisa diganti.
- Tekstur buatan sendiri (aspal, trotoar, rumput, dinding, kain) dan model membulat.
- Karakter beranimasi: jalan, lari, lompat, tidak tembus gedung.
- Kamera third-person yang bisa diputar dan di-zoom.
- Mobil yang bisa dinaiki dan dikendarai.
- Motor, warung, dan pos ronda.
- Kerja ojek dan kurir; upah dihitung dan disimpan di server (tabel `hz_players`).
- Peta kecil; ketuk untuk peta penuh dan pasang penanda tujuan.
- Efek suara asli (langkah, mesin, klakson, suasana), bisa dimatikan di Menu.
- Gaya karakter: lambai, duduk, joget, angkat tangan.
- Grafik otomatis menyesuaikan kemampuan HP.
- APK terkunci di posisi mendatar (landscape).
- Siang dan malam (1 hari game = 24 menit), jendela dan lampu jalan menyala.
- Warga berjalan dan lalu lintas kiri.
- Lapar dan haus; jajan di warung pakai uang hasil kerja.
- Perintah roleplay `/me` dan `/do`, dengan balon ucapan di atas kepala.
- Pemain lain terlihat bergerak (Supabase Realtime broadcast).
- Daftar dan masuk pakai username dan password (tanpa email), serta global chat. Akun lama tetap bisa masuk dengan emailnya. Password akun username tidak bisa dipulihkan.
- Karier berjenjang polisi, tentara, dan medis: latihan dulu, naik pangkat lewat tugas; XP dan gaji dihitung server (tabel `hz_careers`).
- Senjata 3D (pistol, SMG, senapan serbu, shotgun) dengan rekaman suara asli, hanya untuk yang sedang dinas atau latihan.
- Penjahat NPC (copet, perampok, geng) dengan warga yang melapor, mobil polisi bersirene, baku tembak, borgol, dan adegan sinematik. Kejadian ini berjalan di tiap perangkat (belum sama antar pemain).

## Kontrol

| Aksi | Keyboard | HP |
|---|---|---|
| Gerak / setir | WASD | Joystick |
| Lari | Shift | Tombol Lari |
| Lompat / rem tangan | Space | Tombol Lompat |
| Naik / turun mobil atau motor | F | Tombol Naik |
| Chat | T | Tombol Chat |
| Klakson | H | Tombol Klakson |
| Peta penuh | M | Ketuk peta kecil |
| Jajan di warung | E | Tombol Jajan |
| Ganti / simpan senjata | Q | Tombol Senjata |
| Tembak | J atau klik kanan | Tombol Tembak |
| Isi peluru | R | Tombol Isi |
| Borgol pelaku | G | Tombol Borgol |
| Kamera | Geser mouse, scroll untuk zoom | Geser layar |

## Menjalankan project

Versi web memakai ES modules dan CDN, jadi bisa dibuka langsung lewat GitHub Pages (Settings → Pages → Deploy from a branch → `main`, `/(root)`).

## Pendaftaran

Pendaftaran lewat Edge Function `daftar` (`supabase/functions/daftar`), dibatasi 5 akun per alamat internet per jam. Kunci admin hanya ada di server Supabase.

## APK Android

Workflow **Build APK** (`.github/workflows/android-apk.yml`) membuat `asterra-roleplay.apk` setiap ada push ke `main`. Unduh dari tab **Actions** → run terbaru → **Artifacts**.

Build sendiri (perlu Android Studio / Android SDK):

```bash
npm ci
npm run sync          # bundel web ke www/ lalu salin ke proyek Android
cd android && ./gradlew assembleDebug
```

APK ini build debug untuk uji coba. Untuk rilis resmi perlu keystore sendiri.

## Brand

Logo dibuat dari `tools/brand.mjs` (simbol, wordmark, ikon). Simbolnya huruf A yang sekaligus jalan, puncaknya menjadi bintang penunjuk arah. Warna: hijau `#1c5743`, kuning `#e8b62c`, hitam `#17191b`, putih `#ecebe4`.

`npm run brand` membuat ulang SVG, PNG, serta ikon dan splash Android.

Sumber dan lisensi model serta suara ada di [assets/CREDITS.md](assets/CREDITS.md).

## Supabase

Project Supabase: `bekmfbkuagqseophchcr`

Frontend memakai URL project dan **publishable key**. Publishable key memang boleh digunakan di browser; jangan pernah menaruh `service_role` atau secret key di frontend.

Tabel `public.global_chat` dan kebijakan RLS telah dibuat melalui migration Supabase. Realtime juga telah ditambahkan ke publication `supabase_realtime`.

## Catatan pengembangan

Ini masih tahap awal, bukan game open-world final. Inventori dan fitur lain akan dikembangkan bertahap. Jangan menganggap data game kompetitif aman hanya dari validasi client; posisi pemain lain saat ini dikirim langsung dari client, dan posisi mobil parkir belum disinkronkan; aturan ekonomi dan aksi penting nantinya perlu divalidasi server-side.

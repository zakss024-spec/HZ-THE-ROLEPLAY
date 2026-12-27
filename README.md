# HZ: The Roleplay

HZ: The Roleplay adalah prototype game roleplay 3D berbasis web yang dikembangkan dengan **Three.js**, **JavaScript**, **GitHub Pages**, dan **Supabase**.

## Fitur prototype saat ini

- Kota blok dengan jalan, gedung, taman, dan warna kalem.
- Tekstur buatan sendiri (aspal, trotoar, rumput, dinding, kain) dan model membulat.
- Karakter beranimasi: jalan, lari, lompat, tidak tembus gedung.
- Kamera third-person yang bisa diputar dan di-zoom.
- Mobil yang bisa dinaiki dan dikendarai.
- Motor, warung, dan pos ronda.
- Pilih warna baju, celana, dan rambut (tersimpan di akun).
- Kerja ojek dan kurir; upah dihitung dan disimpan di server (tabel `hz_players`).
- Peta kecil di pojok layar.
- Pemain lain terlihat bergerak (Supabase Realtime broadcast).
- Registrasi, login, dan global chat.

## Kontrol

| Aksi | Keyboard | HP |
|---|---|---|
| Gerak / setir | WASD | Joystick |
| Lari | Shift | Tombol Lari |
| Lompat / rem tangan | Space | Tombol Lompat |
| Naik / turun mobil atau motor | F | Tombol Naik |
| Chat | T | Tombol Chat |
| Kamera | Geser mouse, scroll untuk zoom | Geser layar |

## Menjalankan project

Project ini menggunakan browser ES modules dan CDN, jadi tidak memerlukan proses build.

1. Buka repository di GitHub.
2. Masuk ke **Settings → Pages**.
3. Pada **Build and deployment**, pilih **Deploy from a branch**.
4. Pilih branch `main` dan folder `/(root)`, lalu simpan.
5. Buka URL GitHub Pages setelah proses deploy selesai.

## Supabase

Project Supabase: `bekmfbkuagqseophchcr`

Frontend memakai URL project dan **publishable key**. Publishable key memang boleh digunakan di browser; jangan pernah menaruh `service_role` atau secret key di frontend.

Tabel `public.global_chat` dan kebijakan RLS telah dibuat melalui migration Supabase. Realtime juga telah ditambahkan ke publication `supabase_realtime`.

## Catatan pengembangan

Ini masih tahap awal, bukan game open-world final. Inventori dan fitur lain akan dikembangkan bertahap. Jangan menganggap data game kompetitif aman hanya dari validasi client; posisi pemain lain saat ini dikirim langsung dari client, dan posisi mobil parkir belum disinkronkan; aturan ekonomi dan aksi penting nantinya perlu divalidasi server-side.

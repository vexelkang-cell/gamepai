# Game Serang dan Bertahan

Migrasi bertahap dari halaman room utama ke folder game mandiri.

## Struktur modul

- `config.js` — konfigurasi game yang sudah tersedia.
- `game.js` — mesin arena: menggambar pemain, skor, perisai, animasi serangan, zoom/pan, dan input sentuh. Modul menerima state dan callback melalui dependency injection; tidak mengelola sesi atau endpoint room.
- `controller.js` — adapter room/API: mengambil data arena dari `/quiz/arena`, mengirim aksi ke `/quiz/power`, mengelola retry/refresh, dan meminta halaman room memulihkan soal.
- `style.css` — seluruh gaya visual arena.

## Tanggung jawab halaman room

`vexel-quiz/murid/masuk/index.html` tetap mengelola login, sesi, lifecycle room, WebSocket/heartbeat, soal, jawaban, dan hasil ujian. Halaman ini menginisialisasi dua modul melalui adapter dan menyediakan dependency/callback yang diperlukan.

## Batas keselamatan

1. Balapan Siput tidak disentuh dan tetap berada di `vexel-quiz/games/siput/`.
2. Endpoint dan bentuk payload server `/quiz/arena` serta `/quiz/power` dipertahankan.
3. Migrasi ini berada di branch `work/migrasi-serang-bertahan`; belum digabung ke branch utama.
4. Jangan menghapus fallback/adapter room sebelum pengujian multi-HP selesai.
5. Uji wajib: join room, pemain terlihat di arena, serang pemain lain, bertahan dengan perisai, skor berkurang/bertambah sesuai aturan, event tampil pada HP lain, dan soal kembali setelah aksi.

## Status

Pemisahan awal selesai: mesin arena, controller API, dan CSS sudah menjadi file terpisah serta dipanggil dari halaman room. Belum dinyatakan final sebelum pengujian nyata di beberapa HP.

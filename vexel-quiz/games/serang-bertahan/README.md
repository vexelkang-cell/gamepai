# Game Serang dan Bertahan

Migrasi bertahap dari halaman room utama ke folder game mandiri.

## Struktur modul

- `config.js` — konfigurasi game yang sudah tersedia.
- `asset-cache.js` — mengunduh aset arena dan pose ke Cache Storage lokal setiap HP sebelum aksi dapat digunakan.
- `game.js` — mesin arena: menggambar pemain, skor, perisai, animasi serangan, zoom/pan, dan input sentuh. Latar arena serta pose karakter dibaca dari aset lokal; modul tidak mengelola sesi atau endpoint room.
- `controller.js` — adapter room/API: mengambil data arena dari `/quiz/arena`, mengirim aksi ke `/quiz/power`, mengelola retry/refresh, dan meminta halaman room memulihkan soal.
- `style.css` — gaya visual arena dan panel instruksi aksi; tidak lagi disimpan di CSS halaman room.

## Tanggung jawab halaman room

`vexel-quiz/murid/masuk/index.html` tetap mengelola login, sesi, lifecycle room, WebSocket/heartbeat, soal, jawaban, dan hasil ujian. Halaman ini menginisialisasi dua modul melalui adapter dan menyediakan dependency/callback yang diperlukan.

## Batas keselamatan

1. Balapan Siput tidak disentuh dan tetap berada di `vexel-quiz/games/siput/`.
2. Endpoint dan bentuk payload server `/quiz/arena` serta `/quiz/power` dipertahankan.
3. Aset visual disimpan per perangkat dengan Cache Storage (`vexel-attack-assets-v1`); file gambar tidak dikirim ulang melalui API room.
4. Aksi serang/bertahan tetap melewati endpoint server yang sudah ada. Server tetap menjadi sumber kebenaran skor, perisai, dan hasil.
5. Migrasi ini berada di branch `work/migrasi-serang-bertahan`; belum digabung ke branch utama.
6. Jangan menghapus fallback/adapter room sebelum pengujian multi-HP selesai.
7. Uji wajib: join room, pemain terlihat di arena, serang pemain lain, bertahan dengan perisai, skor berkurang/bertambah sesuai aturan, event tampil pada HP lain, dan soal kembali setelah aksi.

## Batas sinkronisasi cache dan event

- Setiap HP mengunduh aset ke Cache Storage lokal, lalu mengirim acknowledgement versi `vexel-attack-assets-v1` ke Worker.
- Worker menyimpan status siap per room dan ID pemain. Host hanya dapat memulai jika **semua perangkat yang sudah berada di room, termasuk host, melaporkan versi aset yang tepat**.
- Endpoint `/quiz/start` melakukan pemeriksaan kesiapan sebelum status room berubah; update status juga memakai guard SQL agar room tidak mulai jika ada perangkat yang belum siap.
- Worker menyebarkan kode event serangan ringkas (`ATTACK`: event ID, actor ID, target ID, milestone, hit/blocked, timestamp) melalui Durable Object WebSocket. Klien memainkan animasi lokal dari cache. Polling D1 yang sudah ada tetap menjadi jalur pemulihan jika WebSocket terputus atau event terlewat.
- Frame animasi, sprite, dan file aset tidak dikirim melalui server saat aksi berlangsung. Server tetap menyimpan keputusan hit/blocked dan skor yang ada.
- Perangkat yang masuk setelah permainan dimulai (jika room terbuka untuk late join) tidak masuk ke barrier awal; asetnya tetap harus berhasil di-cache dan dikonfirmasi sebelum tombol aksinya aktif.
- Fitur Worker ini berada pada branch `work/attack-assets-ready-worker`; integrasi halaman pada branch `work/serang-bertahan-ready-client`. Kedua branch harus digabungkan bersama sebelum dites di website.

## Status

Pemisahan awal selesai: mesin arena (`game.js`), controller API (`controller.js`), dan CSS game (`style.css`) dipanggil terpisah dari halaman room. Visual arena kini memakai ilustrasi kastil-padang rumput (`assets/arena-background.svg`), HUD pemain, daftar pemain/HP, karakter chibi, serta tombol aksi Serang dan Bertahan. Panel soal tetap berada setelah area gameplay. Saat arena keluar dari mode attack, cache daftar pemain dan animasi/event sementara direset agar arena dapat dibangun ulang saat dibuka kembali. Aset arena dan empat pose karakter diunduh ke Cache Storage lokal; tombol aksi dan tombol mulai host menunggu aset pada perangkat masing-masing selesai dimuat. Setiap event serangan yang diterima memicu pose lokal, bukan mengirim frame animasi dari server. Belum dinyatakan final: pemeriksaan sintaks selesai, tetapi belum ada uji browser atau uji nyata di beberapa HP.

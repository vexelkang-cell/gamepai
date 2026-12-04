# VEXEL QUIZ — Global Room Core

## Tujuan

Folder ini adalah fondasi pemisahan **Global Room** dari modul permainan. Global Room nantinya menjadi satu-satunya pemilik lifecycle room dan komunikasi peserta. Setiap game hanya mengurus pengalaman dan aturan permainannya sendiri.

## Batas tanggung jawab

### Global Room (pusat)

- Membuat room dan menghasilkan kode/link masuk.
- Menerima peserta dan menjaga identitas/session mereka.
- Menyediakan roster peserta dan perubahan status room.
- Mengatur lifecycle: waiting, started, ended.
- Menangani WebSocket, heartbeat, reconnect, dan sinkronisasi room.
- Menyediakan layanan soal, pengiriman jawaban, validasi server, serta penyimpanan hasil melalui service bersama.

### Game module (mandiri)

- Merender seluruh tampilan game, termasuk panel soal sesuai identitas visual game.
- Mengelola mekanisme, animasi, input, level, dan progres lokal.
- Meminta layanan bersama melalui context/adapter; tidak membuat koneksi room sendiri.
- Mengirim aksi/jawaban melalui service yang disediakan Global Room.
- Melaporkan hasil akhir melalui kontrak bersama.

## Kontrak adapter

Implementasi awal tersedia di `game-adapter.js`. Setiap game menyediakan:

- `id`: ID unik game.
- `mount(root, context)`: memasang game pada elemen yang diberikan.
- `onRoomUpdate(snapshot)`: menerima pembaruan room/peserta.
- `onStart(startInfo)`: menerima sinyal mulai.
- `onPause(reason)` dan `onResume()`: lifecycle opsional.
- `onEnd(resultContext)`: menerima sinyal akhir dan menyiapkan hasil.
- `unmount()`: membersihkan listener, timer, dan resource lokal.

Method lifecycle selain `mount` dan `unmount` bersifat opsional. Adapter tidak boleh mengambil alih jaringan atau membuat endpoint room sendiri.

## Migrasi aman

Tahap ini **belum mengganti halaman room yang sedang dipakai**. Halaman room lama tetap menjadi runtime aktif sampai adapter baru diuji. Integrasi dilakukan bertahap melalui wrapper agar alur guru/murid yang sudah berjalan tidak berubah mendadak.

Urutan berikutnya:
1. Tambahkan bridge Global Room yang membungkus service room lama.
2. Uji kontrak menggunakan game uji minimal tanpa mengubah game produksi.
3. Migrasikan Serang dan Bertahan sebagai pengguna pertama.
4. Evaluasi dan migrasikan game lain satu per satu.

## Perlindungan

- Tidak mengubah endpoint Worker atau skema database pada tahap fondasi ini.
- Tidak mengubah tampilan/mekanisme game yang sudah ada.
- Folder `vexel-quiz/games/siput/` (Balapan Siput) tetap tidak disentuh.

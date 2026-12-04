# VEXEL QUIZ — Global Room Core

## Tujuan

Folder ini memisahkan **Global Room** dari modul permainan. Global Room menjadi pemilik lifecycle room dan komunikasi peserta. Setiap game mengurus pengalaman dan aturan permainannya sendiri.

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

Implementasi tersedia di `game-adapter.js`. Setiap game menyediakan:

- `id`: ID unik game.
- `mount(root, context)`: memasang game pada elemen yang diberikan.
- `onRoomUpdate(snapshot)`: menerima pembaruan room/peserta.
- `onStart(startInfo)`: menerima sinyal mulai.
- `onPause(reason)` dan `onResume()`: lifecycle opsional.
- `onEnd(resultContext)`: menerima sinyal akhir dan menyiapkan hasil.
- `unmount()`: membersihkan listener, timer, dan resource lokal.

Method lifecycle selain `mount` dan `unmount` bersifat opsional. Adapter tidak boleh mengambil alih jaringan atau membuat endpoint room sendiri.

## Legacy Room Bridge

`legacy-room-bridge.js` adalah lapisan kompatibilitas opt-in yang membungkus endpoint Worker yang sudah digunakan website:

- `createRoom(payload)` → `POST /quiz/create`
- `joinRoom(payload)` → `POST /quiz/join`
- `getRoom(session)` / `getSnapshot(session)` → `GET /quiz/room`
- `startRoom(session)` → `POST /quiz/start`
- `heartbeat(session)` → `POST /quiz/heartbeat`
- `leaveRoom(session)` → `POST /quiz/leave`
- `submitAnswer(session, answer)` → `POST /quiz/answer`
- `connect(session)` → WebSocket `/quiz/connect`

Contoh pemakaian dari modul JavaScript:

```js
import { createLegacyRoomBridge } from "/vexel-quiz/core/room/legacy-room-bridge.js";

const roomService = createLegacyRoomBridge();
const created = await roomService.createRoom({
  hostName: "Guru",
  roomName: "Kuis PAI",
  classLevel: "6 SD",
  subject: "PAI",
  packId: "ID_PAKET_SOAL"
});

const session = created.session;
const snapshot = await roomService.getSnapshot(session);
const socket = roomService.connect(session);
// Game memasang listener socket dan menutupnya saat unmount.
```

Payload pembuatan room tetap mengikuti validasi Worker lama: `hostName`, `roomName`, `classLevel`, `subject`, dan `packId` wajib tersedia. Untuk room kelas, teruskan `accountToken` melalui opsi kedua. Saat siswa bergabung, kirim `code` atau `shareToken` dan `playerName` melalui payload `joinRoom`.

`getSnapshot` menghasilkan snapshot untuk konsumsi game dan menghapus properti kunci jawaban dari daftar soal yang diterimanya. Validasi jawaban tetap dilakukan server. Jangan mengirim hasil `getRoom` mentah ke UI game jika tidak membutuhkan data khusus host.

## Status migrasi aman

Bridge ini **belum diaktifkan pada halaman room produksi**. Halaman guru/murid, Worker, endpoint, database, dan mekanisme game tetap memakai jalur lama. Bridge dapat diuji dan diintegrasikan secara terpisah sebelum menjadi jalur aktif.

Urutan berikutnya:
1. Uji bridge dengan game dummy tanpa mengubah game produksi.
2. Migrasikan Serang dan Bertahan sebagai pengguna pertama.
3. Evaluasi dan migrasikan game lain satu per satu.

## Perlindungan

- Tidak mengubah endpoint Worker atau skema database.
- Tidak mengubah tampilan/mekanisme game yang sudah ada.
- Folder `vexel-quiz/games/siput/` (Balapan Siput) tidak disentuh.

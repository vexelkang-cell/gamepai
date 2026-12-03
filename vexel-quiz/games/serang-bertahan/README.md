# Migrasi Game Serang dan Bertahan

Status: tahap pemisahan fondasi, belum diaktifkan pada branch utama.

## Batas migrasi

Halaman `vexel-quiz/murid/masuk/index.html` tetap menjadi pengelola:
- autentikasi dan sesi room;
- join/leave room, WebSocket, heartbeat, dan polling room;
- pemuatan soal, pengiriman jawaban, serta hasil ujian;
- pemanggilan API Worker.

Folder ini menjadi pemilik mesin permainan Serang dan Bertahan:
- arena canvas dan tata letak pemain;
- kamera arena (zoom/pan) dan input sentuh;
- animasi serangan dan event arena;
- tampilan skor permainan lokal;
- aksi serang/bertahan dan pemulihan soal setelah aksi;
- stylesheet khusus arena.

## Peta kode lama yang sudah diinventarisasi

Semua bagian berikut saat ini masih tertanam di `vexel-quiz/murid/masuk/index.html`:
- CSS arena: selector `.attack-stage`, `.attack-head`, `.attack-board`, `.attack-canvas`, `.attack-events`, `.attack-toast`.
- State/mesin arena: `attackState`, `attackAnimation`, `attackEventQueue`, `attackZoom`, `attackPanX`, `attackPanY`.
- Render dan kamera: `attackPoints()`, `drawAttackArena()`, `attachAttackArenaGestures()`, `renderAttackArena()`.
- Event arena: `queueAttackEvent()`, `playNextAttackEvent()`, `refreshAttackArena()`, `scheduleAttackArenaRefresh()`.
- Integrasi aksi: `sendAttackPower()`, `restoreQuestionAfterPower()`, `applyLocalGameAnswer()`, `applyLocalGameHit()`.

## Aturan keselamatan

1. Jangan mengubah file atau modul Balapan Siput.
2. Jangan memindahkan pengelola room atau API Worker ke modul game.
3. Jangan mengubah format payload endpoint `/quiz/arena` dan `/quiz/power` dalam pekerjaan pemisahan.
4. Jangan mengaktifkan modul baru sebelum semua dependensi eksplisit dan alur lama dibandingkan.
5. Migrasi dilakukan pada branch ini dahulu; branch utama tidak disentuh sampai pengujian room multi-pemain berhasil.

## Tahap berikutnya

Ekstrak mesin canvas dan input arena menjadi `game.js` dengan dependency injection untuk API/room callbacks. Setelah itu pindahkan CSS arena ke `style.css`, lalu ubah halaman room menjadi adapter tipis. Pertahankan perilaku dan kontrak server yang sudah ada.

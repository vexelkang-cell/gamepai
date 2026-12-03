# Pose karakter prajurit

File SVG dipisahkan per pose agar tiap bagian mudah direvisi dan bisa dipakai sebagai frame animasi:

- `warrior-blue-ready.svg`: pose siap.
- `warrior-blue-windup.svg`: menarik senjata ke belakang.
- `warrior-blue-slash.svg`: ayunan senjata ke depan dengan garis tebasan.
- `warrior-blue-recover.svg`: gerak lanjutan dan pemulihan.

Urutan animasi awal yang direncanakan: ready → windup → slash → recover → ready. Durasi dan pemicu animasi akan dihubungkan ke event serangan setelah seluruh aset karakter disetujui. File ini belum mengganti renderer gameplay dan belum mengubah API/sinkronisasi room.

# Aset Serang dan Bertahan

Folder ini khusus untuk aset visual game agar mudah dipelihara dan dapat dipakai ulang.

- `arena.svg`: latar arena rumput, kastil, jalur batu, bendera, dan dekorasi. SVG responsif berbasis viewBox.
- `characters/warrior-blue.svg`: karakter prajurit chibi berlapis (kepala/helm, wajah, badan, tangan, kaki, sepatu, dan pedang) sebagai master gaya karakter.

## Aturan tahap aset
1. Aset arena dan karakter dipisahkan dari mesin gameplay.
2. Gunakan SVG untuk aset statis agar tajam di semua resolusi dan tidak perlu file bitmap besar.
3. Gerakan serang/bertahan dibuat pada tahap berikutnya dengan memisahkan pose/anggota tubuh atau membuat beberapa frame SVG; jangan ubah protokol room/API.
4. Aset baru harus tetap berada di branch `work/migrasi-serang-bertahan` sampai diuji.

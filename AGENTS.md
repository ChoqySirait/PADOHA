# Aturan kerja agen: PADOHA

Baca `docs/GDD.md` sebelum mengerjakan fase apa pun. Kalau prompt bertentangan dengan GDD, tanya dulu.

## Sasaran
Satu game 3D web berdurasi 8-10 menit yang terasa seperti karya studio kecil. Sedikit fitur, dikerjakan sampai tuntas. Jangan menambah mode, senjata, mata uang, toko, atau menu yang tidak ada di GDD.

## Teknologi (versi terkunci)
- three 0.187.0 dan postprocessing 6.39.6. JANGAN menaikkan three ke 0.188: postprocessing 6.39.6 mensyaratkan three < 0.188 dan `npm install` akan gagal.
- TypeScript 6.0.x. JANGAN naik ke 7: typescript-eslint 8 belum mendukungnya.
- WebGLRenderer + GLSL. Jangan pindah ke WebGPU/TSL.
- Jangan memakai `--force` atau `--legacy-peer-deps`.
- Dependensi runtime baru harus disetujui pemilik dulu, dengan alasan dan ukuran gzip-nya.
- Audio memakai Web Audio API langsung. Fisika ditulis sendiri (terbang, bola, ketinggian air), tanpa engine fisika.

## Struktur
- `src/core/`   loop, input, audio, penyimpanan, kualitas adaptif, RNG berbenih
- `src/game/`   logika murni tanpa akses DOM maupun renderer; wajib bisa dites
- `src/render/` mesh, shader, partikel, kamera, post-processing
- `src/ui/`     HUD dan menu (HTML + CSS)
- `src/config/` semua angka tuning; tidak ada angka ajaib tersebar di logika
- Maksimal sekitar 300 baris per file.

## Aturan kode
- Simulasi memakai langkah tetap 1/60 detik dengan akumulator (maksimum 5 langkah per frame); render menginterpolasi.
- Semua gerak dikalikan dt. Dilarang memakai penghitung frame sebagai waktu.
- Tidak ada alokasi di dalam loop: pakai ulang Vector3, pakai object pool untuk proyektil dan partikel.
- Tinggi ombak hanya berasal dari `src/game/waves.ts`, dipakai CPU dan GPU.
- TypeScript strict, tanpa `any`, tanpa `@ts-ignore`.
- Semua acak memakai RNG berbenih agar bisa diulang.
- Tangani `webglcontextlost`, tab tersembunyi (jeda otomatis), dan browser tanpa WebGL2 (pesan yang jelas).

## Mode uji (wajib ada sejak Fase 1)
Parameter URL: `?debug=1` (fps, draw call, segitiga, panel tuning), `?babak=1|2|3|4`, `?seed=7`, `?kualitas=rendah|sedang|tinggi`, `?autopilot=1` (burung terbang sendiri di jalur tetap untuk tangkapan layar). Tidak ada yang tampil tanpa parameter ini.

## Cara memeriksa hasil
Sebelum menyatakan sebuah tugas selesai:
1. `npm run check` lulus.
2. Buka di browser, mainkan, dan ambil tangkapan layar 1920x1080 dan 390x844 lanskap (844x390).
3. Lihat tangkapan layarnya dengan mata kritikus. Bandingkan dengan `docs/konsep.jpg`: komposisi, kontras, keterbacaan burung, banding warna, objek menembus, tepi bergerigi. Tulis 3 kelemahan terbesar, perbaiki, ulangi minimal 2 putaran.
4. Konsol tanpa error dan tanpa peringatan shader.
5. Laporkan angka yang benar-benar diukur. Kalau tidak bisa mengukur sesuatu, katakan begitu. Jangan menulis "60 FPS" tanpa mengukurnya.

## Arah visual
- Palet: malam #0A0D14, air #06222A, kabut #C98A5B, bara #FF6A1A, cahaya #F2A541, tulang #EDE3D0.
- Emas selalu berarti pemain dan hal yang membantu. Jingga-merah selalu berarti bahaya. Putih hangat selalu berarti kesempatan. Jangan dilanggar.
- Font: Marcellus (judul) dan Alegreya Sans (teks), dari @fontsource, dihos sendiri.
- DILARANG: gaya neon cyberpunk, Orbitron, emoji di antarmuka, kartu glassmorphism, garis pemindai, teks yang mengklaim kualitas ("premium", "60 FPS").
- HUD sesedikit mungkin. Kondisi naga dibaca dari tubuhnya, bukan dari bar.

## Budaya
- Naga Padoha dan burung layang-layang berasal dari mitologi Batak. Jangan menampilkan sosok Tuhan atau dewa. Jangan menyebut cerita ini sebagai satu-satunya versi.
- Ornamen terinspirasi gorga harus rancangan sendiri. Jangan menamai motif buatan sendiri dengan nama motif asli.
- Musik memakai pola buatan sendiri. Jangan meniru lagu gondang ritual.
- Jangan mengarang istilah Batak. Istilah baru harus disetujui pemilik.

## Git
- Kerja langsung di `main`. Situs otomatis terbit dari `main`, jadi `main` harus selalu lulus `npm run check`.
- Satu commit = satu perubahan utuh. Format Conventional Commits, bahasa Indonesia, kalimat perintah, maksimal 72 karakter. Contoh: `feat(terbang): tambah boost dan energi angin`.
- Stage file satu per satu sesuai perubahannya. Jangan memakai `git add .` atau `git add -A`.
- Penulis commit adalah pemilik repo. Jangan menambahkan `Co-authored-by` atau menyebut alat AI.
- Alur: `npm run check` lulus, commit, `git pull --rebase origin main`, `git push origin main`, lalu tunggu deploy dengan `gh run watch`.
- DILARANG: `git push --force`, `git reset --hard`, menghapus tag, mengubah visibilitas repo, menulis ulang riwayat. Kalau push ditolak, berhenti dan jelaskan.
- Jangan pernah meng-commit token, kunci, atau file `.env`.
- Terminal pemilik adalah Windows PowerShell. Jalankan perintah satu per satu, jangan merangkai dengan `&&`.

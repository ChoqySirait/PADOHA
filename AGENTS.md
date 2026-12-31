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
- `src/core/`   loop, input, audio, penyimpanan, kualitas adaptif, RNG berbenih; `director.ts` menghubungkan aturan, gambar, suara, dan HUD
- `src/game/`   logika murni tanpa akses DOM maupun renderer; wajib bisa dites
- `src/render/` mesh, shader, partikel, kamera, post-processing
- `src/ui/`     HUD dan menu (HTML + CSS)
- `src/config/` semua angka tuning (`tuning.ts` untuk rasa main, `graphics.ts` untuk kualitas); tidak ada angka ajaib tersebar di logika
- Maksimal sekitar 300 baris per file.

## Aturan kode
- Simulasi memakai langkah tetap 1/60 detik dengan akumulator (maksimum 5 langkah per frame); render menginterpolasi.
- Semua gerak dikalikan dt. Dilarang memakai penghitung frame sebagai waktu.
- Tidak ada alokasi di dalam loop: pakai ulang Vector3, pakai object pool untuk proyektil dan partikel.
- Tinggi ombak hanya berasal dari `src/game/waves.ts`, dipakai CPU dan GPU.
- TypeScript strict, tanpa `any`, tanpa `@ts-ignore`.
- Semua acak memakai RNG berbenih agar bisa diulang.
- Tangani `webglcontextlost`, tab tersembunyi (jeda otomatis), dan browser tanpa WebGL2 (pesan yang jelas).

## Parameter URL
`?debug=1` (fps, draw call, partikel, babak, serangan aktif, waktu sim, preset, GPU), `?babak=1..4` (langsung masuk ke babak), `?seed=7`, `?kualitas=rendah|sedang|tinggi|ultra|otomatis`, `?autopilot=1` (bermain sendiri), `?uji=1` (waktu dimajukan manual lewat `window.padoha`).

## Mode cepat (berlaku selalu, kecuali pemilik meminta lain)
- Tulis kode langsung. JANGAN membuka browser, mengambil tangkapan layar, menjalankan dev server, atau menulis tes baru selama pengerjaan.
- Satu-satunya pemeriksaan lokal: `npm run check`, sekali, tepat sebelum push. Kalau gagal, perbaiki penyebabnya lalu ulangi.
- Tes yang sudah ada tidak boleh dihapus atau dilonggarkan supaya lulus.
- Pemilik yang menilai tampilan, suara, dan rasa main lewat situs yang sudah terbit.
- Jangan melaporkan hasil visual atau FPS yang tidak kamu lihat atau ukur. Tulis "belum dilihat".

## Kait yang sudah tersedia
- `engine.setMood('turun' | 'badai' | 'kaldera' | 'daratan', detik)`: langit, cahaya, kabut, hujan, dan magma berpindah halus. Nilai ombak yang cocok ada di `MOODS[nama].storm`, dipasang lewat `session.stormGoal`.
- `engine.setIslandRise(0..1)`: pulau penutup bangkit dari danau, buih pantainya ikut.
- Gempa dan pusaran di `session.attacks` otomatis membentuk permukaan air.
- Batu karang (`ROCKS`), gerbang batu alam (`ARCH`), dan perahu (`BOATS`) ada di `src/config/world.ts`; tabrakan batu sudah ditangani `world-physics.ts`.
- `boatPosition(i, time, storm, out)` di `src/game/boats.ts`: letak perahu ke-i, logika murni. `engine.setLantern(i, 0..1)`: lentera perahu itu padam atau menyala.
- `engine.effects.magmaColumn(dt, x, z, grow, erupt)`: dipanggil setiap frame. `erupt = false` dengan `grow` 0..1 = tanda di permukaan; `erupt = true` = tiang magma setinggi sekitar 45 m.
- `session.geysers`: pengelola 2 semburan magma Babak 3 (`src/game/geysers.ts`, angka `GEYSER` di `src/config/tuning.ts`).
- Preset Otomatis diukur saat memuat (`RenderEngine.calibrate`) dan turun sendiri saat bermain (`src/core/adaptive.ts`). Tekstur kerak lava dan noise dihitung sekali di `textures.ts`; jangan kembalikan perhitungan per piksel di shader air.
- `session.retryAct(babak)`: mengulang babak tanpa menghilangkan ikatan yang sudah terkunci.

## Bagian yang sudah disetel, jangan ditulis ulang
`dragon-skin.ts`, `dragon-head.ts`, `water.ts`, `particles.ts`, `reflection.ts`, `moods.ts`, `land.ts`, `rain.ts`, `rocks.ts`, `life.ts`, `caldera.ts`, `sky.ts`, `bird.ts`, `bird-mesh.ts`, `bird-skin.ts`, `trail.ts`, `dragon-hair.ts`, `gates.ts`, `knots.ts`, `synth.ts`, dan `audio.ts` sudah disetel dengan melihat dan mengukur hasilnya. Tambahkan di sekitarnya. Ubah isinya hanya kalau tugas memintanya, sekecil mungkin.

## Arah visual
- Palet: malam #0A0D14, air #06222A, kabut #C98A5B, bara #FF6A1A, cahaya #F2A541, tulang #EDE3D0.
- Emas selalu berarti pemain dan hal yang membantu. Jingga-merah selalu berarti bahaya. Putih hangat selalu berarti kesempatan. Jangan dilanggar.
- Font: Marcellus (judul) dan Alegreya Sans (teks), dari @fontsource, dihos sendiri.
- DILARANG: gaya neon cyberpunk, Orbitron, emoji di antarmuka, kartu glassmorphism, garis pemindai, teks yang mengklaim kualitas ("premium", "60 FPS").
- Hindari kesan buatan mesin: tidak ada bentuk sempurna (lingkaran, torus polos, pola berulang rata), tidak ada satu warna memenuhi layar, tidak ada benda yang disalin persis, dan setiap gerak punya ikutan (tertinggal, melentur, mereda).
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

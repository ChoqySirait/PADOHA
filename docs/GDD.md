# PADOHA: rancangan game

## 1. Inti dalam satu kalimat
Kamu adalah burung layang-layang cahaya; terbanglah melilit tubuh naga raksasa sampai pita cahayamu mengikatnya.

**Satu kata kerja utama: melilit.** Semua sistem lain ada untuk membuat lilitan terasa menegangkan, indah, dan memuaskan.

## 2. Dasar cerita
Dalam salah satu versi mitologi Batak, burung layang-layang (Layang-layang Mandi) diutus untuk mengikat Naga Padoha yang mengguncang bumi. Versi lain menuturkan Boru Deak Parujar yang menahannya dengan pedang. Game ini memakai versi pertama sebagai titik tolak dan menafsirkannya dengan bebas. Halaman Tentang harus menyatakan hal itu.

Sumber: https://curioustaxonomy.net/home/FloodMyths/08Sund/batak.html dan https://australian.museum/learn/cultures/international-collection/indonesia/creation-story-from-lake-toba-sumatra-indonesia/

## 3. Yang diwarisi dari repo lama
| Ide lama | Bentuk baru |
|---|---|
| Katana pemantul peluru (CyberBrawl) | Kibas Sayap: memantulkan bola api |
| Graze di dekat pipa (Flappy Eagle) | Meluncur rapat di atas air mengisi Angin |
| Naga dan bullet time (Cyber Dragon) | Naga Padoha; gerak lambat sesaat ketika ikatan mengunci |
| Musik mengikuti tempo (Beat Dash) | Musik berlapis yang mengikuti babak dan lilitan |
| Dash dan guncangan layar (CyberBrawl) | Lesat, dengan guncangan yang bisa dimatikan |

## 4. Kendali
| Aksi | Keyboard + mouse | Gamepad | Sentuh (lanskap) |
|---|---|---|---|
| Arah | gerak mouse, atau WASD | stik kiri | stik jempol kiri melayang |
| Boost | tahan klik kiri / Shift | RT | tombol Boost kanan bawah |
| Lesat | Spasi | A | tombol Lesat |
| Kibas Sayap | klik kanan / E | X | tombol Kibas |
| Hembusan | Q | Y | tombol Hembus (terbuka Babak 2+) |
| Nyala | R | B | tombol Nyala (terbuka Babak 2+) |
| Jeda | Esc | Start | ikon pojok |

Burung selalu maju sendiri. Pilihan "balik sumbu Y" wajib ada. Di perangkat sentuh, kendali terlihat jelas, zoom/scroll/tekan-lama dimatikan, dan posisi tegak menampilkan ajakan memutar ponsel sambil menjeda permainan.

## 5. Angka awal (titik mulai tuning, simpan di `src/config/`)
**Terbang:** jelajah 26 m/s; boost 46 m/s; percepatan 40 m/s²; belok 110°/s; menukik/naik 80°/s; miring visual sampai 60°. Lesat 90 m/s selama 0,28 s, kebal serangan, jeda 1,2 s.

**Angin (energi 0-100):** boost memakai 22/s; pulih 10/s; saat meluncur kurang dari 2,6 m di atas ombak pulih 30/s dan muncul jejak cipratan. Melewati gerbang cahaya memberi +25 Angin; "Nyaris!" di celah batu atau bawah lengkung naga memberi +15 Angin.

**Nyawa & tingkat kesulitan:**
- **Santai:** 8 helai bulu, tanda serangan 40% lebih lama, bantuan orbit lebih kuat.
- **Normal:** 5 helai bulu, tanda serangan standar.
- **Murka:** 3 helai bulu, tanda serangan 20% lebih singkat (terbuka setelah tamat satu kali).

Kena serangan = -1 bulu, terpental 12 m/s selama 0,25 s, hitstop 0,06 s, low-pass audio 700 Hz 0,5 s, dan kebal 1,2 s. Satu bulu pulih setiap ikatan berhasil. Habis = memudar 0,6 s lalu mengulang babak yang sama; ikatan yang sudah terkunci tidak hilang.

**Kemampuan pemain:**
- **Kibas Sayap:** jendela 0,32 s, jeda 0,6 s. Tangkisan tepat (`guardLeft > 0,18`): bola api kembali 1,5x lebih cepat, naga oleng 1,5x lebih lama, gerak lambat 0,2 s, Nyala +25.
- **Hembusan (Q/Y):** terbuka setelah Babak 1. Biaya 35 Angin, jeda 6 s. Gelombang udara melebar 0–30 m dalam 0,35 s, memadamkan bola api musuh, dan mengangkat burung.
- **Nyala (R/B):** terbuka di Babak 2. Butuh meter penuh (100). Terisi dari tangkisan tepat (+25), tangkisan biasa (+12), nyaris kena (+8), ikatan (+30), meluncur rendah (+2/s). Aktif 7 s: laju +25%, kebal, lilitan 2x lebih cepat, pita lebih lebar dan terang.

**Naga:** 128 ruas, jarak 1,55 m, jari-jari terbesar sekitar 4,3 m, jeda berenang minimal 3 s (`swimMin`). Badan diinterpolasi antar-langkah untuk layar 120/144 Hz.

**Ikatan:** empat slot ruas di `KNOT_SEGMENTS = [17, 61, 108, 8]`. Babak 2 memakai 3 ikatan (`17, 61, 108` dengan `2, 3, 3` lilitan). Babak 3 memakai 4 ikatan (`8, 18, 61, 108` dengan `2, 2, 3, 3` lilitan; ruas 8 & 18 memakai `halfLength = 6`). Mode latihan (`Session.start` tanpa argumen babak) mempertahankan 3 ikatan lama (`2, 3, 4` lilitan). Pantulan yang mengenai kepala naga membuat ikatan berikutnya butuh 1 lilitan lebih sedikit (minimal 1).

**Bantuan orbit:** saat berada di zona ikat dan menahan boost: laju dibatasi 30 m/s, batas belok naik ke 240°/s (lebih besar di Santai), dan jarak ditarik lembut ke r + 5 m. Setelah ikatan mengunci: hitstop 0,09 s, gerak lambat 0,55 s, dan burung diarahkan mendatar selama 0,5 s.

## 6. Serangan naga
| Serangan | Tanda (minimal 0,7 s) | Cara mengatasi |
|---|---|---|
| Bola api (beruntun, kipas 5 arah, hujan api 8 titik di Babak 3) | leher menarik ke belakang, mulut menyala; hujan api menandai titik jatuh 1,1 s sebelumnya | pantulkan atau menghindar |
| Sapuan ekor | air bergolak di sekitar pangkal ekor (1,2 s) saat jarak < 55 m | naik atau Lesat |
| Gelombang gempa | kepala terangkat lalu menghantam air (`slam`, 0,9 s tanda, 0,5 s jatuh) | terbang di atas 6 m |
| Pusaran (Babak 3, setelah 2 ikatan) | kabut dan percikan berputar 70 m di depan pemain (1 s tanda, 6 s aktif) | tahan boost untuk lolos |

Urutan serangan tetap dan berulang (satu serangan aktif di satu waktu): 0 ikatan = api, api, gempa; 1 ikatan = api, sapuan, gempa; 2+ ikatan = api, (pusaran), sapuan, gempa.

**Amarah & perlawanan:** tiap ikatan mempercepat tanda serangan 8% (batas bawah 0,7 s) dan memangkas jeda berenang 15%. Saat progres lilitan pertama kali melewati 0,55, naga menggeliat, memercikkan bara, dan menembakkan 2 bola api balasan bila leher terangkat (tanpa membatalkan lilitan). Jika 7 s tanpa aksi aktif atau jarak > 150 m saat berenang, laju naga meningkat halus sampai 3x (tanpa teleportasi).

## 7. Alur (8-10 menit)
1. **Turun (~90 s).** Suasana senja, danau tenang, naga hanya berenang. Tujuh gerbang cahaya (dua lurus, yang pertama menembus gerbang batu alam, satu tinggi, dua rendah 3 m, satu di antara batu karang, satu melintasi lengkung badan naga). Setelah gerbang ketujuh: naga menyelam, 2 s hening, lalu menyembul dan meraung tanpa menembak.
2. **Badai (~3 menit).** Hujan dan kilat. 3 ikatan (ruas 17, 61, 108; 2, 3, 3 lilitan). Serangan: api, sapuan, gempa. Hembusan dan Nyala terbuka.
3. **Kaldera (~3-4 menit).** Malam dan retakan magma. 4 ikatan (ruas 8, 18, 61, 108; 2, 2, 3, 3 lilitan), pusaran dan hujan api aktif, laju renang x1,18, `aimTime` 0,9 s. Setelah 4 ikatan: naga oleng permanen dan sasaran terakhir muncul 9 m di atas kepala — Lesat menembus celah tanduk.
4. **Daratan (40 s).** Naga tenang lalu tenggelam perlahan. Fajar. Pulau hijau bangkit dari air selama 20 s dengan gemuruh rendah dan buih pantai. Layar hasil menghitung naik 1,2 s (waktu, luka, tangkisan tepat, nyaris kena, lilitan tanpa putus) dengan peringkat 1-5 bulu emas dan rekor per tingkat kesulitan.

Titik simpan (`padoha.progress.v1`) menyimpan babak tertinggi, status tamat, dan rekor terbaik di localStorage (aman jika diblokir). Layar judul menampilkan "Lanjutkan (nama babak)" di atas "Mulai baru".

### Peristiwa dan penutup (Fase 5)
- **Semburan magma (Babak 3).** Tanda di permukaan 1,3 s, lalu tiang magma 1,6 s. Intinya melukai, tetapi udara panas di sekelilingnya mengangkat burung dan mengisi Angin: bahaya yang bisa dimanfaatkan.
- **Lentera (Babak 4).** Badai memadamkan lentera tujuh perahu nelayan. Terbang di dekat perahu menyalakannya kembali, satu nada per lentera. Tidak bisa gagal. Ini imbalan emosional setelah naga ditidurkan.
- **Mode Foto (dari menu jeda).** Kamera bebas, HUD hilang, simpan PNG.

## 8. Kondisi naga dibaca dari tubuhnya
Terikat = cincin emas mengunci ruas itu, bara di sekitarnya padam menjadi abu, geraknya menjadi kaku. Tidak ada bar nyawa bos.

## 9. Momen kemewahan (prioritas polesan)
1. Ikatan mengunci: gerak lambat 0,35x selama 0,5 s waktu nyata, kamera melebar, pita mengencang, bara padam menjalar, satu pukulan ogung yang dalam, gelombang cahaya menyapu air.
2. Naga pertama kali menyembul: 6 detik, tanpa memotong kendali pemain.
3. Meluncur di atas air: jejak V, cipratan, pantulan emas burung.
4. Transisi babak tanpa layar muat: langit, kabut, dan air berubah perlahan.
5. Layar judul adalah dunia yang hidup; menekan Mulai membuat kamera turun menyambung ke permainan tanpa potongan.

## 10. Teknik visual
- **Naga:** satu silinder statis; posisi dan normal ruas dikirim lewat DataTexture dan ditekuk di vertex shader. Sirip memakai InstancedMesh. Contoh yang sudah jalan ada di `src/main.ts`.
- **Gerak naga:** kepala mengikuti kurva pengarah per keadaan (mengintai, menyerang, oleng, menyelam); badan mengikuti jejak kepala lewat `src/game/spine.ts`; tambahkan ayunan sekunder.
- **Air:** `waves.ts` untuk bentuk; normal detail, fresnel, pantulan langit analitik, kilau matahari, buih di sekitar tubuh naga, riak dari burung.
- **Langit dan kabut:** satu fungsi yang sama agar horizon menyatu. Preset per babak diinterpolasi.
- **Cahaya:** satu arah matahari/bulan + cahaya burung + bara naga, dihitung analitik di shader. Tanpa shadow map kecuali kualitas tinggi.
- **Post:** bloom mipmap, SMAA, vinyet, ACES, grading per babak. Bloom hanya untuk bara, pita, mata, dan matahari.

## 11. Audio (sintesis Web Audio)
Musik berlapis 84 BPM: dengung rendah, gendang bernada, suling, gong. Lapisan masuk mengikuti babak dan progres lilitan. Progres lilitan dibunyikan sebagai tangga nada pentatonik yang naik dan selesai saat terikat. Jadwalkan nada dengan jam AudioContext (lookahead), jangan `setInterval` langsung. Suara angin mengikuti laju. Reverb dari impulse buatan. Volume musik dan efek terpisah. Audio aktif setelah ketukan pertama.

## 12. Target teknis
| Hal | Target |
|---|---|
| Unduhan awal | <= 1,5 MB gzip, termasuk font |
| Layar judul tampil | <= 3 s di koneksi 10 Mbps |
| Laptop GPU terintegrasi, 1080p, kualitas sedang | 60 FPS, p95 <= 20 ms |
| Ponsel Android kelas menengah, kualitas rendah | 30 FPS stabil atau lebih |
| Draw call / segitiga (termasuk pantulan) | <= 120 / <= 1,7 juta di Tinggi, <= 400 ribu di Rendah |

Kualitas adaptif: ukur 90 frame, turunkan DPR (1,5 -> 1,25 -> 1,0 -> 0,8), lalu detail air, lalu post. Jangan naik-turun bolak-balik.

## 13. Aksesibilitas
Kurangi gerak (ikuti `prefers-reduced-motion`), penggeser guncangan, matikan gerak lambat, tanda serangan tidak hanya lewat warna, ukuran teks minimal 16 px, menu bisa dipakai dengan keyboard, Indonesia dan Inggris.

## 14. Sengaja tidak dibuat di v1
Multiplayer, papan skor daring, akun, senjata, toko, peningkatan karakter, mata uang, level tambahan, mode tak berujung.

## 15. Status
| Sudah ada | Belum diuji langsung |
|---|---|
| Terbang, boost, Lesat, Kibas Sayap, Hembusan, Nyala, tangkisan tepat | Penyetelan rasa main, tampilan, suara, dan FPS di perangkat nyata |
| Empat babak (Turun 7 gerbang, Badai 3 ikatan, Kaldera 4 ikatan + celah tanduk, Daratan pulau bangkit) | Keseimbangan durasi 8-10 menit per tingkat kesulitan |
| Bola api (beruntun, kipas 5, hujan api 8), gempa, sapuan ekor, pusaran, amarah & perlawanan lilitan | |
| Musik prosedural per babak (suling, gendang, bas 96 BPM, akor mayor), efek suara baru, detak jantung, low-pass luka | |
| Hitstop, terpental, bulu berhamburan, interpolasi 120/144 Hz, kamera lirik bidikan & mendatar pasca-ikat | |
| Penunjuk arah 2x kontras tinggi, kata singkat dekat burung, layar hasil beranimasi & rekor lokal | |
| Tiga tingkat kesulitan (Santai, Normal, Murka), titik simpan babak tertinggi | |
| Kendali sentuh terlihat + ajakan putar layar, optimasi pantulan & upload partikel parsial, warmup shader, `?babak=1..4` | |
| Paket visual Fase 5 (burung, bulu naga, lava, gunung, batu, gerbang batu alam, tepi danau, perahu) | |
| Semburan magma Babak 3 (kolam 2 semburan; inti melukai, tepi udara panas mengangkat & mengisi Angin) | |
| Lentera perahu Babak 4 (7 lentera nelayan, penunjuk muncul setelah pulau bangkit, "Danau kembali terang") | |
| Mode Foto dari menu jeda (orbit, zoom/cubit 4-60 m, geser WASD, simpan PNG) | |
| Laporan performa 20 detik sekali klik di `?debug=1` dan layar muat bertahap nyata | |

Semua angka rasa main ada di `src/config/tuning.ts` dan `src/config/acts.ts`.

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
| Arah | gerak mouse, atau WASD | stik kiri | geser di separuh kiri |
| Boost | tahan klik kiri / Shift | RT | tahan tombol kanan bawah |
| Lesat | Spasi | A | ketuk dua kali di kanan |
| Kibas Sayap | klik kanan / E | X | tombol kanan atas |
| Jeda | Esc | Start | ikon pojok |

Burung selalu maju sendiri. Pilihan "balik sumbu Y" wajib ada. Kendali harus bisa dipahami dalam 10 detik tanpa membaca.

## 5. Angka awal (titik mulai tuning, simpan di `src/config/`)
**Terbang:** jelajah 26 m/s; boost 46 m/s; percepatan 40 m/s²; belok 110°/s; menukik/naik 80°/s; miring visual sampai 60°. Lesat 90 m/s selama 0,28 s, kebal serangan, jeda 1,2 s.

**Angin (energi 0-100):** boost memakai 22/s; pulih 10/s; saat meluncur kurang dari 1,5 m di atas ombak pulih 30/s dan muncul jejak cipratan.

**Nyawa:** 5 helai bulu; kena serangan = -1 dan kebal 1,2 s; satu bulu pulih hanya saat ikatan kedua berhasil. Habis = ulang dari awal babak, tanpa layar hukuman, kembali bermain dalam 2 detik.

**Kibas Sayap:** jendela 0,32 s, jeda 0,6 s. Kena tepat: bola api berbalik dan naga oleng 4,2 s.

**Naga:** 128 ruas, jarak 1,55 m, jari-jari terbesar sekitar 4,3 m, jeda berenang minimal 3 s (`swimMin`). Badan meluncur di lintasan melengkung keluar-masuk air, leher terangkat saat menyerang.

**Ikatan:** tiga titik di leher, lengkung pertama, dan lengkung kedua. Boleh berurutan apa saja. Ikatan pertama butuh 2 lilitan, kedua 3, ketiga 4 (`KNOT_TURNS = [2, 3, 4]`). Selama dililit, laju naga tertahan. Di luar zona atau saat menyelam, progres luruh.

**Bantuan orbit (penting):** pada jarak 9 m dan laju 26 m/s, burung butuh belok sekitar 165°/s, melebihi batas normal 110°/s. Jadi saat berada di zona ikat dan menahan boost: laju dibatasi 30 m/s, batas belok naik ke 240°/s, dan jarak ditarik lembut ke r + 5 m. Pemain tetap merasa mengendalikan, dan melepas boost langsung membebaskan burung.

## 6. Serangan naga
| Serangan | Tanda (minimal 0,8 s) | Cara mengatasi |
|---|---|---|
| Bola api | leher menarik ke belakang, mulut menyala | pantulkan atau menghindar |
| Sapuan ekor | air bergolak di sekitar pangkal ekor (1,2 s) saat jarak < 55 m | naik atau Lesat |
| Gelombang gempa | kepala terangkat lalu menghantam air (`slam`, 0,9 s tanda, 0,5 s jatuh) | terbang di atas 6 m |
| Pusaran (setelah 2 ikatan) | kabut dan percikan berputar 70 m di depan pemain (1 s tanda, 6 s aktif) | tahan boost untuk lolos |

Urutan serangan tetap dan berulang (satu serangan aktif di satu waktu): 0 ikatan = api, api, gempa; 1 ikatan = api, sapuan, gempa; 2 ikatan = api, pusaran, sapuan, gempa. Saat oleng, naga nyaris diam: itu waktu terbaik melilit.

## 7. Alur (8-10 menit)
1. **Turun (90 s).** Senja, danau tenang. Pemain belajar terbang, meluncur di atas air, dan boost dengan mengikuti 5 cahaya. Belum ada musuh. Di bawah air sesekali lewat bayangan yang terlalu besar.
2. **Badai (3 menit).** Naga menyembul; momen "wah" pertama. 3 ikatan. Serangan: bola api, sapuan, gempa. Hujan dan kilat menebal di setiap ikatan.
3. **Kaldera (3 menit).** Malam, retakan magma menyala dari dasar danau. 4 ikatan, pusaran aktif, naga lebih liar. Ikatan terakhir di leher: Lesat menembus celah tanduk.
4. **Daratan (40 s).** Naga tenang. Fajar. Pulau hijau naik dari air. Hasil: waktu, bulu tersisa, pantulan, lilitan sempurna. Pilihan: main lagi, Santai/Normal, Tentang.

Titik simpan di awal setiap babak (localStorage, dengan penanganan jika tidak tersedia).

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
| Draw call / segitiga | <= 120 / <= 500 ribu |

Kualitas adaptif: ukur 90 frame, turunkan DPR (1,5 -> 1,25 -> 1,0 -> 0,8), lalu detail air, lalu post. Jangan naik-turun bolak-balik.

## 13. Aksesibilitas
Kurangi gerak (ikuti `prefers-reduced-motion`), penggeser guncangan, matikan gerak lambat, tanda serangan tidak hanya lewat warna, ukuran teks minimal 16 px, menu bisa dipakai dengan keyboard, Indonesia dan Inggris.

## 14. Sengaja tidak dibuat di v1
Multiplayer, papan skor daring, akun, senjata, toko, peningkatan karakter, level tambahan, mode tak berujung.

## 15. Status
| Sudah ada | Belum ada |
|---|---|
| Terbang, boost, Lesat, Kibas Sayap, Angin, batas arena | Empat babak dengan suasana berbeda |
| Naga hidup: berenang, mengintai, membidik, menembak, menghantam, oleng, terikat | Titik simpan, tingkat Santai |
| Tiga ikatan (2, 3, 4 lilitan), penunjuk arah, menu Jeda, menang, kalah, main lagi | Hujan, retakan magma, pulau yang naik |
| Serangan bola api, gelombang gempa, sapuan ekor, dan pusaran | Suling, tombol sentuh yang terlihat, rilis 1.0 |
| Pantulan air, buih, riak, percikan, kabut, abu, bara, api, asap, kilat | |
| Angin, ombak, raungan, api, sapuan, guntur, gong, gendang bertingkat | |

Semua angka rasa main ada di `src/config/tuning.ts`. Angka itu lebih baru daripada bagian 5 kalau keduanya berbeda.

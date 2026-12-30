# PADOHA

Game aksi terbang 3D di browser. Kamu adalah burung layang-layang cahaya yang harus mengikat Naga Padoha, naga yang geliatnya mengguncang bumi, di atas danau kaldera purba.

![Konsep visual](docs/konsep.jpg)

## Kendali

| Aksi | Keyboard dan mouse | Gamepad | Sentuh (lanskap) |
|---|---|---|---|
| Arah | Mouse atau WASD | Stik kiri | Stik jempol kiri melayang |
| Boost dan melilit | Tahan klik kiri atau Shift | RT | Tahan tombol Boost |
| Lesat | Spasi | A | Tombol Lesat |
| Kibas Sayap | Klik kanan atau E | X | Tombol Kibas |
| Hembusan | Q | Y | Tombol Hembus (Babak 2+) |
| Nyala | R | B | Tombol Nyala (Babak 2+) |
| Jeda | Esc | Start | Tombol Jeda di pojok |

## Perjalanan Empat Babak

1. **Turun** — Danau senja tenang. Ikuti tujuh gerbang cahaya untuk mengenal terbang, meluncur rendah, dan celah batu karang.
2. **Badai** — Hujan deras dan kilat. Ikat tiga titik (2, 3, dan 3 lilitan). Kemampuan **Hembusan** dan **Nyala** terbuka.
3. **Kaldera** — Malam di atas retakan magma. Ikat empat titik (2, 2, 3, dan 3 lilitan) di tengah hujan api, pusaran, dan semburan magma (inti melukai, tepi mengangkat dan mengisi Angin), lalu **Lesat** menembus celah tanduk.
4. **Daratan** — Cahaya fajar. Pulau hijau bangkit dari danau. Nyalakan kembali tujuh lentera perahu nelayan, lalu lihat peringkat bulu emasmu (1-5).

Tersedia tiga tingkat kesulitan saat memilih Mulai baru: **Santai** (8 bulu), **Normal** (5 bulu), dan **Murka** (3 bulu, terbuka setelah tamat). Titik simpan menyimpan babak tertinggi secara lokal.

Di menu jeda tersedia **Foto** untuk mengorbit burung, mengatur jarak (roda/cubit 4-60 m), menggeser titik pandang (WASD), menyembunyikan baris (`H`), dan menyimpan tangkapan layar PNG (`Enter`).

## Parameter URL

- `?debug=1` — tampilkan FPS, draw call, partikel, babak, serangan aktif, waktu simulasi, dan tombol salin laporan performa 20 detik terakhir
- `?babak=1..4` — langsung masuk ke babak tertentu
- `?seed=7` — benih RNG tetap
- `?kualitas=rendah|sedang|tinggi|ultra|otomatis` — paksa preset grafis
- `?autopilot=1` — biarkan burung terbang sendiri

## Menjalankan

Butuh Node.js 22.12 atau lebih baru.

```bash
npm install
npm run dev
```

`npm run check` menjalankan lint, tes, dan build sekaligus.

## Teknologi

TypeScript, Three.js (WebGL2), postprocessing, Vite, Vitest. Seluruh bentuk dibuat lewat kode dan shader, tanpa model 3D eksternal.

## Dokumen

- [Rancangan game](docs/GDD.md)
- [Aturan kerja agen](AGENTS.md)

## Tentang ceritanya

Naga Padoha berasal dari mitologi penciptaan Batak, yang punya beberapa versi. Game ini adalah tafsir bebas, bukan rujukan adat.

Versi lama repo ini (kumpulan game arcade 2D) tersimpan di tag `v0-arcade`.

# PADOHA

Game aksi terbang 3D di browser. Kamu adalah burung layang-layang cahaya yang harus mengikat Naga Padoha, naga yang geliatnya mengguncang bumi, di atas danau kaldera purba.

![Konsep visual](docs/konsep.jpg)

## Kendali

| Aksi | Keyboard dan mouse | Gamepad | Sentuh |
|---|---|---|---|
| Arah | Mouse atau WASD | Stik kiri | Geser di kiri layar |
| Boost dan melilit | Tahan klik kiri atau Shift | RT | Tahan di kanan bawah |
| Lesat | Spasi | A | Ketuk dua kali di kanan bawah |
| Kibas Sayap | Klik kanan atau E | X | Ketuk di kanan atas |
| Jeda | Esc | Start | Tombol Jeda di pojok |

Dekati cincin cahaya di tubuh naga, tahan boost, dan lilit sampai terikat (2, 3, lalu 4 lilitan). Pantulkan bola apinya untuk membuatnya oleng, naik saat gelombang gempa atau sapuan ekor, dan tahan boost untuk lolos dari pusaran.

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

# PADOHA

Game aksi terbang 3D di browser. Kamu adalah burung layang-layang cahaya yang harus mengikat Naga Padoha, naga yang geliatnya mengguncang bumi, di atas danau kaldera purba.

![Konsep visual](docs/konsep.jpg)

Status: dalam pengembangan. Yang ada sekarang adalah adegan bukti konsep, belum bisa dimainkan.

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

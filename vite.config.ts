import { defineConfig } from 'vite';

// GitHub Pages menyajikan situs di /<nama-repo>/; workflow mengisi BASE_PATH otomatis.
export default defineConfig({
  base: process.env.BASE_PATH ?? '/',
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
});

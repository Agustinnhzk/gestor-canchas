import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// En desarrollo, /api va a la API local (pnpm --filter @canchas/api dev).
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, proxy: { '/api': 'http://127.0.0.1:3210' } },
  build: { outDir: 'dist', sourcemap: true },
});

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // Relative base so the built app works at any path, including
  // https://<user>.github.io/<repo>/ on GitHub Pages.
  base: './',
  plugins: [react()],
  server: { port: 5173 },
  build: { sourcemap: false },
});

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // No file becomes a data: URL, so the Content-Security-Policy needs no data: for fonts.
  build: { assetsInlineLimit: 0 },
});

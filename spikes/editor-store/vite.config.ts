import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  base: './',
  resolve: {
    // Only the profiling build reports React commits.
    alias:
      mode === 'profiling'
        ? [{ find: /^react-dom\/client$/, replacement: 'react-dom/profiling' }]
        : [],
  },
  build: {
    outDir: mode === 'profiling' ? 'dist-profiling' : 'dist',
    rollupOptions: { input: ['reducer.html', 'external.html'] },
  },
}));

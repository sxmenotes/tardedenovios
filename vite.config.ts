import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    target: 'es2022',
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom', 'react-router-dom'],
          gsap: ['gsap', '@gsap/react'],
          supabase: ['@supabase/supabase-js', '@tanstack/react-query'],
          charts: ['recharts'],
          tickets: ['jspdf', 'qrcode'],
          scanner: ['html5-qrcode'],
        },
      },
    },
  },
});

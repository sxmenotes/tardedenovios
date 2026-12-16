import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

const BUILD_ID = Date.now().toString(36);

function cacheBusterPlugin(buildId: string): Plugin {
  return {
    name: 'tdn-cache-buster',
    transformIndexHtml(html) {
      return html
        .replace(
          '</head>',
          `  <meta name="app-build" content="${buildId}" />\n  </head>`,
        )
        .replaceAll('/og-image.jpg', `/og-image.jpg?v=${buildId}`)
        .replaceAll('/logo-tdn.png', `/logo-tdn.png?v=${buildId}`);
    },
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: JSON.stringify({ buildId }),
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), cacheBusterPlugin(BUILD_ID)],
  define: {
    __APP_BUILD_ID__: JSON.stringify(BUILD_ID),
  },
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

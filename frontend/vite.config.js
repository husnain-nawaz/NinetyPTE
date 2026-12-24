import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const resolveFrontendModule = (pkg) => path.resolve(__dirname, 'node_modules', pkg);

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],
  build: {
    rolldownOptions: {
      output: {
        assetFileNames({ names, originalFileNames }) {
          // Hostinger serves .mjs assets as text/plain, which browsers reject for module workers.
          const pdfWorker = [...names, ...originalFileNames].some((name) => /(?:^|[/\\])pdf\.worker\.min\.mjs$/.test(name));
          return pdfWorker ? 'assets/[name]-[hash].js' : 'assets/[name]-[hash].[ext]';
        },
      },
    },
  },
  resolve: {
    alias: {
      'react/jsx-dev-runtime': resolveFrontendModule('react/jsx-dev-runtime.js'),
      'react/jsx-runtime': resolveFrontendModule('react/jsx-runtime.js'),
      'react-dom/client': resolveFrontendModule('react-dom/client.js'),
      react: resolveFrontendModule('react'),
      'react-dom': resolveFrontendModule('react-dom'),
      'react-router-dom': resolveFrontendModule('react-router-dom'),
      'lucide-react': resolveFrontendModule('lucide-react'),
      '@power-seo': resolveFrontendModule('@power-seo'),
    },
    dedupe: [
      'react', 'react-dom', 'react-router-dom', 'pitchy',
      '@power-seo/content-analysis', '@puckeditor/core', '@svar-ui/react-filemanager',
      '@tiptap/pm', '@tiptap/react', '@tiptap/starter-kit', 'chart.js',
    ],
  },
  server: {
    fs: {
      allow: ['..'],
    },
    proxy: {
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true,
      },
      '^/(robots\\.txt|sitemap\\.xml)$': 'http://localhost:5000',
      '/favicon.ico': 'http://localhost:5000',
    },
  },
});

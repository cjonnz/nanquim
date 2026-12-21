import path from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      manifestFilename: 'manifest.webmanifest',
      includeAssets: [
        'assets/brand/favicon/favicon.svg',
        'assets/brand/favicon/favicon.ico',
        'assets/brand/favicon/favicon-16x16.png',
        'assets/brand/favicon/favicon-32x32.png',
        'assets/brand/favicon/apple-touch-icon.png',
        'assets/brand/logo/nanquim-logo-horizontal-dark.svg',
        'assets/brand/logo/nanquim-logo-horizontal-light.svg',
        'assets/brand/logo/nanquim-wordmark-dark.svg',
        'assets/brand/logo/nanquim-wordmark-light.svg',
        'assets/brand/symbol/nanquim-symbol.svg',
        'assets/brand/symbol/yomi-symbol.png',
      ],
      manifest: {
        id: '/',
        name: 'NANQUIM — Mangás, HQs e Manhwas',
        short_name: 'NANQUIM',
        description:
          'Sua biblioteca editorial para ler, colecionar e descobrir mangás, HQs e manhwas.',
        theme_color: '#101114',
        background_color: '#101114',
        display: 'standalone',
        orientation: 'portrait-primary',
        start_url: '/',
        scope: '/',
        lang: 'pt-BR',
        icons: [
          {
            src: '/assets/brand/icons/yomi-icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/assets/brand/icons/yomi-icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/assets/brand/icons/yomi-icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        globPatterns: ['**/*.{js,css,html,ico,png,svg,webp,woff,woff2}'],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-cache',
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 * 24 * 365,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'gstatic-fonts-cache',
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 * 24 * 365,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
          {
            // App shell & local editorial hero/showcase media only — never caches remote chapter pages
            urlPattern: ({ url, sameOrigin }) =>
              sameOrigin && /\.(?:jpg|jpeg)$/i.test(url.pathname),
            handler: 'CacheFirst',
            options: {
              cacheName: 'nanquim-hero-media-cache',
              expiration: {
                maxEntries: 40,
                maxAgeSeconds: 60 * 60 * 24 * 30,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
        ],
      },
      devOptions: {
        enabled: true,
        type: 'module',
      },
    }),
  ],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          firebase: ['firebase/app', 'firebase/auth', 'firebase/firestore', 'firebase/storage'],
          pdfjs: ['pdfjs-dist'],
        },
      },
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 3000,
    host: '0.0.0.0',
  },
});

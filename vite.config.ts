import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        injectRegister: false,
        includeAssets: ['icon.svg', 'apple-touch-icon.png', 'pwa-192x192.png', 'pwa-512x512.png', 'pwa-maskable-512x512.png'],
        manifest: {
          id: '/',
          name: 'WebUtilo | Free Local AI & File Utilities',
          short_name: 'WebUtilo',
          description: '53 free local browser AI, PDF, video, audio, image, text & developer utilities with zero uploads and $0 cost.',
          theme_color: '#070A12',
          background_color: '#070A12',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          // Precache app shell assets, lazy tool bundles, vendor chunks, PDF.js .mjs worker, and lightweight .wasm modules
          // Exclude heavy ONNX Runtime WebAssembly binaries (cached on-demand via browser Cache Storage)
          globPatterns: ['**/*.{js,mjs,css,html,ico,png,svg,woff,woff2,wasm}'],
          globIgnores: ['**/ort-wasm*', '**/vendor-ai*'],
          maximumFileSizeToCacheInBytes: 12 * 1024 * 1024,
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          skipWaiting: true,
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [
            /^\/api\//,
            /^\/og(\/|\.svg)/,
            /^\/sitemap\.xml$/,
            /^\/robots\.txt$/,
            /^\/llms(-full)?\.txt$/,
          ],
          runtimeCaching: [
            // Never cache payment, checkout, webhook, entitlement, or admin API endpoints
            {
              urlPattern: ({ url }) =>
                url.origin === self.location.origin &&
                /^\/api\/(admin|payments|checkout|pro\/(checkout|portal|entitlement|credits)|sponsors\/checkout)/.test(
                  url.pathname
                ),
              handler: 'NetworkOnly',
            },
            // Cache hashed tool logic, worker (.mjs), CSS, and WASM bundles Cache-First for instant offline execution
            {
              urlPattern: ({ url }) =>
                url.origin === self.location.origin &&
                /^\/assets\/.*\.(?:js|mjs|css|wasm)$/i.test(url.pathname),
              handler: 'CacheFirst',
              options: {
                cacheName: 'webutilo-tool-logic-v1',
                expiration: {
                  maxEntries: 120,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            // Keep read-only tool catalog metadata available offline with background revalidation
            {
              urlPattern: ({ url }) =>
                url.origin === self.location.origin &&
                /^\/api\/(tools|catalog\.json)/.test(url.pathname),
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'webutilo-catalog-cache-v1',
                expiration: {
                  maxEntries: 60,
                  maxAgeSeconds: 60 * 60 * 24 * 7,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            // Public pricing/sponsor listings: Network-First with fast offline fallback so UI never hangs
            {
              urlPattern: ({ url }) =>
                url.origin === self.location.origin &&
                /^\/api\/(pro\/plans|sponsors)$/.test(url.pathname),
              handler: 'NetworkFirst',
              options: {
                cacheName: 'webutilo-public-api-v1',
                networkTimeoutSeconds: 3,
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            // Local static icons and images
            {
              urlPattern: ({ url }) =>
                url.origin === self.location.origin &&
                /\.(?:png|svg|ico|webp)$/i.test(url.pathname),
              handler: 'CacheFirst',
              options: {
                cacheName: 'webutilo-static-media-v1',
                expiration: {
                  maxEntries: 40,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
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
          ],
        },
        // Keep dev SW disabled when HMR is off (vite-plugin-pwa dev SW relies on import.meta.hot);
        // full Workbox SW + manifest are always generated for production builds.
        devOptions: {
          enabled: false,
        },
      }),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    worker: {
      format: 'es',
    },
    build: {
      chunkSizeWarningLimit: 1200,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes('node_modules')) return;
            if (id.includes('@huggingface/transformers') || id.includes('onnxruntime') || id.includes('tesseract.js')) return 'vendor-ai';
            if (id.includes('pdf-lib') || id.includes('pdfjs-dist')) return 'vendor-pdf';
            if (id.includes('xlsx') || id.includes('mammoth') || id.includes('jszip')) return 'vendor-office';
            if (id.includes('lucide-react')) return 'vendor-icons';
            if (id.includes('motion')) return 'vendor-motion';
            if (id.includes('react-dom') || id.includes('/react/')) return 'vendor-react';
          },
        },
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(({mode}) => {
  const env = loadEnv(mode, process.cwd(), '');
  const publicSupabaseUrl = env.VITE_SUPABASE_URL || env.SUPABASE_URL || '';
  const publicSupabaseKey =
    env.VITE_SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_ANON_KEY || '';
  const isProdMode = mode === 'production';
  const publicTurnstileSiteKey =
    env.VITE_TURNSTILE_SITE_KEY ||
    env.TURNSTILE_SITE_KEY ||
    (isProdMode ? '' : '1x00000000000000000000AA');
  const assetVersion =
    (env.VERCEL_GIT_COMMIT_SHA || process.env.VERCEL_GIT_COMMIT_SHA || '').slice(0, 8) ||
    Date.now().toString(36);

  return {
    define: {
      __AAKANKSHA_SUPABASE_URL__: JSON.stringify(publicSupabaseUrl),
      __AAKANKSHA_SUPABASE_KEY__: JSON.stringify(publicSupabaseKey),
      __AAKANKSHA_TURNSTILE_SITE_KEY__: JSON.stringify(publicTurnstileSiteKey),
      __AAKANKSHA_ASSET_VERSION__: JSON.stringify(assetVersion),
    },
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'img/logo.png',
          'icons/icon-192.png',
          'icons/icon-512.png',
          'icons/apple-touch-icon.png',
          'sw-push.js',
        ],
        manifest: {
          name: 'AAKANKSHA 2027 — Institute of Science, BHU',
          short_name: 'AAKANKSHA 2027',
          description:
            'Official youth festival portal of the Institute of Science, Banaras Hindu University.',
          start_url: '/',
          scope: '/',
          display: 'standalone',
          orientation: 'portrait-primary',
          background_color: '#07070D',
          theme_color: '#07070D',
          icons: [
            {
              src: `/icons/icon-192.png?v=${assetVersion}`,
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: `/icons/icon-512.png?v=${assetVersion}`,
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: `/icons/icon-512.png?v=${assetVersion}`,
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
          shortcuts: [
            {
              name: 'Admin Portal',
              short_name: 'Admin',
              description: 'Open AAKANKSHA 2027 Admin Console',
              url: '/admin',
              icons: [
                {
                  src: `/icons/icon-192.png?v=${assetVersion}`,
                  sizes: '192x192',
                  type: 'image/png',
                },
              ],
            },
            {
              name: 'Superadmin Console',
              short_name: 'Superadmin',
              description: 'Open AAKANKSHA 2027 Superadmin Console',
              url: '/superadmin',
              icons: [
                {
                  src: `/icons/icon-192.png?v=${assetVersion}`,
                  sizes: '192x192',
                  type: 'image/png',
                },
              ],
            },
          ],
        },
        workbox: {
          importScripts: ['/sw-push.js'],
          cleanupOutdatedCaches: true,
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\/api\//],
          globPatterns: ['**/*.{js,css,html,ico,png,svg,webp,woff2}'],
          maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
          runtimeCaching: [
            {
              urlPattern: /^\/api\//,
              handler: 'NetworkOnly',
            },
            {
              urlPattern: /^https:\/\/.*\.supabase\.co\/rest\/v1\//,
              handler: 'NetworkOnly',
            },
            {
              urlPattern: /^\/(?:img|icons)\//,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'aakanksha-images',
                expiration: {
                  maxEntries: 120,
                  maxAgeSeconds: 7 * 24 * 60 * 60,
                },
              },
            },
          ],
        },
      }),
      {
        name: 'version-html-assets',
        transformIndexHtml(html: string) {
          return html.replace(
            /(href="\/(?:img|icons)\/[^"?]+)(")/g,
            `$1?v=${assetVersion}$2`
          );
        },
      },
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
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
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

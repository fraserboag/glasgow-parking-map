import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const DEFAULT_SITE_URL = 'https://glasgow-parking-map.vercel.app';

function resolveSiteUrl(): string {
  const raw =
    process.env.VITE_SITE_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : DEFAULT_SITE_URL);
  return raw.replace(/\/+$/, '');
}

function seoStaticAssetsPlugin(siteUrl: string): Plugin {
  const lastMod = new Date().toISOString().slice(0, 10);

  return {
    name: 'seo-static-assets',
    transformIndexHtml(html) {
      return html.replaceAll('%SITE_URL%', siteUrl);
    },
    closeBundle() {
      const distDir = resolve(__dirname, 'dist');
      for (const file of ['robots.txt', 'sitemap.xml']) {
        const filePath = resolve(distDir, file);
        try {
          const content = readFileSync(filePath, 'utf8')
            .replaceAll(DEFAULT_SITE_URL, siteUrl)
            .replaceAll('%SITE_URL%', siteUrl)
            .replaceAll('%LASTMOD%', lastMod);
          writeFileSync(filePath, content, 'utf8');
        } catch {
          // Ignore if file is absent in non-standard builds
        }
      }
    },
  };
}

export default defineConfig(() => {
  const siteUrl = resolveSiteUrl();

  return {
    plugins: [react(), tailwindcss(), seoStaticAssetsPlugin(siteUrl)],
    server: {
      port: 5173,
      host: true,
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks: {
            maplibre: ['maplibre-gl'],
            'react-vendor': ['react', 'react-dom', 'react-dom/client'],
            icons: ['lucide-react'],
          },
        },
      },
    },
  };
});

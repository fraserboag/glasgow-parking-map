import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { GUIDES } from './lib/guidesConfig.mjs';
import { DEFAULT_SITE_URL, resolveSiteUrl } from './lib/siteConfig.mjs';
import {
  renderAboutPage,
  renderGuidePage,
  renderGuidesIndexPage,
} from './lib/ssrRenderer.mjs';

function buildSitemapXml(siteUrl: string, lastMod: string): string {
  const urls: Array<{ loc: string; changefreq: string; priority: string }> = [
    { loc: `${siteUrl}/`, changefreq: 'weekly', priority: '1.0' },
    { loc: `${siteUrl}/guides`, changefreq: 'weekly', priority: '0.8' },
    ...GUIDES.map((g) => ({
      loc: `${siteUrl}/guides/${g.slug}`,
      changefreq: 'weekly',
      priority: '0.7',
    })),
    { loc: `${siteUrl}/about`, changefreq: 'monthly', priority: '0.5' },
  ];

  const entries = urls
    .map(
      (u) => `  <url>
    <loc>${u.loc}</loc>
    <lastmod>${lastMod}</lastmod>
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`,
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`;
}

function seoStaticAssetsPlugin(siteUrl: string): Plugin {
  const lastMod = new Date().toISOString().slice(0, 10);

  return {
    name: 'seo-static-assets',
    transformIndexHtml(html) {
      return html.replaceAll('%SITE_URL%', siteUrl);
    },
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (req.method !== 'GET' || !req.url) return next();
        const url = new URL(req.url, 'http://localhost');
        const pathname = url.pathname.replace(/\/+$/, '') || '/';

        try {
          let rendered = null;
          if (pathname === '/about') {
            rendered = await renderAboutPage(siteUrl);
          } else if (pathname === '/guides') {
            rendered = await renderGuidesIndexPage(siteUrl);
          } else if (pathname.startsWith('/guides/')) {
            const slug = decodeURIComponent(pathname.slice('/guides/'.length));
            if (slug && !slug.includes('/')) {
              rendered = await renderGuidePage(slug, siteUrl);
            }
          }

          if (rendered) {
            res.statusCode = rendered.status;
            res.setHeader('Content-Type', 'text/html; charset=utf-8');
            res.end(rendered.html);
            return;
          }
        } catch (err) {
          return next(err);
        }

        return next();
      });
    },
    closeBundle() {
      const distDir = resolve(__dirname, 'dist');
      const robotsPath = resolve(distDir, 'robots.txt');
      try {
        const content = readFileSync(robotsPath, 'utf8')
          .replaceAll('https://glasgow-parking-map.vercel.app', siteUrl)
          .replaceAll(DEFAULT_SITE_URL, siteUrl)
          .replaceAll('%SITE_URL%', siteUrl);
        writeFileSync(robotsPath, content, 'utf8');
      } catch {
        // Ignore if file is absent in non-standard builds
      }

      try {
        writeFileSync(resolve(distDir, 'sitemap.xml'), buildSitemapXml(siteUrl, lastMod), 'utf8');
      } catch {
        // Ignore if dist dir is unavailable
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

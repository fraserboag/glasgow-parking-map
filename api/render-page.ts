/**
 * Vercel Serverless Function: Edge-cached SSR for About & SEO Parking Guide pages.
 *
 * Rewritten from:
 * - /about          -> /api/render-page?route=about
 * - /guides         -> /api/render-page?route=guides
 * - /guides/:slug   -> /api/render-page?route=guide&slug=:slug
 *
 * Responses are cached at Vercel's Edge CDN for 24 hours (7d stale-while-revalidate)
 * while staying automatically up to date with Glasgow City Council & GlasgowGIS data
 * without requiring site rebuilds.
 */

import { resolveSiteUrl } from '../lib/siteConfig.mjs';
import {
  renderAboutPage,
  renderGuidePage,
  renderGuidesIndexPage,
  renderNotFoundPage,
} from '../lib/ssrRenderer.mjs';

const HTML_CACHE_HEADERS = {
  'Content-Type': 'text/html; charset=utf-8',
  'Cache-Control': 'public, s-maxage=86400, stale-while-revalidate=604800',
};

const NOT_FOUND_HEADERS = {
  'Content-Type': 'text/html; charset=utf-8',
  'Cache-Control': 'no-store',
};

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const route = (url.searchParams.get('route') ?? '').trim().toLowerCase();
  const slug = (url.searchParams.get('slug') ?? '').trim();
  const siteUrl = resolveSiteUrl();

  try {
    let rendered;
    if (route === 'about') {
      rendered = await renderAboutPage(siteUrl);
    } else if (route === 'guides') {
      rendered = await renderGuidesIndexPage(siteUrl);
    } else if (route === 'guide' && slug) {
      rendered = await renderGuidePage(slug, siteUrl);
    } else {
      rendered = renderNotFoundPage(url.pathname, siteUrl);
    }

    return new Response(rendered.html, {
      status: rendered.status,
      headers: rendered.status === 200 ? HTML_CACHE_HEADERS : NOT_FOUND_HEADERS,
    });
  } catch (err) {
    console.error('SSR render error:', err);
    return new Response('Internal Server Error', {
      status: 500,
      headers: NOT_FOUND_HEADERS,
    });
  }
}

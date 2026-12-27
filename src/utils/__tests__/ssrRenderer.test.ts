import { describe, expect, it } from 'vitest';
import { GUIDES } from '../../../lib/guidesConfig.mjs';
import {
  renderAboutPage,
  renderGuidePage,
  renderGuidesIndexPage,
  renderNotFoundPage,
} from '../../../lib/ssrRenderer.mjs';

const TEST_SITE_URL = 'https://glasgowparkingmap.boag.online';

describe('SSR page renderer', () => {
  it('renders /about with author, email, data sources, and JSON-LD', async () => {
    const res = await renderAboutPage(TEST_SITE_URL);
    expect(res.status).toBe(200);
    expect(res.html).toContain('Fraser Boag');
    expect(res.html).toContain('fraser.boag@gmail.com');
    expect(res.html).toContain('https://www.boag.online');
    expect(res.html).toContain('https://glasgowparkingmap.boag.online/about');
    expect(res.html).toContain('application/ld+json');
    expect(res.html).toContain('Data Accuracy');
    expect(res.html).toContain('Get in touch');
    expect(res.html).toContain('Other maps');
    expect(res.html).toContain('Glasgow Cycling Map');
    expect(res.html).toContain('https://glasgowcyclingmap.boag.online');
  });

  it('renders /guides index linking to every configured guide', async () => {
    const res = await renderGuidesIndexPage(TEST_SITE_URL);
    expect(res.status).toBe(200);
    expect(res.html).toContain('Glasgow Parking Guides');
    for (const guide of GUIDES) {
      expect(res.html).toContain(`/guides/${guide.slug}`);
    }
  });

  it('renders every SEO guide page with live/snapshot listings and map deep links', async () => {
    for (const guide of GUIDES) {
      const res = await renderGuidePage(guide.slug, TEST_SITE_URL);
      expect(res.status).toBe(200);
      expect(res.html).toContain(guide.title);
      expect(res.html).toContain(`https://glasgowparkingmap.boag.online/guides/${guide.slug}`);
      expect(res.html).toContain('/?id=');
      expect(res.html).toContain('application/ld+json');
      expect(res.html).not.toContain('>1 spaces<');
    }
  });

  it('returns 404 for unknown guide slugs', async () => {
    const res = await renderGuidePage('non-existent-guide', TEST_SITE_URL);
    expect(res.status).toBe(404);
    expect(res.html).toContain('Page not found');

    const direct404 = renderNotFoundPage('/nope', TEST_SITE_URL);
    expect(direct404.status).toBe(404);
  });
});

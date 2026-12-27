/**
 * Server-side HTML renderer for ancillary content pages:
 * - /about
 * - /guides
 * - /guides/:slug
 *
 * Emits fast, self-contained semantic HTML with clean editorial typography,
 * matching the interactive map's colour palette with zero JS runtime overhead.
 */

import { GUIDE_BY_SLUG, GUIDES } from './guidesConfig.mjs';
import { AUTHOR, OTHER_MAPS, resolveSiteUrl, SITE_NAME } from './siteConfig.mjs';
import { formatDistance, getGuideListings, loadSsrDataset } from './ssrData.mjs';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeJsonLd(obj) {
  return JSON.stringify(obj).replace(/</g, '\\u003c');
}

function getGuideAccentColor(dataKind) {
  switch (dataKind) {
    case 'outside-lez':
      return '#E05363'; // LEZ Coral-Rose
    case 'park-and-ride':
      return '#7E57C2'; // Park & Ride Iris
    case 'blue-badge':
      return '#1987BD'; // Blue Badge Cerulean
    case 'ev-charging':
      return '#1BA37E'; // EV Rapid Jade
    default:
      return '#1E50B5'; // Car Park Material Cobalt
  }
}

const SHARED_STYLES = `
:root {
  --brand: #1E50B5;
  --brand-hover: #174099;
  --brand-soft: #F3F7FE;
  --ink: #0F172A;
  --ink-body: #334155;
  --ink-muted: #64748B;
  --ink-faint: #94A3B8;
  --bg: #FFFFFF;
  --surface-subtle: #F8FAFC;
  --border: #E2E8F0;
  --border-subtle: #F1F5F9;
  --outside-lez: #0D7A67;
  --inside-lez: #BE123C;
}
*, *::before, *::after { box-sizing: border-box; }
html { -webkit-text-size-adjust: 100%; }
body {
  margin: 0;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
  background: var(--bg);
  color: var(--ink);
  font-size: 16px;
  line-height: 1.65;
  -webkit-font-smoothing: antialiased;
}
a { color: var(--brand); text-decoration: none; }
a:hover { text-decoration: underline; }
.container { max-width: 960px; margin: 0 auto; padding: 0 24px; }
.reading-col { max-width: 680px; }

/* Header */
.site-header {
  position: sticky;
  top: 0;
  z-index: 20;
  background: rgba(255, 255, 255, 0.94);
  backdrop-filter: blur(10px);
  border-bottom: 1px solid var(--border);
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.04);
}
.header-inner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  min-height: 64px;
  padding-top: 10px;
  padding-bottom: 10px;
}
.brand {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  color: var(--ink);
  font-weight: 700;
  font-size: 16px;
  letter-spacing: -0.015em;
  text-decoration: none;
  min-width: 0;
}
.brand:hover { text-decoration: none; }
.brand-logo {
  display: block;
  width: 32px;
  height: 32px;
  border-radius: 8px;
  flex-shrink: 0;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.12);
}
.site-nav {
  display: flex;
  align-items: center;
  gap: 6px;
}
.nav-tabs {
  display: flex;
  align-items: center;
  gap: 6px;
}
.site-nav a.nav-link {
  color: var(--ink-muted);
  font-size: 14px;
  font-weight: 500;
  padding: 7px 12px;
  border-radius: 8px;
  white-space: nowrap;
  transition: background 0.15s ease, color 0.15s ease;
}
.site-nav a.nav-link:hover {
  color: var(--ink);
  background: #F1F5F9;
  text-decoration: none;
}
.site-nav a.nav-link[aria-current="page"] {
  color: var(--brand);
  background: #EEF3FC;
  font-weight: 600;
  box-shadow: inset 0 0 0 1px #D5E2FA;
}
.nav-map-btn {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  margin-left: 6px;
  background: var(--brand);
  color: #fff !important;
  font-weight: 600 !important;
  font-size: 13.5px !important;
  padding: 8px 14px;
  border-radius: 8px;
  text-decoration: none !important;
  box-shadow: 0 1px 2px rgba(30, 80, 181, 0.25);
  transition: background 0.15s ease, box-shadow 0.15s ease;
}
.nav-map-btn:hover {
  background: var(--brand-hover);
  box-shadow: 0 2px 6px rgba(30, 80, 181, 0.3);
}
.nav-map-icon {
  width: 15px;
  height: 15px;
  flex-shrink: 0;
}

/* Main & Editorial Rhythm */
main { padding: 56px 0; }

.back-link {
  display: inline-block;
  font-size: 13.5px;
  font-weight: 500;
  color: var(--ink-muted);
  margin-bottom: 14px;
}
.back-link:hover {
  color: var(--brand);
  text-decoration: none;
}

.kicker {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--ink-muted);
  margin-bottom: 10px;
}
.legend-dot {
  display: inline-block;
  width: 8px;
  height: 8px;
  border-radius: 999px;
  flex-shrink: 0;
}

h1 {
  margin: 0 0 14px;
  font-size: clamp(28px, 4.2vw, 38px);
  line-height: 1.15;
  letter-spacing: -0.025em;
  color: var(--ink);
}
h2 {
  margin: 0 0 12px;
  font-size: 21px;
  line-height: 1.3;
  letter-spacing: -0.015em;
  color: var(--ink);
}
h3 {
  margin: 0 0 6px;
  font-size: 16px;
  line-height: 1.35;
  color: var(--ink);
}
.lead {
  margin: 0;
  font-size: 17.5px;
  line-height: 1.6;
  color: var(--ink-body);
  max-width: 64ch;
}

.section-block {
  margin-top: 40px;
  padding-top: 32px;
  border-top: 1px solid var(--border);
}
.section-block-wide-content {
  margin-top: 40px;
}
.section-divider-top {
  padding-top: 32px;
  border-top: 1px solid var(--border);
}
.section-block-tight {
  margin-top: 32px;
}
.section-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 14px;
}
.section-meta {
  font-size: 13px;
  color: var(--ink-muted);
}

/* Map Strip Callout */
.map-strip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
  margin-top: 24px;
  padding: 14px 18px;
  background: var(--brand-soft);
  border-left: 3px solid var(--brand);
  border-radius: 0 8px 8px 0;
}
.map-strip-text {
  font-size: 14.5px;
  color: var(--ink-body);
  margin: 0;
}
.map-strip-link {
  font-size: 14px;
  font-weight: 600;
  color: var(--brand);
  white-space: nowrap;
}

/* Tables */
.table-wrap {
  overflow-x: auto;
  margin-top: 12px;
  border-top: 1px solid var(--border);
  border-bottom: 1px solid var(--border);
}
table {
  width: 100%;
  border-collapse: collapse;
  font-size: 14.5px;
  font-variant-numeric: tabular-nums;
}
th {
  text-align: left;
  font-size: 11.5px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--ink-muted);
  background: var(--surface-subtle);
  border-bottom: 1px solid var(--border);
  padding: 10px 14px 10px 0;
  white-space: nowrap;
}
th:first-child { padding-left: 4px; }
th:last-child { padding-right: 4px; }
td {
  border-bottom: 1px solid var(--border-subtle);
  padding: 13px 14px 13px 0;
  vertical-align: top;
  color: var(--ink-body);
}
td:first-child { padding-left: 4px; }
td:last-child { padding-right: 4px; }
tbody tr:last-child td { border-bottom: none; }
tbody tr:hover td { background: #FAFBFD; }
.cp-name {
  font-weight: 600;
  color: var(--ink);
  display: block;
  line-height: 1.35;
}
.cp-meta {
  font-size: 13px;
  color: var(--ink-muted);
  display: block;
  margin-top: 2px;
}
.spaces-text {
  font-size: 13.5px;
  color: var(--ink-body);
  white-space: nowrap;
}
.spaces-sep {
  color: var(--ink-faint);
  margin: 0 5px;
}
.lez-status {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  font-weight: 500;
  white-space: nowrap;
}
.lez-dot {
  width: 7px;
  height: 7px;
  border-radius: 999px;
  flex-shrink: 0;
}
.lez-outside { color: var(--outside-lez); }
.lez-outside .lez-dot { background: var(--outside-lez); }
.lez-inside { color: var(--inside-lez); }
.lez-inside .lez-dot { background: var(--inside-lez); }
.lez-unknown { color: var(--ink-muted); }
.lez-unknown .lez-dot { background: var(--ink-faint); }
.row-map-link {
  font-size: 13.5px;
  font-weight: 600;
  color: var(--brand);
  white-space: nowrap;
}

/* Directory list (for /guides & related guides) */
.directory-list {
  list-style: none;
  margin: 0;
  padding: 0;
  border-top: 1px solid var(--border);
}
.directory-item {
  border-bottom: 1px solid var(--border);
}
.directory-link {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 20px;
  padding: 18px 6px;
  color: inherit;
  text-decoration: none;
  transition: background 0.12s ease;
}
.directory-link:hover {
  background: var(--surface-subtle);
  text-decoration: none;
}
.directory-link:hover .directory-title {
  color: var(--brand);
}
.directory-main { min-width: 0; }
.directory-title-row {
  display: grid;
  grid-template-columns: 8px 1fr;
  align-items: start;
  gap: 10px;
}
.directory-title-row .legend-dot {
  margin-top: 7px;
}
.directory-title {
  font-size: 16.5px;
  line-height: 1.3;
  font-weight: 650;
  color: var(--ink);
  transition: color 0.12s ease;
}
.directory-desc {
  margin: 5px 0 0 18px;
  font-size: 14px;
  line-height: 1.5;
  color: var(--ink-muted);
  max-width: 62ch;
}
.directory-count {
  font-size: 13.5px;
  font-weight: 500;
  color: var(--ink-muted);
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
  flex-shrink: 0;
}
.directory-link:hover .directory-count { color: var(--brand); }

/* Prose */
.prose p {
  margin: 0 0 16px;
  color: var(--ink-body);
}
.prose p:last-child { margin-bottom: 0; }
.prose section + section { margin-top: 28px; }

/* Native HTML FAQ Accordions */
.faq-accordion {
  border-top: 1px solid var(--border);
  margin-top: 16px;
}
.faq-accordion details {
  border-bottom: 1px solid var(--border);
}
.faq-accordion summary {
  list-style: none;
  cursor: pointer;
  padding: 15px 0;
  font-size: 15.5px;
  font-weight: 600;
  color: var(--ink);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}
.faq-accordion summary::-webkit-details-marker { display: none; }
.faq-accordion summary::after {
  content: "+";
  font-size: 18px;
  font-weight: 400;
  color: var(--ink-muted);
  line-height: 1;
  flex-shrink: 0;
}
.faq-accordion details[open] summary::after {
  content: "−";
  color: var(--brand);
}
.faq-accordion details p {
  margin: 0 0 16px;
  font-size: 14.5px;
  line-height: 1.65;
  color: var(--ink-body);
}

/* Understated Callout / Note */
.note-bar {
  margin-top: 32px;
  padding: 14px 18px;
  border-left: 3px solid #D97706;
  background: #FFFDF5;
  font-size: 14px;
  color: var(--ink-body);
  border-radius: 0 6px 6px 0;
}
.note-bar strong { color: var(--ink); }

.email-text {
  font-weight: 600;
  color: var(--ink);
  user-select: all;
}

.about-meta-list {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 24px;
  margin: 18px 0 0;
  padding: 0;
  list-style: none;
  font-size: 14.5px;
  color: var(--ink-muted);
}

/* Footer */
.site-footer {
  border-top: 1px solid var(--border);
  background: var(--surface-subtle);
  padding: 36px 0 44px;
  font-size: 13px;
  color: var(--ink-muted);
}
.footer-data {
  margin: 0;
  line-height: 1.6;
}
.footer-data a {
  color: var(--ink-body);
  font-weight: 500;
  text-decoration: underline;
  text-underline-offset: 2px;
}
.footer-data a:hover { color: var(--brand); }

@media (max-width: 700px) {
  .container { padding: 0 16px; }
  main { padding: 32px 0; }
  h1 { font-size: clamp(24px, 6.5vw, 32px); line-height: 1.2; }
  .lead { font-size: 16px; }

  /* Two-row mobile header: Brand + Map CTA on top, clean 2-col tabs below */
  .header-inner {
    display: grid;
    grid-template-columns: 1fr auto;
    row-gap: 10px;
    column-gap: 12px;
    min-height: 0;
    padding-top: 10px;
    padding-bottom: 10px;
  }
  .brand { font-size: 15px; gap: 8px; }
  .brand-logo { width: 28px; height: 28px; border-radius: 7px; }
  .site-nav { display: contents; }
  .nav-map-btn {
    grid-column: 2;
    grid-row: 1;
    margin-left: 0;
    padding: 7px 12px;
    font-size: 13px !important;
  }
  .nav-tabs {
    grid-column: 1 / -1;
    grid-row: 2;
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
    padding-top: 8px;
    border-top: 1px solid var(--border-subtle);
  }
  .site-nav a.nav-link {
    text-align: center;
    padding: 7px 10px;
    font-size: 13.5px;
    background: var(--surface-subtle);
  }

  /* Guides directory list */
  .directory-link {
    flex-direction: column;
    align-items: flex-start;
    gap: 8px;
    padding: 16px 2px;
  }
  .directory-title { font-size: 15.5px; line-height: 1.3; }
  .directory-title-row .legend-dot { margin-top: 6px; }
  .directory-desc { font-size: 13.5px; margin-left: 18px; }
  .directory-count { margin-left: 18px; font-size: 13px; }

  /* Map banner */
  .map-strip {
    flex-direction: column;
    align-items: flex-start;
    gap: 10px;
    padding: 14px 16px;
  }
  .map-strip-link { white-space: normal; }

  /* Tables -> Mobile Cards */
  .table-wrap {
    overflow: visible;
    border: none;
    margin-top: 14px;
  }
  .table-wrap table,
  .table-wrap tbody {
    display: block;
    width: 100%;
  }
  .table-wrap thead {
    display: none;
  }
  .table-wrap tbody {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .table-wrap tbody tr {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 14px 16px;
    border: 1px solid var(--border);
    border-radius: 12px;
    background: var(--bg);
    box-shadow: 0 1px 2px rgba(15, 23, 42, 0.03);
  }
  .table-wrap tbody tr:hover td { background: transparent; }
  .table-wrap td {
    display: block;
    padding: 0;
    border: none;
  }
  .table-wrap td:first-child,
  .table-wrap td:last-child { padding: 0; }
  .table-wrap td.td-primary {
    padding-bottom: 8px;
    border-bottom: 1px solid var(--border-subtle);
  }
  .table-wrap td.td-primary .cp-name {
    font-size: 15.5px;
    line-height: 1.3;
  }
  .table-wrap td.td-meta {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
    font-size: 13.5px;
    text-align: right;
  }
  .table-wrap td.td-meta::before {
    content: attr(data-label);
    color: var(--ink-muted);
    font-size: 12.5px;
    font-weight: 500;
    text-align: left;
    flex-shrink: 0;
  }
  .table-wrap td.td-action {
    padding-top: 4px;
    text-align: center !important;
  }
  .table-wrap td.td-action .row-map-link {
    display: block;
    width: 100%;
    padding: 8px 12px;
    border-radius: 8px;
    background: var(--brand-soft);
    color: var(--brand);
    font-size: 13.5px;
  }
  .spaces-text { white-space: normal; }
}
@media (max-width: 400px) {
  .map-btn-full { display: none; }
}
`;

function renderLayout({
  title,
  description,
  canonicalPath,
  currentNav,
  ogType = 'website',
  robots = 'index, follow, max-image-preview:large, max-snippet:-1',
  jsonLd,
  bodyHtml,
  siteUrl,
}) {
  const canonicalUrl = canonicalPath ? `${siteUrl}${canonicalPath}` : null;
  const ogImage = `${siteUrl}/og-image.jpg`;
  const isVercel = typeof process !== 'undefined' && Boolean(process.env?.VERCEL);

  return `<!doctype html>
<html lang="en-GB">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}" />
  <meta name="robots" content="${escapeHtml(robots)}" />
  <meta name="theme-color" content="#1E50B5" />
  ${canonicalUrl ? `<link rel="canonical" href="${escapeHtml(canonicalUrl)}" />` : ''}
  <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
  <link rel="manifest" href="/manifest.webmanifest" />
  <meta property="og:type" content="${escapeHtml(ogType)}" />
  <meta property="og:locale" content="en_GB" />
  <meta property="og:site_name" content="${escapeHtml(SITE_NAME)}" />
  <meta property="og:title" content="${escapeHtml(title)}" />
  <meta property="og:description" content="${escapeHtml(description)}" />
  ${canonicalUrl ? `<meta property="og:url" content="${escapeHtml(canonicalUrl)}" />` : ''}
  <meta property="og:image" content="${escapeHtml(ogImage)}" />
  <meta property="og:image:type" content="image/jpeg" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:image:alt" content="${escapeHtml(title)}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escapeHtml(title)}" />
  <meta name="twitter:description" content="${escapeHtml(description)}" />
  <meta name="twitter:image" content="${escapeHtml(ogImage)}" />
  <style>${SHARED_STYLES}</style>
  ${jsonLd ? `<script type="application/ld+json">${safeJsonLd(jsonLd)}</script>` : ''}
  ${isVercel ? '<script defer src="/_vercel/insights/script.js"></script>' : ''}
</head>
<body>
  <header class="site-header">
    <div class="container header-inner">
      <a class="brand" href="/">
        <img class="brand-logo" src="/favicon.svg" alt="" aria-hidden="true" width="30" height="30" />
        <span>${escapeHtml(SITE_NAME)}</span>
      </a>
      <nav class="site-nav" aria-label="Main navigation">
        <div class="nav-tabs">
          <a class="nav-link" href="/guides"${currentNav === 'guides' ? ' aria-current="page"' : ''}>Parking Guides</a>
          <a class="nav-link" href="/about"${currentNav === 'about' ? ' aria-current="page"' : ''}>About</a>
        </div>
        <a class="nav-map-btn" href="/" target="_blank" rel="noopener">
          <svg class="nav-map-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21" />
            <line x1="9" y1="3" x2="9" y2="18" />
            <line x1="15" y1="6" x2="15" y2="21" />
          </svg>
          <span><span class="map-btn-full">Interactive </span>Map</span>
        </a>
      </nav>
    </div>
  </header>

  <main>
    <div class="container">
      ${bodyHtml}
    </div>
  </main>

  <footer class="site-footer">
    <div class="container">
      <p class="footer-data reading-col">
        Data sources: Glasgow City Council Open Data (OGL v3.0), GlasgowGIS (OGL v3.0), Open Charge Map (CC BY 4.0), OpenStreetMap &amp; Nominatim (ODbL), and CARTO. <a href="/about">More info</a>
      </p>
    </div>
  </footer>
</body>
</html>`;
}

function renderLezStatus(insideLez) {
  if (insideLez === false) {
    return '<span class="lez-status lez-outside"><span class="lez-dot" aria-hidden="true"></span>Outside LEZ</span>';
  }
  if (insideLez === true) {
    return '<span class="lez-status lez-inside"><span class="lez-dot" aria-hidden="true"></span>Inside LEZ</span>';
  }
  return '<span class="lez-status lez-unknown"><span class="lez-dot" aria-hidden="true"></span>Check LEZ</span>';
}

function renderSpacesSummary(cp) {
  const parts = [];
  if (cp.totalCapacity) parts.push(`${cp.totalCapacity} spaces`);
  if (cp.disabledSpaces) parts.push(`${cp.disabledSpaces} Blue Badge`);
  if (cp.evSpaces) parts.push(`${cp.evSpaces} EV`);

  if (parts.length === 0) {
    return '<span style="color:var(--ink-muted);font-size:13.5px;">Unknown</span>';
  }
  return `<span class="spaces-text">${parts.map(escapeHtml).join('<span class="spaces-sep">·</span>')}</span>`;
}

function renderGuideTable(guide, listings, dataset) {
  const { items, kind, showDistance, distanceLabel } = listings;
  const freshLabel = dataset.isLive
    ? 'Live from Glasgow City Council & GlasgowGIS'
    : 'Snapshot from Glasgow City Council & GlasgowGIS';

  if (items.length === 0) {
    return `
      <section class="section-block-tight">
        <div class="reading-col section-divider-top">
          <h2>${escapeHtml(guide.tableTitle)}</h2>
          <p style="color:var(--ink-muted);margin:0;">
            No matching car parks were returned right now. Try opening the <a href="${escapeHtml(guide.mapCta.href)}" target="_blank" rel="noopener">interactive map</a> to view all layers.
          </p>
        </div>
      </section>`;
  }

  if (kind === 'park-and-ride') {
    const rows = items
      .map(
        (site) => `
        <tr>
          <td class="td-primary">
            <span class="cp-name">${escapeHtml(site.name)}</span>
            <span class="cp-meta">${escapeHtml(site.status)}</span>
          </td>
          ${showDistance ? `<td class="td-meta" data-label="${escapeHtml(distanceLabel || 'Distance')}" style="white-space:nowrap;">${escapeHtml(formatDistance(site.distanceMeters))}</td>` : ''}
          <td class="td-meta" data-label="LEZ">${renderLezStatus(site.insideLez)}</td>
          <td class="td-action" style="text-align:right;">
            <a class="row-map-link" href="/?id=${encodeURIComponent(site.id)}" target="_blank" rel="noopener">View on map →</a>
          </td>
        </tr>`,
      )
      .join('');

    return `
      <section class="section-block-tight">
        <div class="reading-col section-divider-top">
          <div class="section-head">
            <div>
              <h2 style="margin-bottom:4px;">${escapeHtml(guide.tableTitle)} (${items.length})</h2>
              <p class="section-meta" style="margin:0;">${escapeHtml(guide.tableSubtitle)} ${escapeHtml(freshLabel)}.</p>
            </div>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Park &amp; Ride Site</th>
                ${showDistance ? `<th>${escapeHtml(distanceLabel || 'Distance')}</th>` : ''}
                <th>LEZ</th>
                <th style="text-align:right;">Location</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </section>`;
  }

  const rows = items
    .map((cp) => {
      const locationParts = [cp.address, cp.postcode].filter(Boolean);
      const locationText = locationParts.join(', ');
      return `
        <tr>
          <td class="td-primary">
            <span class="cp-name">${escapeHtml(cp.name)}</span>
            <span class="cp-meta">${escapeHtml(locationText || cp.operator || cp.ownership)}</span>
          </td>
          ${showDistance ? `<td class="td-meta" data-label="${escapeHtml(distanceLabel || 'Distance')}" style="white-space:nowrap;">${escapeHtml(formatDistance(cp.distanceMeters))}</td>` : ''}
          <td class="td-meta" data-label="Capacity">${renderSpacesSummary(cp)}</td>
          <td class="td-meta" data-label="LEZ">${renderLezStatus(cp.insideLez)}</td>
          <td class="td-action" style="text-align:right;">
            <a class="row-map-link" href="/?id=${encodeURIComponent(cp.id)}" target="_blank" rel="noopener">View on map →</a>
          </td>
        </tr>`;
    })
    .join('');

  return `
    <section class="section-block-tight">
      <div class="reading-col section-divider-top">
        <div class="section-head">
          <div>
            <h2 style="margin-bottom:4px;">${escapeHtml(guide.tableTitle)} (${items.length})</h2>
            <p class="section-meta" style="margin:0;">${escapeHtml(guide.tableSubtitle)} ${escapeHtml(freshLabel)}.</p>
          </div>
        </div>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Car Park</th>
              ${showDistance ? `<th>${escapeHtml(distanceLabel || 'Distance')}</th>` : ''}
              <th>Capacity &amp; Bays</th>
              <th>LEZ</th>
              <th style="text-align:right;">Location</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </section>`;
}

export async function renderGuidePage(slug, siteUrl = resolveSiteUrl()) {
  const guide = GUIDE_BY_SLUG[slug];
  if (!guide) {
    return renderNotFoundPage(`/guides/${slug}`, siteUrl);
  }

  const dataset = await loadSsrDataset();
  const listings = getGuideListings(guide, dataset);
  const canonicalPath = `/guides/${guide.slug}`;

  const relatedGuides = (guide.relatedSlugs ?? [])
    .map((s) => GUIDE_BY_SLUG[s])
    .filter(Boolean);

  const proseHtml = guide.sections
    .map(
      (sec) => `
      <section>
        <h2>${escapeHtml(sec.heading)}</h2>
        ${sec.paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join('')}
        ${
          sec.mapLink
            ? `<p style="margin-top:12px;"><a class="row-map-link" href="${escapeHtml(sec.mapLink.href)}" target="_blank" rel="noopener">${escapeHtml(sec.mapLink.label)} →</a></p>`
            : ''
        }
      </section>`,
    )
    .join('');

  const faqHtml =
    guide.faqs?.length > 0
      ? `
      <section class="section-block reading-col">
        <h2>Common Questions</h2>
        <div class="faq-accordion">
          ${guide.faqs
            .map(
              (f, idx) => `
            <details${idx === 0 ? ' open' : ''}>
              <summary>${escapeHtml(f.question)}</summary>
              <p>${escapeHtml(f.answer)}</p>
            </details>`,
            )
            .join('')}
        </div>
      </section>`
      : '';

  const relatedHtml =
    relatedGuides.length > 0
      ? `
      <section class="section-block reading-col">
        <h2 style="margin-bottom:14px;">Related Guides</h2>
        <ul class="directory-list">
          ${relatedGuides
            .map(
              (rel) => `
            <li class="directory-item">
              <a class="directory-link" href="/guides/${encodeURIComponent(rel.slug)}">
                <div class="directory-main">
                  <div class="directory-title-row">
                    <span class="legend-dot" style="background:${getGuideAccentColor(rel.dataKind)};" aria-hidden="true"></span>
                    <span class="directory-title">${escapeHtml(rel.title)}</span>
                  </div>
                </div>
                <span class="directory-count">Read guide →</span>
              </a>
            </li>`,
            )
            .join('')}
        </ul>
      </section>`
      : '';

  const bodyHtml = `
    <div class="reading-col">
      <a class="back-link" href="/guides">← Back to all guides</a>
      <h1>${escapeHtml(guide.title)}</h1>
      <p class="lead">${escapeHtml(guide.lead)}</p>
    </div>

    <div class="map-strip reading-col">
      <p class="map-strip-text">Prefer to browse visually? Open the map with the relevant layers already switched on.</p>
      <a class="map-strip-link" href="${escapeHtml(guide.mapCta.href)}" target="_blank" rel="noopener">${escapeHtml(guide.mapCta.label)} →</a>
    </div>

    ${renderGuideTable(guide, listings, dataset)}

    <article class="reading-col prose" style="margin-top:40px;">
      ${proseHtml}
    </article>

    ${faqHtml}

    <div class="note-bar reading-col">
      <strong>Accuracy note:</strong> Listings are pulled automatically from Glasgow City Council Open Data &amp; GlasgowGIS. Tariffs, opening hours, height limits, and LEZ approach roads can change - always check the signs when you arrive. Spot something wrong? <a href="/about">Get in touch on the About page</a>.
    </div>

    ${relatedHtml}
  `;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Article',
        headline: guide.title,
        description: guide.metaDescription,
        url: `${siteUrl}${canonicalPath}`,
        inLanguage: 'en-GB',
        dateModified: dataset.fetchedAt,
        author: {
          '@type': 'Person',
          name: AUTHOR.name,
          url: AUTHOR.website,
        },
        publisher: {
          '@type': 'Organization',
          name: SITE_NAME,
          url: `${siteUrl}/`,
        },
        image: `${siteUrl}/og-image.jpg`,
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: SITE_NAME, item: `${siteUrl}/` },
          { '@type': 'ListItem', position: 2, name: 'Parking Guides', item: `${siteUrl}/guides` },
          { '@type': 'ListItem', position: 3, name: guide.title, item: `${siteUrl}${canonicalPath}` },
        ],
      },
      {
        '@type': 'ItemList',
        name: guide.tableTitle,
        numberOfItems: listings.items.length,
        itemListElement: listings.items.slice(0, 20).map((item, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          name: item.name,
          url: `${siteUrl}/?id=${encodeURIComponent(item.id)}`,
        })),
      },
      ...(guide.faqs?.length
        ? [
            {
              '@type': 'FAQPage',
              mainEntity: guide.faqs.map((f) => ({
                '@type': 'Question',
                name: f.question,
                acceptedAnswer: { '@type': 'Answer', text: f.answer },
              })),
            },
          ]
        : []),
    ],
  };

  return {
    status: 200,
    html: renderLayout({
      title: `${guide.metaTitle} | ${SITE_NAME}`,
      description: guide.metaDescription,
      canonicalPath,
      currentNav: 'guides',
      ogType: 'article',
      jsonLd,
      bodyHtml,
      siteUrl,
    }),
  };
}

export async function renderGuidesIndexPage(siteUrl = resolveSiteUrl()) {
  const dataset = await loadSsrDataset();
  const typeGuides = GUIDES.filter((g) => g.category === 'parking-type');
  const destGuides = GUIDES.filter((g) => g.category === 'destination');

  const renderRow = (guide) => {
    const count = getGuideListings(guide, dataset).items.length;
    return `
      <li class="directory-item">
        <a class="directory-link" href="/guides/${encodeURIComponent(guide.slug)}">
          <div class="directory-main">
            <div class="directory-title-row">
              <span class="legend-dot" style="background:${getGuideAccentColor(guide.dataKind)};" aria-hidden="true"></span>
              <span class="directory-title">${escapeHtml(guide.title)}</span>
            </div>
            <p class="directory-desc">${escapeHtml(guide.metaDescription)}</p>
          </div>
          <span class="directory-count">${count} car parks →</span>
        </a>
      </li>`;
  };

  const bodyHtml = `
    <div class="reading-col">
      <h1>Glasgow Parking Guides</h1>
      <p class="lead">
        Up-to-date guides to parking around Glasgow - covering car parks outside the LEZ, Park &amp; Ride, Blue Badge bays, EV charging, and major venues. Every table pulls from live public data and links straight into the map.
      </p>
    </div>

    <section style="margin-top:40px;">
      <h2 style="margin-bottom:14px;">Parking Types</h2>
      <ul class="directory-list">
        ${typeGuides.map(renderRow).join('')}
      </ul>
    </section>

    <section style="margin-top:44px;">
      <h2 style="margin-bottom:14px;">Popular Destinations</h2>
      <ul class="directory-list">
        ${destGuides.map(renderRow).join('')}
      </ul>
    </section>
  `;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: SITE_NAME, item: `${siteUrl}/` },
          { '@type': 'ListItem', position: 2, name: 'Parking Guides', item: `${siteUrl}/guides` },
        ],
      },
      {
        '@type': 'CollectionPage',
        name: 'Glasgow Parking Guides',
        url: `${siteUrl}/guides`,
        description:
          'Guides to parking in Glasgow, including car parks outside the LEZ, Park & Ride sites, Blue Badge bays, EV chargers, city centre multi-storeys, and major venues.',
      },
    ],
  };

  return {
    status: 200,
    html: renderLayout({
      title: `Glasgow Parking Guides | LEZ, Park & Ride, Blue Badge & Venues | ${SITE_NAME}`,
      description:
        'Guides to parking in Glasgow, including car parks outside the LEZ, Park & Ride sites, Blue Badge bays, EV chargers, city centre multi-storeys, and major venues.',
      canonicalPath: '/guides',
      currentNav: 'guides',
      jsonLd,
      bodyHtml,
      siteUrl,
    }),
  };
}

export async function renderAboutPage(siteUrl = resolveSiteUrl()) {
  const bodyHtml = `
    <div class="reading-col">
      <h1>About Glasgow Parking Map</h1>
      <p class="lead">
        An independent, free map bringing together Glasgow City Council car parks, city centre multi-storeys, parking meters, Blue Badge bays, EV chargers, Park &amp; Ride sites, and the Low Emission Zone in one place.
      </p>
    </div>

    <section class="section-block reading-col prose">
      <h2>Get in touch</h2>
      <p>
        Got feedback, a suggestion, or spotted something wrong on the map? Send an email to <span class="email-text">${escapeHtml(AUTHOR.email)}</span> and I'll take a look.
      </p>
    </section>

    <section class="section-block-wide-content">
      <div class="reading-col section-divider-top">
        <h2>Data Sources &amp; Licences</h2>
        <p style="color:var(--ink-body);margin:0 0 14px;">
          All map layers and guide tables come from open public datasets:
        </p>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Layer / Feature</th>
              <th>Source</th>
              <th>Licence</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td class="td-primary"><span class="cp-name">Council Car Parks &amp; LEZ Boundary</span></td>
              <td class="td-meta" data-label="Source">Glasgow City Council Open Data</td>
              <td class="td-meta" data-label="Licence"><a href="https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/" target="_blank" rel="noreferrer">OGL v3.0</a></td>
            </tr>
            <tr>
              <td class="td-primary"><span class="cp-name">City Centre Multi-Storeys, Meters, Park &amp; Ride &amp; Official Blue Badge Bays</span></td>
              <td class="td-meta" data-label="Source">GlasgowGIS Open Data</td>
              <td class="td-meta" data-label="Licence"><a href="https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/" target="_blank" rel="noreferrer">OGL v3.0</a></td>
            </tr>
            <tr>
              <td class="td-primary"><span class="cp-name">Community-Mapped Blue Badge Bays</span></td>
              <td class="td-meta" data-label="Source"><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a></td>
              <td class="td-meta" data-label="Licence">ODbL</td>
            </tr>
            <tr>
              <td class="td-primary"><span class="cp-name">Public EV Charging Stations</span></td>
              <td class="td-meta" data-label="Source"><a href="https://openchargemap.org/" target="_blank" rel="noreferrer">Open Charge Map</a></td>
              <td class="td-meta" data-label="Licence">CC BY 4.0</td>
            </tr>
            <tr>
              <td class="td-primary"><span class="cp-name">Basemap &amp; Address Search</span></td>
              <td class="td-meta" data-label="Source">CARTO Voyager &amp; OSM Nominatim</td>
              <td class="td-meta" data-label="Licence">© CARTO / © OSM</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section class="reading-col prose" style="margin-top:40px;">
      <h2>Data Accuracy</h2>
      <div class="note-bar" style="margin-top:18px;margin-bottom:18px;">
        <strong>Always check signage on-site.</strong> This map relies on third-party council and community datasets which can occasionally be outdated, incomplete, or slightly offset.
      </div>
      <p>
        Parking tariffs, opening hours, height restrictions, bay counts, temporary roadworks, and Low Emission Zone enforcement boundaries can change without notice. Glasgow Parking Map is provided for general guidance only and cannot guarantee real-time space availability or legal compliance.
      </p>
      <p>
        Greater Glasgow Blue Badge bays outside the city centre come from <a href="https://www.openstreetmap.org/" target="_blank" rel="noreferrer">OpenStreetMap</a>, and public EV chargers come from <a href="https://openchargemap.org/" target="_blank" rel="noreferrer">Open Charge Map</a>. Updating a missing bay or charger directly on those platforms helps this map and other tools stay accurate.
      </p>
    </section>

    <section class="section-block reading-col prose">
      <h2>Who Made This</h2>
      <p>
        Built and maintained by <a href="${escapeHtml(AUTHOR.website)}" target="_blank" rel="noreferrer">${escapeHtml(AUTHOR.name)}</a>, a software developer living and working in Glasgow. When I realised one day that Glasgow City Council's own maps for this data were broken (and even when they worked were sorely lacking) I decided to create my own version.
      </p>
      <p>
        You can find out more about me on my own website <a href="${escapeHtml(AUTHOR.website)}" target="_blank" rel="noreferrer">${escapeHtml(AUTHOR.websiteLabel)}</a>, or get in touch by sending an email to <span class="email-text">${escapeHtml(AUTHOR.email)}</span>.
      </p>
    </section>

    <section class="section-block reading-col">
      <h2 style="margin-bottom:14px;">Other maps</h2>
      <ul class="directory-list">
        ${OTHER_MAPS.map(
          (item) => `
          <li class="directory-item">
            <a class="directory-link" href="${escapeHtml(item.url)}" target="_blank" rel="noopener">
              <div class="directory-main">
                <div class="directory-title-row">
                  <span class="legend-dot" style="background:${escapeHtml(item.accentColor)};" aria-hidden="true"></span>
                  <span class="directory-title">${escapeHtml(item.name)}</span>
                </div>
                <p class="directory-desc">${escapeHtml(item.description)}</p>
              </div>
              <span class="directory-count">Open map →</span>
            </a>
          </li>`,
        ).join('')}
      </ul>
    </section>
  `;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'AboutPage',
        name: `About ${SITE_NAME}`,
        url: `${siteUrl}/about`,
        mainEntity: {
          '@type': 'Person',
          name: AUTHOR.name,
          url: AUTHOR.website,
          email: AUTHOR.email,
        },
      },
    ],
  };

  return {
    status: 200,
    html: renderLayout({
      title: `About & Data Sources | ${SITE_NAME}`,
      description:
        'Learn who built Glasgow Parking Map, how to get in touch, and where the car park, Blue Badge, EV charger, and LEZ data comes from.',
      canonicalPath: '/about',
      currentNav: 'about',
      jsonLd,
      bodyHtml,
      siteUrl,
    }),
  };
}

export function renderNotFoundPage(path = '/', siteUrl = resolveSiteUrl()) {
  const bodyHtml = `
    <div class="reading-col" style="padding: 32px 0;">
      <div class="kicker">
        <span class="legend-dot" style="background:var(--inside-lez);" aria-hidden="true"></span>
        <span>404</span>
      </div>
      <h1>Page not found</h1>
      <p class="lead" style="margin-bottom:24px;">
        We couldn't find <code>${escapeHtml(path)}</code>. Head back to the <a href="/">interactive map</a> or browse the <a href="/guides">Glasgow parking guides</a>.
      </p>
    </div>
  `;

  return {
    status: 404,
    html: renderLayout({
      title: `Page Not Found | ${SITE_NAME}`,
      description: 'The requested page could not be found on Glasgow Parking Map.',
      canonicalPath: null,
      currentNav: '',
      robots: 'noindex, nofollow',
      jsonLd: null,
      bodyHtml,
      siteUrl,
    }),
  };
}

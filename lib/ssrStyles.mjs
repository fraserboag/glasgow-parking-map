/** Shared inline CSS for SSR guide & about pages. */

export const SHARED_STYLES = `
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

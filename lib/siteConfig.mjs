/**
 * Shared site identity and canonical URL helpers
 * used by Vite build plugins, SSR pages, and API routes.
 */

export const DEFAULT_SITE_URL = 'https://glasgowparkingmap.boag.online';
export const SITE_NAME = 'Glasgow Parking Map';

export const AUTHOR = {
  name: 'Fraser Boag',
  email: 'fraser.boag@gmail.com',
  website: 'https://www.boag.online',
  websiteLabel: 'boag.online',
};

export function resolveSiteUrl(env = typeof process !== 'undefined' ? process.env : {}) {
  const raw = env?.VITE_SITE_URL || DEFAULT_SITE_URL;
  return String(raw).replace(/\/+$/, '');
}

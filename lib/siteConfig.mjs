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

export const OTHER_MAPS = [
  {
    name: 'Glasgow Cycling Map',
    url: 'https://glasgowcyclingmap.boag.online',
    description:
      'Interactive map of Glasgow cycle routes, National Cycle Network, City Ways, winter gritted cycleways, bike hangars, racks, and repair stands.',
    accentColor: '#15803D',
  },
];

export function resolveSiteUrl(env = typeof process !== 'undefined' ? process.env : {}) {
  const raw = env?.VITE_SITE_URL || DEFAULT_SITE_URL;
  return String(raw).replace(/\/+$/, '');
}

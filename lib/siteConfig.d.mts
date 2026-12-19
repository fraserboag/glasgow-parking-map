export const DEFAULT_SITE_URL: string;
export const SITE_NAME: string;
export const AUTHOR: {
  name: string;
  email: string;
  website: string;
  websiteLabel: string;
};
export function resolveSiteUrl(env?: Record<string, string | undefined>): string;

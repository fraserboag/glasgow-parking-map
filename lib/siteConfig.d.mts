export const DEFAULT_SITE_URL: string;
export const SITE_NAME: string;
export const AUTHOR: {
  name: string;
  email: string;
  website: string;
  websiteLabel: string;
};
export const OTHER_MAPS: readonly {
  readonly name: string;
  readonly url: string;
  readonly description: string;
  readonly accentColor: string;
}[];
export function resolveSiteUrl(env?: Record<string, string | undefined>): string;

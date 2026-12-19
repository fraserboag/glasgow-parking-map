export interface RenderedPage {
  status: number;
  html: string;
}

export function renderAboutPage(siteUrl?: string): Promise<RenderedPage>;
export function renderGuidesIndexPage(siteUrl?: string): Promise<RenderedPage>;
export function renderGuidePage(slug: string, siteUrl?: string): Promise<RenderedPage>;
export function renderNotFoundPage(path?: string, siteUrl?: string): RenderedPage;

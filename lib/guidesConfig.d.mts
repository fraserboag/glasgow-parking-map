export interface GuideDefinition {
  slug: string;
  category: 'parking-type' | 'destination';
  eyebrow: string;
  title: string;
  shortTitle: string;
  metaTitle: string;
  metaDescription: string;
  lead: string;
  mapCta: {
    label: string;
    href: string;
  };
  dataKind:
    | 'outside-lez'
    | 'park-and-ride'
    | 'blue-badge'
    | 'ev-charging'
    | 'city-centre-mscp'
    | 'council-car-parks'
    | 'destination';
  destination?: {
    name: string;
    coordinates: [number, number];
    radiusMeters: number;
    maxResults?: number;
  };
  tableTitle: string;
  tableSubtitle: string;
  sections: Array<{
    heading: string;
    paragraphs: string[];
    mapLink?: { label: string; href: string };
  }>;
  faqs: Array<{ question: string; answer: string }>;
  relatedSlugs?: string[];
}

export const GUIDES: GuideDefinition[];
export const GUIDE_BY_SLUG: Record<string, GuideDefinition | undefined>;

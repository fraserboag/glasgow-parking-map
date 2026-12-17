import type { FeatureCollection, Point } from 'geojson';

export type LandmarkCategory = 'transport' | 'civic' | 'culture' | 'hospital' | 'venue' | 'university';

export interface CityLandmark {
  id: string;
  name: string;
  category: LandmarkCategory;
  /** [lng, lat] in WGS84 */
  coordinates: [number, number];
  /** Lower number = higher label priority at wider zoom levels */
  priority: 1 | 2;
}

export const GLASGOW_LANDMARKS: CityLandmark[] = [
  // City centre & major transport hubs
  {
    id: 'george-square',
    name: 'George Square',
    category: 'civic',
    coordinates: [-4.2500, 55.8611],
    priority: 1,
  },
  {
    id: 'glasgow-central',
    name: 'Glasgow Central Station',
    category: 'transport',
    coordinates: [-4.2581, 55.8591],
    priority: 1,
  },
  {
    id: 'queen-street',
    name: 'Queen Street Station',
    category: 'transport',
    coordinates: [-4.2511, 55.8623],
    priority: 1,
  },
  {
    id: 'buchanan-bus-station',
    name: 'Buchanan Bus Station',
    category: 'transport',
    coordinates: [-4.2512, 55.8659],
    priority: 1,
  },
  {
    id: 'st-enoch',
    name: 'St Enoch',
    category: 'civic',
    coordinates: [-4.2547, 55.8576],
    priority: 2,
  },
  {
    id: 'charing-cross',
    name: 'Charing Cross',
    category: 'transport',
    coordinates: [-4.2706, 55.8662],
    priority: 1,
  },
  {
    id: 'partick-station',
    name: 'Partick Station',
    category: 'transport',
    coordinates: [-4.3086, 55.8699],
    priority: 2,
  },

  // Major venues & cultural landmarks
  {
    id: 'sec-hydro',
    name: 'SEC / OVO Hydro',
    category: 'venue',
    coordinates: [-4.2855, 55.8601],
    priority: 1,
  },
  {
    id: 'glasgow-cathedral',
    name: 'Glasgow Cathedral',
    category: 'culture',
    coordinates: [-4.2346, 55.8629],
    priority: 1,
  },
  {
    id: 'glasgow-green',
    name: 'Glasgow Green',
    category: 'culture',
    coordinates: [-4.2367, 55.8505],
    priority: 1,
  },
  {
    id: 'kelvingrove',
    name: 'Kelvingrove Museum',
    category: 'culture',
    coordinates: [-4.2906, 55.8686],
    priority: 1,
  },
  {
    id: 'riverside-museum',
    name: 'Riverside Museum',
    category: 'culture',
    coordinates: [-4.3062, 55.8651],
    priority: 2,
  },
  {
    id: 'science-centre',
    name: 'Glasgow Science Centre',
    category: 'culture',
    coordinates: [-4.2938, 55.8585],
    priority: 2,
  },
  {
    id: 'botanic-gardens',
    name: 'Botanic Gardens',
    category: 'culture',
    coordinates: [-4.2905, 55.8794],
    priority: 2,
  },
  {
    id: 'queens-park',
    name: "Queen's Park",
    category: 'culture',
    coordinates: [-4.2695, 55.8322],
    priority: 1,
  },

  // Universities
  {
    id: 'university-of-glasgow',
    name: 'University of Glasgow',
    category: 'university',
    coordinates: [-4.2882, 55.8721],
    priority: 1,
  },
  {
    id: 'strathclyde-university',
    name: 'Strathclyde University',
    category: 'university',
    coordinates: [-4.2427, 55.8615],
    priority: 2,
  },

  // Hospitals
  {
    id: 'royal-infirmary',
    name: 'Glasgow Royal Infirmary',
    category: 'hospital',
    coordinates: [-4.2356, 55.8646],
    priority: 2,
  },
  {
    id: 'qeuh',
    name: 'Queen Elizabeth Univ. Hospital',
    category: 'hospital',
    coordinates: [-4.3414, 55.8628],
    priority: 1,
  },

  // Stadiums
  {
    id: 'ibrox-stadium',
    name: 'Ibrox Stadium',
    category: 'venue',
    coordinates: [-4.3093, 55.8532],
    priority: 1,
  },
  {
    id: 'celtic-park',
    name: 'Celtic Park',
    category: 'venue',
    coordinates: [-4.2055, 55.8497],
    priority: 1,
  },
  {
    id: 'hampden-park',
    name: 'Hampden Park',
    category: 'venue',
    coordinates: [-4.2520, 55.8259],
    priority: 1,
  },
];

export const GLASGOW_LANDMARKS_GEOJSON: FeatureCollection<Point> = {
  type: 'FeatureCollection',
  features: GLASGOW_LANDMARKS.map((landmark) => ({
    type: 'Feature',
    id: landmark.id,
    geometry: {
      type: 'Point',
      coordinates: landmark.coordinates,
    },
    properties: {
      id: landmark.id,
      name: landmark.name,
      category: landmark.category,
      priority: landmark.priority,
    },
  })),
};

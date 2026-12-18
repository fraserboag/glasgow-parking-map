import { useEffect } from 'react';
import { HelpCircle, MapPin, X } from 'lucide-react';

export interface PopularCarParkSpec {
  name: string;
  area: string;
  matchKey: string;
  layerId: 'council-car-parks' | 'private-car-parks';
  coords: [number, number];
  outsideLez?: boolean;
}

export const POPULAR_CAR_PARKS: PopularCarParkSpec[] = [
  {
    name: 'Buchanan Galleries',
    area: 'City Centre (G1 2FF)',
    matchKey: 'buchanan galleries',
    layerId: 'private-car-parks',
    coords: [-4.24974, 55.86396],
  },
  {
    name: 'St Enoch Shopping Centre',
    area: 'City Centre (G1 4BW)',
    matchKey: 'st enoch shopping centre',
    layerId: 'private-car-parks',
    coords: [-4.25317, 55.85669],
  },
  {
    name: 'Concert Square',
    area: 'Cowcaddens (G4 0LU)',
    matchKey: 'concert square',
    layerId: 'council-car-parks',
    coords: [-4.25287, 55.8656],
  },
  {
    name: 'Cambridge Street',
    area: 'Sauchiehall St (G2 3HN)',
    matchKey: 'cambridge street',
    layerId: 'council-car-parks',
    coords: [-4.25875, 55.86665],
  },
  {
    name: 'Dundasvale',
    area: 'Cowcaddens (G4 0SY)',
    matchKey: 'dundasvale',
    layerId: 'council-car-parks',
    coords: [-4.258, 55.86779],
    outsideLez: true,
  },
  {
    name: 'Duke Street',
    area: 'Collegelands (G4 0UW)',
    matchKey: 'duke street',
    layerId: 'council-car-parks',
    coords: [-4.23671, 55.85954],
    outsideLez: true,
  },
  {
    name: 'SECC / OVO Hydro',
    area: 'Finnieston',
    matchKey: 'secc',
    layerId: 'council-car-parks',
    coords: [-4.28247, 55.85997],
    outsideLez: true,
  },
  {
    name: 'Kelvingrove Museum',
    area: 'West End',
    matchKey: 'kelvingove rear',
    layerId: 'council-car-parks',
    coords: [-4.2896, 55.86894],
    outsideLez: true,
  },
];

const FAQ_ITEMS = [
  {
    question: 'Where can I find council and multi-storey car parks in Glasgow city centre?',
    answer:
      'This map plots Glasgow City Council pay & display and barrier-controlled car parks alongside major city centre multi-storey car parks including Buchanan Galleries, St Enoch Shopping Centre, Concert Square, Cambridge Street, Dundasvale, Cadogan Square, Charing Cross, Duke Street, and Oswald Street (Central Station).',
  },
  {
    question: 'How do I find parking outside the Glasgow Low Emission Zone (LEZ)?',
    answer:
      'Toggle the Low Emission Zone (LEZ) boundary layer in the sidebar to see the enforcement zone on the map, or search a destination to see Outside LEZ badges on nearby car parks such as Dundasvale, Duke Street, SECC / OVO Hydro, Kelvingrove, Riverside Museum, and Subway or rail Park & Ride sites.',
  },
  {
    question: 'Does the Glasgow Parking Map show Blue Badge parking bays?',
    answer:
      'Yes. Toggle the Blue Badge Parking layer in the sidebar to view individual Blue Badge bays across Glasgow alongside car parks showing Blue Badge bay counts.',
  },
  {
    question: 'Are Park & Ride sites and EV charging bays included?',
    answer:
      'Yes. Toggle the Park & Ride and EV Charging Stations layers in the sidebar to view Glasgow Subway and rail Park & Ride sites, public EV chargers, and car parks with EV charging bays.',
  },
  {
    question: 'Where does the Glasgow Parking Map data come from?',
    answer:
      'Car parks, parking meters, Park & Ride sites, and the LEZ boundary are sourced from Glasgow City Council Open Data and GlasgowGIS (Open Government Licence v3.0). Public EV charging stations come from Open Charge Map (CC BY 4.0), and community-mapped Blue Badge bays across Greater Glasgow come from OpenStreetMap (ODbL).',
  },
];

interface ParkingGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectPopularCarPark: (carPark: PopularCarParkSpec) => void;
}

export function ParkingGuideModal({
  isOpen,
  onClose,
  onSelectPopularCarPark,
}: ParkingGuideModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex animate-backdrop-in items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="parking-guide-title"
    >
      <div
        className="flex max-h-[85vh] w-full max-w-2xl animate-card-in flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-soft text-brand">
              <HelpCircle className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 id="parking-guide-title" className="text-lg font-bold text-slate-900 sm:text-base">
                Glasgow Parking Guide &amp; FAQ
              </h2>
              <p className="text-sm text-slate-500 sm:text-xs">
                Car parks, parking meters, LEZ boundary &amp; Park &amp; Ride
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close parking guide"
            className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5 text-base text-slate-700 sm:text-sm">
          <section>
            <p className="leading-relaxed text-slate-600">
              Explore Glasgow City Council car parks, city centre multi-storey car parks, over 900
              pay &amp; display meters, Subway &amp; rail Park &amp; Ride sites, and the Glasgow Low
              Emission Zone (LEZ) boundary.
            </p>
          </section>

          <section>
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-400 sm:text-xs">
              Popular Glasgow Car Parks
            </h3>
            <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {POPULAR_CAR_PARKS.map((dest) => (
                <button
                  key={dest.name}
                  type="button"
                  onClick={() => {
                    onSelectPopularCarPark(dest);
                    onClose();
                  }}
                  className="flex items-start justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-left transition hover:border-brand-border hover:bg-brand-soft/60"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 sm:text-xs">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-brand" />
                      <span className="truncate">{dest.name}</span>
                    </div>
                    <p className="mt-0.5 pl-5 text-[13px] text-slate-500 sm:text-[11px]">{dest.area}</p>
                  </div>
                  {dest.outsideLez && (
                    <span className="shrink-0 rounded-full bg-[#ECFAF4] px-2 py-0.5 text-xs font-semibold text-[#0D7A67] ring-1 ring-[#A7E6CE] sm:text-[10px]">
                      Outside LEZ
                    </span>
                  )}
                </button>
              ))}
            </div>
          </section>

          <section>
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-400 sm:text-xs">
              Frequently Asked Questions
            </h3>
            <dl className="mt-2.5 space-y-3">
              {FAQ_ITEMS.map((item) => (
                <div
                  key={item.question}
                  className="rounded-xl border border-slate-200/80 bg-white p-3.5"
                >
                  <dt className="text-sm font-semibold text-slate-900 sm:text-xs">{item.question}</dt>
                  <dd className="mt-1.5 text-sm leading-relaxed text-slate-600 sm:text-xs">{item.answer}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      </div>
    </div>
  );
}

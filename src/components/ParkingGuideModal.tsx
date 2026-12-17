import { useEffect } from 'react';
import { HelpCircle, MapPin, X } from 'lucide-react';

interface PopularDestination {
  name: string;
  area: string;
  coords: [number, number];
  outsideLez?: boolean;
}

const POPULAR_CAR_PARKS: PopularDestination[] = [
  { name: 'Buchanan Galleries', area: 'City Centre (G1 2FF)', coords: [-4.24974, 55.86396] },
  { name: 'St Enoch Shopping Centre', area: 'City Centre (G1 4BW)', coords: [-4.25317, 55.85669] },
  { name: 'Concert Square', area: 'Cowcaddens (G4 0LU)', coords: [-4.25287, 55.8656] },
  { name: 'Cambridge Street', area: 'Sauchiehall St (G2 3HN)', coords: [-4.25875, 55.86665] },
  {
    name: 'Dundasvale',
    area: 'Cowcaddens (G4 0SY)',
    coords: [-4.258, 55.86779],
    outsideLez: true,
  },
  {
    name: 'Duke Street',
    area: 'Collegelands (G4 0UW)',
    coords: [-4.23671, 55.85954],
    outsideLez: true,
  },
  {
    name: 'SECC / OVO Hydro',
    area: 'Finnieston',
    coords: [-4.28247, 55.85997],
    outsideLez: true,
  },
  {
    name: 'Kelvingrove Museum',
    area: 'West End',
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
      'Use the Outside LEZ quick filter at the top of the map to highlight car parks located outside the Glasgow City Centre LEZ enforcement boundary, such as Dundasvale, Duke Street, SECC / OVO Hydro, Kelvingrove, Riverside Museum, and Subway or rail Park & Ride sites.',
  },
  {
    question: 'Does the Glasgow Parking Map show Blue Badge disabled parking bays?',
    answer:
      'Yes. Use the Blue Badge quick filter to highlight car parks with dedicated disabled bays, and inspect the City Centre On-Street Bays layer to locate marked central core disabled parking bays.',
  },
  {
    question: 'Are Park & Ride sites and EV charging locations included?',
    answer:
      'Yes. The map includes Glasgow Subway and rail Park & Ride sites, multi-storey car parks with EV charging bays (via the EV Bays filter), and a toggleable layer for planned Glasgow EVCI charging locations.',
  },
  {
    question: 'Where does the Glasgow Parking Map data come from?',
    answer:
      'All parking layers are sourced from official Glasgow City Council Open Data and GlasgowGIS public datasets under the Open Government Licence v3.0.',
  },
];

interface ParkingGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  onJumpToLocation: (coords: [number, number], label: string) => void;
}

export function ParkingGuideModal({
  isOpen,
  onClose,
  onJumpToLocation,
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="parking-guide-title"
    >
      <div
        className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
              <HelpCircle className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 id="parking-guide-title" className="text-base font-bold text-slate-900">
                Glasgow Parking Guide &amp; FAQ
              </h2>
              <p className="text-xs text-slate-500">
                Car parks, on-street bays, LEZ boundary &amp; Park &amp; Ride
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

        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5 text-sm text-slate-700">
          <section>
            <p className="leading-relaxed text-slate-600">
              Explore Glasgow City Council car parks, city centre multi-storey car parks, marked
              on-street parking bays, over 900 pay &amp; display meters, Subway &amp; rail Park
              &amp; Ride sites, planned EV charging hubs, and the Glasgow Low Emission Zone (LEZ)
              boundary.
            </p>
          </section>

          <section>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Popular Glasgow Car Parks
            </h3>
            <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {POPULAR_CAR_PARKS.map((dest) => (
                <button
                  key={dest.name}
                  type="button"
                  onClick={() => {
                    onJumpToLocation(dest.coords, dest.name);
                    onClose();
                  }}
                  className="flex items-start justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-left transition hover:border-blue-300 hover:bg-blue-50/60"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-blue-600" />
                      <span className="truncate">{dest.name}</span>
                    </div>
                    <p className="mt-0.5 pl-5 text-[11px] text-slate-500">{dest.area}</p>
                  </div>
                  {dest.outsideLez && (
                    <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
                      Outside LEZ
                    </span>
                  )}
                </button>
              ))}
            </div>
          </section>

          <section>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Frequently Asked Questions
            </h3>
            <dl className="mt-2.5 space-y-3">
              {FAQ_ITEMS.map((item) => (
                <div
                  key={item.question}
                  className="rounded-xl border border-slate-200/80 bg-white p-3.5"
                >
                  <dt className="text-xs font-semibold text-slate-900">{item.question}</dt>
                  <dd className="mt-1.5 text-xs leading-relaxed text-slate-600">{item.answer}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      </div>
    </div>
  );
}

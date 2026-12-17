import { useEffect, useState } from 'react';
import {
  Accessibility,
  Building2,
  Car,
  Check,
  Clock,
  ExternalLink,
  Link2,
  MapPin,
  Navigation,
  ShieldAlert,
  TrainFront,
  X,
  Zap,
} from 'lucide-react';
import { LAYER_BY_ID } from '../config/layers';
import {
  formatRelativeTimestamp,
  getAvailabilityBadgeMeta,
} from '../services/liveAvailabilityProvider';
import type { CarPark, ParkingFeature } from '../types/parking';

interface FeatureDetailPanelProps {
  feature: ParkingFeature | null;
  getShareUrl?: (feature: ParkingFeature) => string;
  onClose: () => void;
}

function DirectionsLink({ coordinates }: { coordinates: [number, number] | null }) {
  if (!coordinates) return null;
  const [lng, lat] = coordinates;
  const href = `https://www.google.com/maps/dir/?api=1&destination=${lat.toFixed(6)},${lng.toFixed(6)}`;
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-800"
    >
      <Navigation className="h-3.5 w-3.5" />
      Directions
    </a>
  );
}

function DetailRow({ label, value }: { label: string; value: string | number | null | undefined }) {
  if (value === null || value === undefined || value === '') return null;
  return (
    <div className="flex items-start justify-between gap-3 py-1.5 text-xs">
      <span className="shrink-0 text-slate-500">{label}</span>
      <span className="text-right font-medium text-slate-900">{value}</span>
    </div>
  );
}

function LiveAvailabilityCard({ carPark }: { carPark: CarPark }) {
  const { liveStatus } = carPark;
  if (!liveStatus) return null;

  const badge = getAvailabilityBadgeMeta(liveStatus);
  const occupancy =
    liveStatus.occupancyPercent ??
    (liveStatus.totalCapacity && liveStatus.spacesAvailable !== null
      ? Math.round(
          ((liveStatus.totalCapacity - liveStatus.spacesAvailable) / liveStatus.totalCapacity) *
            100,
        )
      : null);

  return (
    <div className={`mb-3 rounded-xl border p-3 ${badge.bgClass}`}>
      <div className="flex items-center justify-between gap-2">
        <span className={`inline-flex items-center gap-1.5 text-xs font-bold ${badge.textClass}`}>
          <span className={`h-2 w-2 rounded-full ${badge.dotClass}`} />
          {badge.label}
        </span>
        <span className="inline-flex items-center gap-1 text-[10px] text-slate-500">
          <Clock className="h-3 w-3" />
          Updated {formatRelativeTimestamp(liveStatus.lastUpdated)}
        </span>
      </div>
      {occupancy !== null && (
        <div className="mt-2">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/80">
            <div
              className={`h-full rounded-full ${badge.dotClass}`}
              style={{ width: `${Math.min(100, Math.max(0, occupancy))}%` }}
            />
          </div>
          <div className="mt-1 flex justify-between text-[10px] text-slate-600">
            <span>{occupancy}% occupied</span>
            {liveStatus.totalCapacity !== null && (
              <span>Capacity: {liveStatus.totalCapacity.toLocaleString()}</span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function FeatureDetailPanel({
  feature,
  getShareUrl,
  onClose,
}: FeatureDetailPanelProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!feature) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [feature, onClose]);

  if (!feature) return null;

  const layer = LAYER_BY_ID[feature.layerId];
  const accentColor = layer?.color ?? '#1d4ed8';

  const handleCopyLink = async () => {
    try {
      const url = getShareUrl ? getShareUrl(feature) : window.location.href;
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API unavailable
    }
  };

  return (
    <div
      role="dialog"
      aria-label={feature.name}
      className="absolute inset-x-3 bottom-3 z-30 max-h-[65vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl ring-1 ring-slate-900/5 sm:left-auto sm:right-4 sm:bottom-6 sm:w-96 sm:max-w-[calc(100%-2rem)]"
    >
      {/* Top accent bar */}
      <div className="h-1.5 w-full" style={{ backgroundColor: accentColor }} />

      <div className="p-4">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <span
              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white"
              style={{ backgroundColor: accentColor }}
            >
              {layer?.shortName ?? 'Parking'}
            </span>
            <h2 className="mt-1.5 text-base font-bold leading-snug text-slate-900">
              {feature.name}
            </h2>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={handleCopyLink}
              title="Copy shareable link"
              aria-label="Copy shareable link"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 shadow-xs transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  <span className="text-emerald-700">Copied</span>
                </>
              ) : (
                <>
                  <Link2 className="h-3.5 w-3.5" />
                  <span>Share</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close details"
              className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body by feature kind */}
        <div className="mt-3">
          {feature.kind === 'car_park' && (
            <>
              <LiveAvailabilityCard carPark={feature} />

              {(feature.totalCapacity !== null ||
                feature.disabledSpaces !== null ||
                feature.evSpaces !== null) && (
                <div className="mb-3 grid grid-cols-3 gap-2">
                  <div className="rounded-xl bg-slate-50 p-2 text-center">
                    <Car className="mx-auto h-4 w-4 text-blue-600" />
                    <div className="mt-0.5 text-sm font-bold text-slate-900">
                      {feature.totalCapacity !== null
                        ? feature.totalCapacity.toLocaleString()
                        : '-'}
                    </div>
                    <div className="text-[10px] text-slate-500">Total</div>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-2 text-center">
                    <Accessibility className="mx-auto h-4 w-4 text-sky-600" />
                    <div className="mt-0.5 text-sm font-bold text-slate-900">
                      {feature.disabledSpaces !== null ? feature.disabledSpaces : '-'}
                    </div>
                    <div className="text-[10px] text-slate-500">Disabled</div>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-2 text-center">
                    <Zap className="mx-auto h-4 w-4 text-emerald-600" />
                    <div className="mt-0.5 text-sm font-bold text-slate-900">
                      {feature.evSpaces !== null ? feature.evSpaces : '-'}
                    </div>
                    <div className="text-[10px] text-slate-500">EV Bays</div>
                  </div>
                </div>
              )}

              <div className="divide-y divide-slate-100">
                <DetailRow label="Control Type" value={feature.controlType} />
                <DetailRow label="Operator" value={feature.operator} />
                <DetailRow label="Ownership" value={feature.ownership !== 'Unknown' ? feature.ownership : null} />
                <DetailRow label="Location" value={feature.address} />
                <DetailRow label="Postcode" value={feature.postcode} />
                <DetailRow label="Nearby" value={feature.nearbyLandmarks} />
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <DirectionsLink coordinates={feature.coordinates} />
                {feature.infoUrl && (
                  <a
                    href={feature.infoUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Tariffs &amp; Info
                  </a>
                )}
              </div>
            </>
          )}

          {feature.kind === 'parking_meter' && (
            <>
              {feature.zone && (
                <div className="mb-3 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
                  <MapPin className="h-4 w-4 shrink-0 text-amber-600" />
                  <span>{feature.zone}</span>
                </div>
              )}
              <div className="divide-y divide-slate-100">
                <DetailRow label="Street" value={feature.street} />
                <DetailRow label="Exact Location" value={feature.location} />
                <DetailRow label="Side of Street" value={feature.sideOfStreet} />
                <DetailRow label="Machine Number" value={feature.machineNumber} />
                <DetailRow label="Meter Model" value={feature.model} />
              </div>
              <div className="mt-3">
                <DirectionsLink coordinates={feature.coordinates} />
              </div>
            </>
          )}

          {feature.kind === 'parking_bay' && (
            <>
              <div className="divide-y divide-slate-100">
                <DetailRow label="Bay Type" value={feature.bayType} />
                <DetailRow label="Street" value={feature.street} />
                <DetailRow label="Spaces" value={feature.spaces} />
                <DetailRow label="Area" value={feature.area} />
                <DetailRow
                  label="Blue Badge Bay"
                  value={feature.isDisabled ? 'Yes' : 'No'}
                />
              </div>
              <div className="mt-3">
                <DirectionsLink coordinates={feature.coordinates} />
              </div>
            </>
          )}

          {feature.kind === 'park_and_ride' && (
            <>
              <div className="mb-3 flex items-center gap-2 rounded-xl bg-teal-50 px-3 py-2 text-xs font-medium text-teal-900">
                <TrainFront className="h-4 w-4 shrink-0 text-teal-700" />
                <span>Status: {feature.status}</span>
              </div>
              <div className="mt-3">
                <DirectionsLink coordinates={feature.coordinates} />
              </div>
            </>
          )}

          {feature.kind === 'parking_zone' && (
            <>
              <div className="mb-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-900">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                <p className="leading-relaxed">{feature.description}</p>
              </div>
              <div className="divide-y divide-slate-100">
                <DetailRow label="Zone Type" value={feature.zoneType} />
                <DetailRow
                  label="Coverage Area"
                  value={feature.areaSqKm ? `${feature.areaSqKm} km²` : null}
                />
              </div>
              {feature.infoUrl && (
                <div className="mt-3">
                  <a
                    href={feature.infoUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Check Vehicle Compliance
                  </a>
                </div>
              )}
            </>
          )}

          {feature.kind === 'ev_charger' && (
            <>
              <div className="mb-3 grid grid-cols-3 gap-2">
                <div className="rounded-xl bg-emerald-50 p-2 text-center">
                  <div className="text-sm font-bold text-emerald-900">{feature.chargers7kW}</div>
                  <div className="text-[10px] text-emerald-700">7 kW Bays</div>
                </div>
                <div className="rounded-xl bg-emerald-50 p-2 text-center">
                  <div className="text-sm font-bold text-emerald-900">{feature.chargers22kW}</div>
                  <div className="text-[10px] text-emerald-700">22 kW Fast</div>
                </div>
                <div className="rounded-xl bg-emerald-50 p-2 text-center">
                  <div className="text-sm font-bold text-emerald-900">{feature.chargers50kW}</div>
                  <div className="text-[10px] text-emerald-700">50 kW Rapid</div>
                </div>
              </div>
              <div className="divide-y divide-slate-100">
                <DetailRow label="Site Type" value={feature.siteType} />
                <DetailRow label="Postcode" value={feature.postcode} />
                <DetailRow label="Connectivity" value={feature.connectivity} />
                <DetailRow
                  label="EVCI Programme"
                  value={feature.inScope ? 'In Scope (Planned)' : 'Under Review'}
                />
              </div>
              <div className="mt-3">
                <DirectionsLink coordinates={feature.coordinates} />
              </div>
            </>
          )}
        </div>

        {/* Source footer */}
        <div className="mt-3 flex items-center gap-1.5 border-t border-slate-100 pt-2.5 text-[10px] text-slate-400">
          <Building2 className="h-3 w-3" />
          <span>Source: {layer?.sourceLabel ?? 'Glasgow City Council'} (OGL v3)</span>
        </div>
      </div>
    </div>
  );
}

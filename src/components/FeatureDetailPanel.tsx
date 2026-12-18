import { useEffect, useRef, useState } from 'react';
import {
  Building2,
  Car,
  Check,
  ExternalLink,
  Link2,
  MapPin,
  Navigation,
  ShieldAlert,
  X,
  Zap,
} from 'lucide-react';
import { WheelchairIcon } from './WheelchairIcon';
import { LAYER_BY_ID } from '../config/layers';
import { PALETTE } from '../config/palette';
import type { EvPowerTier, ParkingFeature } from '../types/parking';

const POWER_TIER_LABELS: Record<EvPowerTier, string> = {
  'ultra-rapid': 'Ultra-Rapid',
  rapid: 'Rapid',
  fast: 'Fast',
  slow: 'Slow',
  unknown: 'EV Charger',
};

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
      className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-1.5 text-sm font-semibold text-white shadow-xs transition hover:bg-brand-hover"
    >
      <Navigation className="h-3.5 w-3.5" />
      Directions
    </a>
  );
}

function joinCommaSeparated(
  primary: string | null | undefined,
  secondary: string | null | undefined
): string | null {
  const cleanPrimary = primary?.trim() || null;
  const cleanSecondary = secondary?.trim() || null;
  if (!cleanPrimary) return cleanSecondary;
  if (!cleanSecondary) return cleanPrimary;
  return `${cleanPrimary.replace(/,\s*$/, '')}, ${cleanSecondary}`;
}

function formatAddressWithPostcode(
  address: string | null | undefined,
  postcode: string | null | undefined
): string | null {
  const cleanAddress = address?.trim() || null;
  const cleanPostcode = postcode?.trim() || null;
  if (!cleanAddress) return cleanPostcode;
  if (!cleanPostcode) return cleanAddress;
  if (cleanAddress.toLowerCase().includes(cleanPostcode.toLowerCase())) {
    return cleanAddress;
  }
  return joinCommaSeparated(cleanAddress, cleanPostcode);
}

function getHeaderLocation(feature: ParkingFeature): string | null {
  switch (feature.kind) {
    case 'car_park':
    case 'ev_charger':
      return formatAddressWithPostcode(feature.address, feature.postcode);
    case 'parking_meter':
    case 'parking_bay':
      return feature.street?.trim() || null;
    default:
      return null;
  }
}

function DetailRow({ label, value }: { label: string; value: string | number | null | undefined }) {
  if (value === null || value === undefined || value === '') return null;
  return (
    <div className="grid grid-cols-[7.5rem_1fr] items-start gap-x-3 py-1.5 text-sm">
      <span className="text-slate-500">{label}</span>
      <span className="min-w-0 break-words font-medium text-slate-900">{value}</span>
    </div>
  );
}

export function FeatureDetailPanel({
  feature,
  getShareUrl,
  onClose,
}: FeatureDetailPanelProps) {
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setCopied(false);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
  }, [feature?.id]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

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
  const accentColor = layer?.color ?? PALETTE.carPark;
  const badgeTextColor =
    feature.layerId === 'parking-meters' ? PALETTE.parkingMeterInk : '#ffffff';
  const headerLocation = getHeaderLocation(feature);

  const handleCopyLink = async () => {
    try {
      const url = getShareUrl ? getShareUrl(feature) : window.location.href;
      await navigator.clipboard.writeText(url);
      setCopied(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopied(false);
        copyTimerRef.current = null;
      }, 2000);
    } catch {
      // Clipboard API unavailable
    }
  };

  const shareButton = (
    <button
      type="button"
      onClick={handleCopyLink}
      title="Copy shareable link"
      aria-label="Copy shareable link"
      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-600 shadow-xs transition hover:border-brand-border hover:bg-brand-soft hover:text-brand"
    >
      {copied ? (
        <>
          <Check className="h-3.5 w-3.5 text-emerald-600" />
          <span className="text-emerald-700">Link Copied</span>
        </>
      ) : (
        <>
          <Link2 className="h-3.5 w-3.5" />
          <span>Shareable Link</span>
        </>
      )}
    </button>
  );

  return (
    <div
      role="dialog"
      aria-label={feature.name}
      className="absolute inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-30 max-h-[65vh] animate-card-in overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl ring-1 ring-slate-900/5 sm:left-auto sm:right-4 sm:bottom-4 sm:w-96 sm:max-w-[calc(100%-2rem)]"
    >
      {/* Top accent bar */}
      <div className="h-1.5 w-full" style={{ backgroundColor: accentColor }} />

      <div className="relative p-4">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close details"
          className="absolute top-3 right-3 cursor-pointer rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Header */}
        <div>
          <div className="pr-8">
            <span
              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide"
              style={{ backgroundColor: accentColor, color: badgeTextColor }}
            >
              {layer?.shortName ?? 'Parking'}
            </span>
          </div>
          <h2 className="mt-1.5 text-lg font-bold leading-snug text-slate-900">
            {feature.name}
          </h2>
          {headerLocation && (
            <p className="mt-1 flex items-start gap-1.5 text-sm leading-snug text-slate-500">
              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span className="min-w-0 break-words">{headerLocation}</span>
            </p>
          )}
        </div>

        {/* Body by feature kind */}
        <div className="mt-3">
          {feature.kind === 'car_park' && (
            <>
              <div className="mb-3 grid grid-cols-3 gap-2">
                <div
                  className="rounded-xl bg-slate-50 p-2 text-center"
                  title={feature.totalCapacity === null ? 'Total spaces unknown' : undefined}
                >
                  <Car className="mx-auto h-4 w-4" style={{ color: PALETTE.carPark }} />
                  <div
                    className={`mt-0.5 text-base font-bold ${
                      feature.totalCapacity !== null ? 'text-slate-900' : 'text-slate-400'
                    }`}
                    aria-label={feature.totalCapacity === null ? 'Unknown' : undefined}
                  >
                    {feature.totalCapacity !== null
                      ? feature.totalCapacity.toLocaleString()
                      : '?'}
                  </div>
                  <div className="text-xs text-slate-500">Total</div>
                </div>
                <div
                  className="rounded-xl bg-slate-50 p-2 text-center"
                  title={feature.disabledSpaces === null ? 'Blue Badge bays unknown' : undefined}
                >
                  <WheelchairIcon className="mx-auto h-4 w-4" style={{ color: PALETTE.disabledBay }} />
                  <div
                    className={`mt-0.5 text-base font-bold ${
                      feature.disabledSpaces !== null ? 'text-slate-900' : 'text-slate-400'
                    }`}
                    aria-label={feature.disabledSpaces === null ? 'Unknown' : undefined}
                  >
                    {feature.disabledSpaces !== null ? feature.disabledSpaces : '?'}
                  </div>
                  <div className="text-xs text-slate-500">Blue Badge</div>
                </div>
                <div
                  className="rounded-xl bg-slate-50 p-2 text-center"
                  title={feature.evSpaces === null ? 'EV bays unknown' : undefined}
                >
                  <Zap className="mx-auto h-4 w-4" style={{ color: PALETTE.evRapid }} />
                  <div
                    className={`mt-0.5 text-base font-bold ${
                      feature.evSpaces !== null ? 'text-slate-900' : 'text-slate-400'
                    }`}
                    aria-label={feature.evSpaces === null ? 'Unknown' : undefined}
                  >
                    {feature.evSpaces !== null ? feature.evSpaces : '?'}
                  </div>
                  <div className="text-xs text-slate-500">EV Bays</div>
                </div>
              </div>

              <div className="divide-y divide-slate-100">
                <DetailRow label="Type" value={feature.controlType} />
                <DetailRow label="Operator" value={feature.operator} />
                <DetailRow label="Ownership" value={feature.ownership !== 'Unknown' ? feature.ownership : null} />
                <DetailRow label="Nearby" value={feature.nearbyLandmarks} />
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <DirectionsLink coordinates={feature.coordinates} />
                {shareButton}
                {feature.infoUrl && (
                  <a
                    href={feature.infoUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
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
              <div className="divide-y divide-slate-100">
                <DetailRow label="Zone" value={feature.zone} />
                <DetailRow
                  label="Exact Location"
                  value={joinCommaSeparated(feature.location, feature.sideOfStreet)}
                />
                <DetailRow label="Machine Number" value={feature.machineNumber} />
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <DirectionsLink coordinates={feature.coordinates} />
                {shareButton}
              </div>
            </>
          )}

          {feature.kind === 'parking_bay' && (
            <>
              <div className="divide-y divide-slate-100">
                <DetailRow label="Bay Type" value={feature.bayType} />
                <DetailRow
                  label="Spaces"
                  value={feature.spaces ?? (feature.isDisabled ? 'Multiple (count not specified)' : null)}
                />
                <DetailRow label="Area" value={feature.area} />
                <DetailRow label="Access" value={feature.access} />
                <DetailRow label="Operator" value={feature.operator} />
                <DetailRow label="Max Stay" value={feature.maxStay} />
                <DetailRow label="Fee" value={feature.fee} />
                <DetailRow label="Surface" value={feature.surface} />
                {!feature.isDisabled && <DetailRow label="Blue Badge Bay" value="No" />}
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <DirectionsLink coordinates={feature.coordinates} />
                {shareButton}
                {feature.infoUrl && (
                  <a
                    href={feature.infoUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    View on OpenStreetMap
                  </a>
                )}
              </div>
            </>
          )}

          {feature.kind === 'park_and_ride' && (
            <div className="flex flex-wrap items-center gap-2">
              <DirectionsLink coordinates={feature.coordinates} />
              {shareButton}
            </div>
          )}

          {feature.kind === 'ev_charger' && (
            <>
              <div
                className={`mb-3 flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-sm font-semibold ${
                  feature.isOperational
                    ? 'border-[#A7E6CE] bg-[#ECFAF4] text-[#064E3B]'
                    : 'border-slate-200 bg-slate-100 text-slate-700'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Zap
                    className={`h-4 w-4 shrink-0 ${
                      feature.isOperational ? 'text-[#0D7A67]' : 'text-slate-500'
                    }`}
                  />
                  <span>
                    {POWER_TIER_LABELS[feature.powerTier]}
                    {feature.maxPowerKw !== null ? ` · Up to ${feature.maxPowerKw} kW` : ''}
                  </span>
                </span>
                {feature.status && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                      feature.isOperational
                        ? 'bg-[#CCF2E4] text-[#064E3B]'
                        : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {feature.status}
                  </span>
                )}
              </div>

              <div className="divide-y divide-slate-100">
                {feature.connectors.length > 0 && (
                  <div className="grid grid-cols-[7.5rem_1fr] items-start gap-x-3 py-1.5 text-sm">
                    <span className="pt-0.5 text-slate-500">Charger Types</span>
                    <ul className="flex min-w-0 flex-wrap gap-1.5">
                      {feature.connectors.map((conn, idx) => (
                        <li
                          key={`${conn.type}-${conn.powerKw ?? 'na'}-${idx}`}
                          className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-800"
                        >
                          {conn.quantity !== null ? `${conn.quantity}× ` : ''}
                          {conn.type}
                          {conn.powerKw !== null ? ` (${conn.powerKw} kW)` : ''}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                <DetailRow label="Operator" value={feature.operator} />
                <DetailRow label="Charging Points" value={feature.numberOfPoints} />
                <DetailRow label="Access" value={feature.usageType} />
                <DetailRow label="Tariff / Cost" value={feature.usageCost} />
                <DetailRow label="Notes" value={feature.accessComments} />
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <DirectionsLink coordinates={feature.coordinates} />
                {shareButton}
                {feature.infoUrl && (
                  <a
                    href={feature.infoUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Charger Details
                  </a>
                )}
              </div>
            </>
          )}

          {feature.kind === 'parking_zone' && (
            <>
              <div className="mb-3 flex items-start gap-2 rounded-xl border border-[#F8C8CE] bg-[#FFF2F4] p-3 text-sm text-[#881D2B]">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#D64556]" />
                <p className="leading-relaxed">{feature.description}</p>
              </div>
              <div className="divide-y divide-slate-100">
                <DetailRow label="Zone Type" value={feature.zoneType} />
                <DetailRow
                  label="Coverage Area"
                  value={feature.areaSqKm ? `${feature.areaSqKm} km²` : null}
                />
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {shareButton}
                {feature.infoUrl && (
                  <a
                    href={feature.infoUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Check Vehicle Compliance
                  </a>
                )}
              </div>
            </>
          )}
        </div>

        {/* Source footer */}
        <div className="mt-3 flex items-center gap-1.5 border-t border-slate-100 pt-2.5 text-xs text-slate-400">
          <Building2 className="h-3 w-3" />
          <span>
            Source:{' '}
            {feature.kind === 'parking_bay' && feature.isCommunityMapped
              ? 'OpenStreetMap (ODbL)'
              : feature.kind === 'parking_bay' && feature.layerId === 'disabled-bays'
                ? 'GlasgowGIS (OGL v3)'
                : `${layer?.sourceLabel ?? 'Glasgow City Council'} (${layer?.licenseLabel ?? 'OGL v3'})`}
          </span>
        </div>
      </div>
    </div>
  );
}

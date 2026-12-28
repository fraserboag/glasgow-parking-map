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
  'ultra-rapid': 'Ultra-Rapid Charger',
  rapid: 'Rapid Charger',
  fast: 'Fast Charger',
  slow: 'Slow Charger',
  unknown: 'EV Charger',
};

interface FeatureDetailPanelProps {
  feature: ParkingFeature | null;
  insideLez?: boolean | null;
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

function DetailLinkRow({
  label = 'More Info',
  href,
  linkText,
}: {
  label?: string;
  href: string | null | undefined;
  linkText: string;
}) {
  if (!href) return null;
  return (
    <div className="grid grid-cols-[7.5rem_1fr] items-start gap-x-3 py-1.5 text-sm">
      <span className="text-slate-500">{label}</span>
      <a
        href={href}
        target="_blank"
        rel="noreferrer"
        className="inline-flex min-w-0 items-center gap-1 font-medium text-brand hover:underline"
      >
        <span className="break-words">{linkText}</span>
        <ExternalLink className="h-3.5 w-3.5 shrink-0" />
      </a>
    </div>
  );
}

export function FeatureDetailPanel({
  feature,
  insideLez = null,
  getShareUrl,
  onClose,
}: FeatureDetailPanelProps) {
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const copyTimerRef = useRef<number | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setCopyState('idle');
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
  }, [feature?.id]);

  useEffect(() => {
    if (feature) {
      closeButtonRef.current?.focus({ preventScroll: true });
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
      setCopyState('copied');
    } catch {
      setCopyState('failed');
    }
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopyState('idle');
      copyTimerRef.current = null;
    }, 2000);
  };

  const shareButton = (
    <button
      type="button"
      onClick={handleCopyLink}
      title="Copy shareable link"
      aria-label="Copy shareable link"
      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-600 shadow-xs transition hover:border-brand-border hover:bg-brand-soft hover:text-brand"
    >
      {copyState === 'copied' ? (
        <>
          <Check className="h-3.5 w-3.5 text-emerald-600" />
          <span className="text-emerald-700">Link Copied</span>
        </>
      ) : copyState === 'failed' ? (
        <>
          <Link2 className="h-3.5 w-3.5 text-amber-600" />
          <span className="text-amber-700">Copy unavailable</span>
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
      className="absolute inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-30 flex max-h-[55dvh] animate-card-in flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl ring-1 ring-slate-900/5 sm:left-auto sm:right-4 sm:bottom-4 sm:max-h-[65vh] sm:w-96 sm:max-w-[calc(100%-2rem)]"
    >
      {/* Top accent bar */}
      <div className="h-1.5 w-full shrink-0" style={{ backgroundColor: accentColor }} />

      <div className="overflow-y-auto overscroll-contain p-4">
        {/* Header */}
        <div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide"
                style={{ backgroundColor: accentColor, color: badgeTextColor }}
              >
                {feature.kind === 'ev_charger' ? (
                  <span>
                    {POWER_TIER_LABELS[feature.powerTier]}
                    {feature.maxPowerKw !== null && (
                      <>
                        {' '}
                        (Up to {feature.maxPowerKw}
                        <span className="normal-case">kW</span>)
                      </>
                    )}
                  </span>
                ) : (
                  (layer?.shortName ?? 'Parking')
                )}
              </span>
              {(feature.kind === 'car_park' || feature.kind === 'parking_meter') &&
                insideLez !== null && (
                <span
                  className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${
                    insideLez
                      ? 'bg-[#FFF1F2] text-[#BE123C] ring-1 ring-[#FECDD3]'
                      : 'bg-[#ECFDF5] text-[#0D7A67] ring-1 ring-[#A7F3D0]'
                  }`}
                >
                  {insideLez ? 'Inside LEZ' : 'Outside LEZ'}
                </span>
              )}
            </div>
            <button
              ref={closeButtonRef}
              type="button"
              onClick={onClose}
              aria-label="Close details"
              className="-mr-1 -my-0.5 cursor-pointer rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <span className="sr-only" aria-live="polite">
            {copyState === 'copied'
              ? 'Shareable link copied to clipboard'
              : copyState === 'failed'
                ? 'Could not copy shareable link'
                : ''}
          </span>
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
              {(feature.totalCapacity !== null ||
                feature.disabledSpaces !== null ||
                feature.evSpaces !== null) && (
                <div className="mb-3 grid grid-cols-3 gap-2">
                  <div
                    className="rounded-xl bg-slate-50 px-2 py-1.5 text-center"
                    title={feature.totalCapacity === null ? 'Total spaces unknown' : undefined}
                  >
                    <div className="flex items-center justify-center gap-1.5">
                      <Car className="h-4 w-4 shrink-0" style={{ color: PALETTE.carPark }} />
                      <span
                        className={`text-base font-bold leading-tight ${
                          feature.totalCapacity !== null ? 'text-slate-900' : 'text-slate-400'
                        }`}
                        aria-label={feature.totalCapacity === null ? 'Unknown' : undefined}
                      >
                        {feature.totalCapacity !== null
                          ? feature.totalCapacity.toLocaleString()
                          : '?'}
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500">Total</div>
                  </div>
                  <div
                    className="rounded-xl bg-slate-50 px-2 py-1.5 text-center"
                    title={feature.disabledSpaces === null ? 'Blue Badge bays unknown' : undefined}
                  >
                    <div className="flex items-center justify-center gap-1.5">
                      <WheelchairIcon
                        className="h-4 w-4 shrink-0"
                        style={{ color: PALETTE.disabledBay }}
                      />
                      <span
                        className={`text-base font-bold leading-tight ${
                          feature.disabledSpaces !== null ? 'text-slate-900' : 'text-slate-400'
                        }`}
                        aria-label={feature.disabledSpaces === null ? 'Unknown' : undefined}
                      >
                        {feature.disabledSpaces !== null ? feature.disabledSpaces : '?'}
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500">Blue Badge</div>
                  </div>
                  <div
                    className="rounded-xl bg-slate-50 px-2 py-1.5 text-center"
                    title={feature.evSpaces === null ? 'EV bays unknown' : undefined}
                  >
                    <div className="flex items-center justify-center gap-1.5">
                      <Zap className="h-4 w-4 shrink-0" style={{ color: PALETTE.evRapid }} />
                      <span
                        className={`text-base font-bold leading-tight ${
                          feature.evSpaces !== null ? 'text-slate-900' : 'text-slate-400'
                        }`}
                        aria-label={feature.evSpaces === null ? 'Unknown' : undefined}
                      >
                        {feature.evSpaces !== null ? feature.evSpaces : '?'}
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500">EV Bays</div>
                  </div>
                </div>
              )}

              <div className="divide-y divide-slate-100">
                <DetailRow label="Type" value={feature.controlType} />
                <DetailRow label="Operator" value={feature.operator} />
                <DetailRow label="Ownership" value={feature.ownership !== 'Unknown' ? feature.ownership : null} />
                <DetailRow label="Nearby" value={feature.nearbyLandmarks} />
                <DetailLinkRow href={feature.infoUrl} linkText="Tariffs & Info" />
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <DirectionsLink coordinates={feature.coordinates} />
                {shareButton}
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
                <DetailLinkRow href={feature.infoUrl} linkText="View on OpenStreetMap" />
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <DirectionsLink coordinates={feature.coordinates} />
                {shareButton}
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
              <div className="divide-y divide-slate-100">
                {feature.connectors.length > 0 && (
                  <div className="grid grid-cols-[7.5rem_1fr] items-start gap-x-3 py-1.5 text-sm">
                    <span className="text-slate-500">Charger Types</span>
                    <ul className="min-w-0 space-y-0.5 font-medium text-slate-900">
                      {feature.connectors.map((conn, idx) => (
                        <li
                          key={`${conn.type}-${conn.powerKw ?? 'na'}-${idx}`}
                          className="break-words"
                        >
                          {conn.quantity !== null ? `${conn.quantity}× ` : ''}
                          {conn.type}
                          {conn.powerKw !== null ? ` (${conn.powerKw} kW)` : ''}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                <DetailRow label="Status" value={feature.status} />
                <DetailRow label="Operator" value={feature.operator} />
                <DetailRow label="Charging Points" value={feature.numberOfPoints} />
                <DetailRow label="Access" value={feature.usageType} />
                <DetailRow label="Tariff / Cost" value={feature.usageCost} />
                <DetailRow label="Notes" value={feature.accessComments} />
                <DetailLinkRow href={feature.infoUrl} linkText="Charger Details" />
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <DirectionsLink coordinates={feature.coordinates} />
                {shareButton}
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
                <DetailLinkRow href={feature.infoUrl} linkText="Check Vehicle Compliance" />
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {shareButton}
              </div>
            </>
          )}
        </div>

        {/* Source footer */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs text-slate-400">
          <div className="flex items-center gap-1.5">
            <Building2 className="h-3 w-3 shrink-0" />
            <span>
              Source:{' '}
              {feature.kind === 'parking_bay' && feature.isCommunityMapped
                ? 'OpenStreetMap (ODbL)'
                : feature.kind === 'parking_bay' && feature.layerId === 'disabled-bays'
                  ? 'GlasgowGIS (OGL v3)'
                  : `${layer?.sourceLabel ?? 'Glasgow City Council'} (${layer?.licenseLabel ?? 'OGL v3'})`}
            </span>
          </div>
          <a
            href="/about"
            target="_blank"
            rel="noopener"
            className="text-slate-500 underline decoration-slate-300 underline-offset-2 transition hover:text-brand"
          >
            Report incorrect info
          </a>
        </div>
      </div>
    </div>
  );
}

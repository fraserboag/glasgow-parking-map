import type { SVGProps } from 'react';

/**
 * Neutral wheelchair / Blue Badge symbol matching the map dot icon in `ParkingMap.tsx`.
 */
export function WheelchairIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.3}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <circle cx="11.5" cy="4.8" r="1.8" fill="currentColor" stroke="none" />
      <path d="M11.5 8.2v5.3h4.7l2 4.9" />
      <path d="M11.5 10.6h3.7" />
      <path d="M14.21 17.91a4.1 4.1 0 1 1-5.32-5.32" />
    </svg>
  );
}

import { PALETTE } from './palette';

/**
 * Draws a composite circular map pin (soft drop shadow + crisp white ring with hairline
 * edge + colored disc + centered white symbol) onto a 96x96 offscreen canvas (pixelRatio 3).
 * Rendering the badge as a single atomic image keeps pins crisp over white roads and lets
 * overlapping markers stack cleanly like coins.
 */
function createBadgePinImageData(
  fillColor: string,
  iconBox: number,
  drawGlyph: (ctx: CanvasRenderingContext2D) => void,
): ImageData | null {
  const size = 96;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const center = size / 2;
  const outerRadius = 39;
  const innerRadius = 33.5;

  // Grounded white outer disc with soft shadow
  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, 0.28)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 2.5;
  ctx.beginPath();
  ctx.arc(center, center, outerRadius, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();

  // Subtle hairline outer stroke so pins remain distinct on white roads and when stacked
  ctx.beginPath();
  ctx.arc(center, center, outerRadius, 0, Math.PI * 2);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.14)';
  ctx.stroke();

  // Colored inner disc
  ctx.beginPath();
  ctx.arc(center, center, innerRadius, 0, Math.PI * 2);
  ctx.fillStyle = fillColor;
  ctx.fill();

  // Centered white glyph (drawn in a 24x24 viewBox)
  const offset = (size - iconBox) / 2;
  ctx.save();
  ctx.translate(offset, offset);
  ctx.scale(iconBox / 24, iconBox / 24);
  drawGlyph(ctx);
  ctx.restore();

  return ctx.getImageData(0, 0, size, size);
}

/**
 * Draws a composite Park & Ride pin (deep plum disc + white border + Lucide TrainFront icon).
 */
export function createParkAndRidePinImageData(): ImageData | null {
  return createBadgePinImageData(PALETTE.parkAndRide, 42, (ctx) => {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Train body outline
    ctx.beginPath();
    ctx.moveTo(9, 19);
    ctx.arc(9, 14, 5, Math.PI / 2, Math.PI, false);
    ctx.lineTo(4, 10);
    ctx.arc(12, 10, 8, Math.PI, 0, false);
    ctx.lineTo(20, 14);
    ctx.arc(15, 14, 5, 0, Math.PI / 2, false);
    ctx.closePath();
    ctx.stroke();

    // Windshield arch
    ctx.beginPath();
    ctx.moveTo(8, 3.1);
    ctx.lineTo(8, 7);
    ctx.arc(12, 7, 4, Math.PI, 0, true);
    ctx.lineTo(16, 3.1);
    ctx.stroke();

    // Headlights
    ctx.beginPath();
    ctx.moveTo(9, 15);
    ctx.lineTo(8, 14);
    ctx.moveTo(15, 15);
    ctx.lineTo(16, 14);
    ctx.stroke();

    // Rails
    ctx.beginPath();
    ctx.moveTo(8, 19);
    ctx.lineTo(6, 22);
    ctx.moveTo(16, 19);
    ctx.lineTo(18, 22);
    ctx.stroke();
  });
}

/**
 * Draws a composite EV charger pin (shadowed white ring + power-tier disc + lightning bolt).
 */
export function createEvPinImageData(fillColor: string, boltColor: string): ImageData | null {
  return createBadgePinImageData(fillColor, 44, (ctx) => {
    ctx.fillStyle = boltColor;
    ctx.beginPath();
    ctx.moveTo(13, 2);
    ctx.lineTo(3, 14);
    ctx.lineTo(12, 14);
    ctx.lineTo(11, 22);
    ctx.lineTo(21, 10);
    ctx.lineTo(12, 10);
    ctx.closePath();
    ctx.fill();
  });
}

/**
 * Draws a composite marigold Parking Meter pin (shadowed white ring + Lucide ParkingMeter icon).
 */
export function createParkingMeterPinImageData(): ImageData | null {
  return createBadgePinImageData(PALETTE.parkingMeter, 44, (ctx) => {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const domeAngle = Math.asin(2.33238 / 7);

    // Meter head silhouette
    ctx.beginPath();
    ctx.moveTo(12, 19);
    ctx.arcTo(16, 19, 18.6, 11.332, 1);
    ctx.arc(12, 9, 7, domeAngle, Math.PI - domeAngle, true);
    ctx.arcTo(8, 19, 12, 19, 1);
    ctx.closePath();
    ctx.stroke();

    // Dial arch
    ctx.beginPath();
    ctx.arc(12, 9, 3, Math.PI, 0, false);
    ctx.stroke();

    // Inner coin slot & post
    ctx.beginPath();
    ctx.moveTo(12, 12);
    ctx.lineTo(12, 15);
    ctx.moveTo(11, 15);
    ctx.lineTo(13, 15);
    ctx.moveTo(12, 19);
    ctx.lineTo(12, 22);
    ctx.stroke();
  });
}

/**
 * Draws a composite cerulean Blue Badge pin (shadowed white ring + wheelchair symbol).
 */
export function createBlueBadgePinImageData(): ImageData | null {
  return createBadgePinImageData(PALETTE.disabledBay, 46, (ctx) => {
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Head
    ctx.beginPath();
    ctx.arc(11.5, 4.8, 1.8, 0, Math.PI * 2);
    ctx.fill();

    // Torso, seat, and leg
    ctx.beginPath();
    ctx.moveTo(11.5, 8.2);
    ctx.lineTo(11.5, 13.5);
    ctx.lineTo(16.2, 13.5);
    ctx.lineTo(18.2, 18.4);
    ctx.stroke();

    // Arm
    ctx.beginPath();
    ctx.moveTo(11.5, 10.6);
    ctx.lineTo(15.2, 10.6);
    ctx.stroke();

    // Wheel
    ctx.beginPath();
    ctx.arc(10.4, 16.4, 4.1, 0.12 * Math.PI, 1.38 * Math.PI);
    ctx.stroke();
  });
}

/**
 * Draws a composite car park pin (colored disc + white border + bold geometric white "P")
 * matching standard UK/EU road-sign parking symbols.
 */
export function createParkingPinImageData(fillColor: string): ImageData | null {
  return createBadgePinImageData(fillColor, 40, (ctx) => {
    ctx.fillStyle = '#ffffff';

    ctx.beginPath();
    // Outer P silhouette (optically centered in 24x24)
    ctx.moveTo(5.2, 2.5);
    ctx.lineTo(13.4, 2.5);
    ctx.arc(13.4, 8.7, 6.2, -Math.PI / 2, Math.PI / 2, false);
    ctx.lineTo(9.6, 14.9);
    ctx.lineTo(9.6, 21.5);
    ctx.lineTo(5.2, 21.5);
    ctx.closePath();

    // Inner counter cutout
    ctx.moveTo(9.6, 6.0);
    ctx.lineTo(13.2, 6.0);
    ctx.arc(13.2, 8.7, 2.7, -Math.PI / 2, Math.PI / 2, false);
    ctx.lineTo(9.6, 11.4);
    ctx.closePath();

    ctx.fill('evenodd');
  });
}

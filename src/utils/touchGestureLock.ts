import type maplibregl from 'maplibre-gl';

type TouchHandler = maplibregl.Handler;

type LockedGesture = 'zoom' | 'rotate' | null;

/**
 * Separates two-finger pinch-to-zoom and two-finger rotation into mutually
 * exclusive gestures (matching Google Maps mobile behavior).
 *
 * Within a single two-finger gesture, whichever mode crosses its activation
 * threshold first locks out the other until the gesture ends or resets.
 * Two-finger panning remains allowed alongside either mode.
 *
 * Returns a cleanup function that restores the original handlers.
 */
export function installExclusiveTouchZoomRotate(map: maplibregl.Map): () => void {
  const manager = map.handlers;
  if (!manager) return () => {};

  const touchZoom = manager._handlersById?.touchZoom as TouchHandler | undefined;
  const touchRotate = manager._handlersById?.touchRotate as TouchHandler | undefined;
  if (!touchZoom || !touchRotate || !touchZoom.touchmove || !touchRotate.touchmove) {
    return () => {};
  }

  // Ensure touchZoom is evaluated before touchRotate so pinch-to-zoom wins
  // if both thresholds are crossed on the exact same touchmove frame.
  const handlers = manager._handlers;
  const zoomIdx = handlers.findIndex((entry) => entry.handlerName === 'touchZoom');
  const rotateIdx = handlers.findIndex((entry) => entry.handlerName === 'touchRotate');
  let reordered = false;
  if (zoomIdx !== -1 && rotateIdx !== -1 && rotateIdx < zoomIdx) {
    const [zoomEntry] = handlers.splice(zoomIdx, 1);
    handlers.splice(rotateIdx, 0, zoomEntry);
    reordered = true;
  }

  let lockedGesture: LockedGesture = null;

  const origZoomMove = touchZoom.touchmove.bind(touchZoom);
  const origRotateMove = touchRotate.touchmove.bind(touchRotate);
  const origZoomReset = touchZoom.reset.bind(touchZoom);
  const origRotateReset = touchRotate.reset.bind(touchRotate);

  const hadOwnZoomMove = Object.prototype.hasOwnProperty.call(touchZoom, 'touchmove');
  const hadOwnRotateMove = Object.prototype.hasOwnProperty.call(touchRotate, 'touchmove');
  const hadOwnZoomReset = Object.prototype.hasOwnProperty.call(touchZoom, 'reset');
  const hadOwnRotateReset = Object.prototype.hasOwnProperty.call(touchRotate, 'reset');

  const rawZoomMove = touchZoom.touchmove;
  const rawRotateMove = touchRotate.touchmove;
  const rawZoomReset = touchZoom.reset;
  const rawRotateReset = touchRotate.reset;

  const wrappedZoomMove: NonNullable<TouchHandler['touchmove']> = (e, points, mapTouches) => {
    if (lockedGesture === 'rotate') return;
    const result = origZoomMove(e, points, mapTouches);
    if (lockedGesture === null && (result !== undefined || touchZoom.isActive())) {
      lockedGesture = 'zoom';
    }
    return result;
  };

  const wrappedRotateMove: NonNullable<TouchHandler['touchmove']> = (e, points, mapTouches) => {
    if (lockedGesture === 'zoom') return;
    const result = origRotateMove(e, points, mapTouches);
    if (lockedGesture === null && (result !== undefined || touchRotate.isActive())) {
      lockedGesture = 'rotate';
    }
    return result;
  };

  const wrappedZoomReset = () => {
    if (lockedGesture === 'zoom') {
      lockedGesture = null;
    }
    origZoomReset();
  };

  const wrappedRotateReset = () => {
    if (lockedGesture === 'rotate') {
      lockedGesture = null;
    }
    origRotateReset();
  };

  Object.assign(touchZoom, {
    touchmove: wrappedZoomMove,
    reset: wrappedZoomReset,
  });

  Object.assign(touchRotate, {
    touchmove: wrappedRotateMove,
    reset: wrappedRotateReset,
  });

  return () => {
    lockedGesture = null;

    if (hadOwnZoomMove) {
      Object.assign(touchZoom, { touchmove: rawZoomMove });
    } else {
      Reflect.deleteProperty(touchZoom, 'touchmove');
    }

    if (hadOwnRotateMove) {
      Object.assign(touchRotate, { touchmove: rawRotateMove });
    } else {
      Reflect.deleteProperty(touchRotate, 'touchmove');
    }

    if (hadOwnZoomReset) {
      Object.assign(touchZoom, { reset: rawZoomReset });
    } else {
      Reflect.deleteProperty(touchZoom, 'reset');
    }

    if (hadOwnRotateReset) {
      Object.assign(touchRotate, { reset: rawRotateReset });
    } else {
      Reflect.deleteProperty(touchRotate, 'reset');
    }

    if (reordered) {
      const curZoomIdx = handlers.findIndex((entry) => entry.handlerName === 'touchZoom');
      const curRotateIdx = handlers.findIndex((entry) => entry.handlerName === 'touchRotate');
      if (curZoomIdx !== -1 && curRotateIdx !== -1 && curZoomIdx < curRotateIdx) {
        const [zoomEntry] = handlers.splice(curZoomIdx, 1);
        handlers.splice(curRotateIdx, 0, zoomEntry);
      }
    }
  };
}

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import maplibregl, {
  Point,
  TwoFingersTouchRotateHandler,
  TwoFingersTouchZoomHandler,
} from 'maplibre-gl';
import { installExclusiveTouchZoomRotate } from '../touchGestureLock';

function makeTouchEvent(): TouchEvent {
  return { preventDefault: vi.fn() } as unknown as TouchEvent;
}

function makeTouches(ids: number[]): Touch[] {
  return ids.map((identifier) => ({ identifier }) as Touch);
}

function createHarness() {
  const touchRotate = new TwoFingersTouchRotateHandler();
  const touchZoom = new TwoFingersTouchZoomHandler();
  touchRotate.enable();
  touchZoom.enable();

  const _handlers = [
    { handlerName: 'touchRotate', handler: touchRotate, allowed: ['touchPan', 'touchZoom'] },
    { handlerName: 'touchZoom', handler: touchZoom, allowed: ['touchPan', 'touchRotate'] },
  ];

  const fakeMap = {
    handlers: {
      _handlers,
      _handlersById: { touchRotate, touchZoom },
    },
  } as unknown as maplibregl.Map;

  const dispatch = (
    type: 'touchstart' | 'touchmove' | 'touchend' | 'touchcancel',
    points: Point[],
    ids: number[],
  ) => {
    const e = makeTouchEvent();
    const touches = makeTouches(ids);
    const results: Record<string, ReturnType<NonNullable<typeof touchZoom.touchmove>>> = {};
    for (const { handlerName, handler } of _handlers) {
      const fn = handler[type];
      if (fn) {
        results[handlerName] = fn.call(handler, e, points, touches);
      }
    }
    return results;
  };

  return { fakeMap, touchZoom, touchRotate, _handlers, dispatch };
}

describe('installExclusiveTouchZoomRotate', () => {
  beforeEach(() => {
    vi.stubGlobal('window', {
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      setTimeout: vi.fn(),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('locks out rotation for the rest of a gesture once pinch-to-zoom activates', () => {
    const { fakeMap, touchZoom, touchRotate, dispatch } = createHarness();
    installExclusiveTouchZoomRotate(fakeMap);

    // Start with two horizontal fingers 100px apart
    dispatch('touchstart', [new Point(100, 200), new Point(200, 200)], [1, 2]);

    // Pinch apart (100px -> 140px) without twisting
    const zoomFrame = dispatch('touchmove', [new Point(80, 200), new Point(220, 200)], [1, 2]);
    expect(zoomFrame.touchZoom?.zoomDelta).toBeGreaterThan(0);
    expect(zoomFrame.touchRotate).toBeUndefined();
    expect(touchZoom.isActive()).toBe(true);
    expect(touchRotate.isActive()).toBe(false);

    // Now twist sharply (45 degrees) while continuing to pinch
    const twistFrame = dispatch('touchmove', [new Point(100, 140), new Point(200, 260)], [1, 2]);
    expect(twistFrame.touchZoom?.zoomDelta).toBeDefined();
    expect(twistFrame.touchRotate).toBeUndefined();
    expect(touchRotate.isActive()).toBe(false);
  });

  it('locks out zooming for the rest of a gesture once two-finger rotation activates', () => {
    const { fakeMap, touchZoom, touchRotate, dispatch } = createHarness();
    installExclusiveTouchZoomRotate(fakeMap);

    // Start with two horizontal fingers 160px apart (radius 80px around 200,200)
    dispatch('touchstart', [new Point(120, 200), new Point(280, 200)], [1, 2]);

    // Rotate 30 degrees keeping the exact same distance (160px)
    const rad = (30 * Math.PI) / 180;
    const dx = Math.cos(rad) * 80;
    const dy = Math.sin(rad) * 80;
    const rotateFrame = dispatch(
      'touchmove',
      [new Point(200 - dx, 200 - dy), new Point(200 + dx, 200 + dy)],
      [1, 2],
    );
    expect(rotateFrame.touchRotate?.bearingDelta).toBeDefined();
    expect(rotateFrame.touchZoom).toBeUndefined();
    expect(touchRotate.isActive()).toBe(true);
    expect(touchZoom.isActive()).toBe(false);

    // Now spread fingers much farther apart while continuing to rotate
    const rad2 = (55 * Math.PI) / 180;
    const dx2 = Math.cos(rad2) * 140;
    const dy2 = Math.sin(rad2) * 140;
    const pinchWhileRotating = dispatch(
      'touchmove',
      [new Point(200 - dx2, 200 - dy2), new Point(200 + dx2, 200 + dy2)],
      [1, 2],
    );
    expect(pinchWhileRotating.touchRotate?.bearingDelta).toBeDefined();
    expect(pinchWhileRotating.touchZoom).toBeUndefined();
    expect(touchZoom.isActive()).toBe(false);
  });

  it('resets the lock on touchend so a new gesture can switch modes', () => {
    const { fakeMap, dispatch } = createHarness();
    installExclusiveTouchZoomRotate(fakeMap);

    // Gesture 1: zoom
    dispatch('touchstart', [new Point(100, 200), new Point(200, 200)], [1, 2]);
    const g1 = dispatch('touchmove', [new Point(70, 200), new Point(230, 200)], [1, 2]);
    expect(g1.touchZoom?.zoomDelta).toBeGreaterThan(0);
    expect(g1.touchRotate).toBeUndefined();

    // Lift one finger
    dispatch('touchend', [new Point(70, 200)], [1]);

    // Gesture 2: rotate
    dispatch('touchstart', [new Point(120, 200), new Point(280, 200)], [3, 4]);
    const rad = (30 * Math.PI) / 180;
    const dx = Math.cos(rad) * 80;
    const dy = Math.sin(rad) * 80;
    const g2 = dispatch(
      'touchmove',
      [new Point(200 - dx, 200 - dy), new Point(200 + dx, 200 + dy)],
      [3, 4],
    );
    expect(g2.touchRotate?.bearingDelta).toBeDefined();
    expect(g2.touchZoom).toBeUndefined();
  });

  it('prioritizes zoom over rotate when both thresholds are crossed on the same frame', () => {
    const { fakeMap, _handlers, dispatch } = createHarness();
    installExclusiveTouchZoomRotate(fakeMap);

    expect(_handlers.map((h) => h.handlerName)).toEqual(['touchZoom', 'touchRotate']);

    // Start 160px apart, then jump in one frame to 260px apart AND 40deg rotated
    dispatch('touchstart', [new Point(120, 200), new Point(280, 200)], [1, 2]);
    const rad = (40 * Math.PI) / 180;
    const dx = Math.cos(rad) * 130;
    const dy = Math.sin(rad) * 130;
    const frame = dispatch(
      'touchmove',
      [new Point(200 - dx, 200 - dy), new Point(200 + dx, 200 + dy)],
      [1, 2],
    );
    expect(frame.touchZoom?.zoomDelta).toBeGreaterThan(0);
    expect(frame.touchRotate).toBeUndefined();
  });

  it('restores original handlers and order on cleanup', () => {
    const { fakeMap, _handlers, dispatch } = createHarness();
    const cleanup = installExclusiveTouchZoomRotate(fakeMap);

    expect(_handlers.map((h) => h.handlerName)).toEqual(['touchZoom', 'touchRotate']);

    cleanup();

    expect(_handlers.map((h) => h.handlerName)).toEqual(['touchRotate', 'touchZoom']);

    // After cleanup, both can activate in the same gesture again
    dispatch('touchstart', [new Point(120, 200), new Point(280, 200)], [1, 2]);
    const rad = (40 * Math.PI) / 180;
    const dx = Math.cos(rad) * 130;
    const dy = Math.sin(rad) * 130;
    const frame = dispatch(
      'touchmove',
      [new Point(200 - dx, 200 - dy), new Point(200 + dx, 200 + dy)],
      [1, 2],
    );
    expect(frame.touchZoom?.zoomDelta).toBeGreaterThan(0);
    expect(frame.touchRotate?.bearingDelta).toBeDefined();
  });
});

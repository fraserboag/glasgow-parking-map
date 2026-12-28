import type maplibregl from 'maplibre-gl';

export const CARTO_VOYAGER_STYLE = 'https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json';

interface StyleMutator {
  setPaint: (layerId: string, prop: string, value: unknown) => void;
  setLayout: (layerId: string, prop: string, value: unknown) => void;
  setZoomRange: (layerId: string, minzoom: number, maxzoom?: number) => void;
  moveLayerBefore: (layerId: string, beforeId: string) => void;
}

const MINOR_CASE_WIDTH: maplibregl.ExpressionSpecification = [
  'interpolate', ['linear'], ['zoom'],
  12, 1.2, 13, 2.6, 14, 4.2, 15, 6.2, 16, 9, 17, 13,
];
const MINOR_FILL_WIDTH: maplibregl.ExpressionSpecification = [
  'interpolate', ['linear'], ['zoom'],
  12, 0.5, 13, 1.3, 14, 2.6, 15, 4.4, 16, 6.8, 17, 10.4,
];
const SEC_CASE_WIDTH: maplibregl.ExpressionSpecification = [
  'interpolate', ['linear'], ['zoom'],
  12, 2.5, 13, 4.8, 14, 6.8, 15, 9, 16, 11.8, 17, 15.5,
];
const SEC_FILL_WIDTH: maplibregl.ExpressionSpecification = [
  'interpolate', ['linear'], ['zoom'],
  12, 1.5, 13, 3.0, 14, 4.8, 15, 6.8, 16, 9.2, 17, 12.5,
];
const PRI_CASE_WIDTH: maplibregl.ExpressionSpecification = [
  'interpolate', ['linear'], ['zoom'],
  12, 3.5, 13, 5.8, 14, 8, 15, 10.4, 16, 13.2, 17, 17,
];
const PRI_FILL_WIDTH: maplibregl.ExpressionSpecification = [
  'interpolate', ['linear'], ['zoom'],
  12, 2, 13, 3.8, 14, 5.8, 15, 8, 16, 10.6, 17, 14,
];
const MAJOR_CASE_WIDTH: maplibregl.ExpressionSpecification = [
  'interpolate', ['linear'], ['zoom'],
  12, 4.5, 13, 6.8, 14, 9.2, 15, 11.6, 16, 14.8, 17, 19,
];
const MAJOR_FILL_WIDTH: maplibregl.ExpressionSpecification = [
  'interpolate', ['linear'], ['zoom'],
  12, 2.8, 13, 4.6, 14, 6.8, 15, 9, 16, 12, 17, 16,
];

function applyRoadFocusedMutations({
  setPaint,
  setLayout,
  setZoomRange,
  moveLayerBefore,
}: StyleMutator): void {
  // 1. Calm, neutral ground & subdued landcover so white/tinted roads pop as positive figure
  setPaint('background', 'background-color', '#eef1f4');
  setPaint('landuse_residential', 'fill-color', '#e7ebf0');
  setPaint('landuse_residential', 'fill-opacity', 0.45);
  for (const parkId of ['landcover', 'park_national_park', 'park_nature_reserve', 'landuse']) {
    setPaint(parkId, 'fill-color', '#dcead6');
  }
  setPaint('water', 'fill-color', '#bdd6e2');
  setPaint('water_shadow', 'fill-color', '#cde1ea');

  // 2. Recede buildings beneath roads and remove Voyager's 2.5D extruded top layer
  moveLayerBefore('building', 'tunnel_service_case');
  setPaint('building', 'fill-color', '#e2e6ec');
  setPaint('building', 'fill-opacity', 0.6);
  setLayout('building-top', 'visibility', 'none');

  // 3. Accentuate road network with crisp casings & clear hierarchy from z13–z17
  for (const id of ['road_minor_case', 'bridge_minor_case']) {
    setPaint(id, 'line-color', '#b6c0ce');
    setPaint(id, 'line-width', MINOR_CASE_WIDTH);
  }
  for (const id of ['road_minor_fill', 'bridge_minor_fill']) {
    setZoomRange(id, 13);
    setPaint(id, 'line-color', '#ffffff');
    setPaint(id, 'line-width', MINOR_FILL_WIDTH);
  }
  for (const id of ['road_service_case', 'bridge_service_case']) {
    setPaint(id, 'line-color', '#c4cdd8');
  }
  for (const id of ['road_service_fill', 'bridge_service_fill']) {
    setPaint(id, 'line-color', '#ffffff');
  }

  for (const id of ['road_sec_case_noramp', 'bridge_sec_case']) {
    setPaint(id, 'line-color', '#c9ae72');
    setPaint(id, 'line-width', SEC_CASE_WIDTH);
  }
  for (const id of ['road_sec_fill_noramp', 'bridge_sec_fill']) {
    setPaint(id, 'line-color', '#fff8d8');
    setPaint(id, 'line-width', SEC_FILL_WIDTH);
  }

  for (const id of ['road_pri_case_noramp', 'bridge_pri_case']) {
    setPaint(id, 'line-color', '#d19a3e');
    setPaint(id, 'line-width', PRI_CASE_WIDTH);
  }
  for (const id of ['road_pri_fill_noramp', 'bridge_pri_fill']) {
    setPaint(id, 'line-color', '#fde79c');
    setPaint(id, 'line-width', PRI_FILL_WIDTH);
  }
  setPaint('road_pri_case_ramp', 'line-color', '#d19a3e');
  setPaint('road_pri_fill_ramp', 'line-color', '#fde79c');

  for (const id of [
    'road_trunk_case_noramp',
    'road_mot_case_noramp',
    'bridge_trunk_case',
    'bridge_mot_case',
  ]) {
    setPaint(id, 'line-color', '#c98528');
    setPaint(id, 'line-width', MAJOR_CASE_WIDTH);
  }
  for (const id of [
    'road_trunk_fill_noramp',
    'road_mot_fill_noramp',
    'bridge_trunk_fill',
    'bridge_mot_fill',
  ]) {
    setPaint(id, 'line-color', '#fcd283');
    setPaint(id, 'line-width', MAJOR_FILL_WIDTH);
  }
  for (const id of ['road_trunk_case_ramp', 'road_mot_case_ramp']) {
    setPaint(id, 'line-color', '#c98528');
  }
  for (const id of ['road_trunk_fill_ramp', 'road_mot_fill_ramp']) {
    setPaint(id, 'line-color', '#fcd283');
  }

  // Tunnels
  setPaint('tunnel_minor_case', 'line-color', '#c5ced9');
  setZoomRange('tunnel_minor_fill', 13);
  setPaint('tunnel_minor_fill', 'line-color', '#f3f5f8');
  setPaint('tunnel_sec_case', 'line-color', '#d4be8e');
  setPaint('tunnel_sec_fill', 'line-color', '#f8f2dc');
  setPaint('tunnel_pri_case', 'line-color', '#d9ad64');
  setPaint('tunnel_pri_fill', 'line-color', '#f8e9b8');
  for (const id of ['tunnel_trunk_case', 'tunnel_mot_case']) {
    setPaint(id, 'line-color', '#d6a056');
  }
  for (const id of ['tunnel_trunk_fill', 'tunnel_mot_fill']) {
    setPaint(id, 'line-color', '#f7dda8');
  }

  // 4. Show street names earlier when zoomed out & sharpen contrast for quick scanning
  setZoomRange('roadname_major', 12);
  setPaint('roadname_major', 'text-color', '#334155');
  setPaint('roadname_major', 'text-halo-color', 'rgba(255, 255, 255, 0.94)');
  setPaint('roadname_major', 'text-halo-width', 1.6);
  setLayout('roadname_major', 'text-size', [
    'interpolate', ['linear'], ['zoom'], 13, 10.5, 15, 11.5, 17, 13,
  ]);

  setZoomRange('roadname_pri', 12);
  setPaint('roadname_pri', 'text-color', '#334155');
  setPaint('roadname_pri', 'text-halo-color', 'rgba(255, 255, 255, 0.94)');
  setPaint('roadname_pri', 'text-halo-width', 1.6);
  setLayout('roadname_pri', 'text-size', [
    'interpolate', ['linear'], ['zoom'], 13, 10, 14.5, 11, 16, 12, 17, 12.5,
  ]);

  setZoomRange('roadname_sec', 13);
  setPaint('roadname_sec', 'text-color', '#3f4c5e');
  setPaint('roadname_sec', 'text-halo-color', 'rgba(255, 255, 255, 0.94)');
  setPaint('roadname_sec', 'text-halo-width', 1.5);
  setLayout('roadname_sec', 'text-size', [
    'interpolate', ['linear'], ['zoom'], 13, 9.5, 14.5, 10.5, 16, 11.5, 17, 12.5,
  ]);
  setLayout('roadname_sec', 'symbol-spacing', 220);

  setZoomRange('roadname_minor', 14);
  setPaint('roadname_minor', 'text-color', '#475569');
  setPaint('roadname_minor', 'text-halo-color', 'rgba(255, 255, 255, 0.94)');
  setPaint('roadname_minor', 'text-halo-width', 1.5);
  setLayout('roadname_minor', 'text-size', [
    'interpolate', ['linear'], ['zoom'], 14, 9.5, 15.5, 10.5, 17, 12,
  ]);
  setLayout('roadname_minor', 'symbol-spacing', 220);
}

/**
 * Transforms a Carto Voyager StyleSpecification JSON in a single pass before MapLibre
 * renders the first frame (eliminating ~65 individual runtime style mutations and any
 * flash of default Voyager styling).
 */
export function transformRoadFocusedStyle(
  style: maplibregl.StyleSpecification,
): maplibregl.StyleSpecification {
  const layers = style.layers.map((layer) => ({ ...layer })) as Array<
    maplibregl.LayerSpecification & {
      paint?: Record<string, unknown>;
      layout?: Record<string, unknown>;
      minzoom?: number;
      maxzoom?: number;
    }
  >;
  const byId = new Map(layers.map((layer) => [layer.id, layer]));

  applyRoadFocusedMutations({
    setPaint: (layerId, prop, value) => {
      const layer = byId.get(layerId);
      if (!layer) return;
      layer.paint = { ...(layer.paint ?? {}), [prop]: value };
    },
    setLayout: (layerId, prop, value) => {
      const layer = byId.get(layerId);
      if (!layer) return;
      layer.layout = { ...(layer.layout ?? {}), [prop]: value };
    },
    setZoomRange: (layerId, minzoom, maxzoom = 24) => {
      const layer = byId.get(layerId);
      if (!layer) return;
      layer.minzoom = minzoom;
      layer.maxzoom = maxzoom;
    },
    moveLayerBefore: (layerId, beforeId) => {
      const fromIdx = layers.findIndex((l) => l.id === layerId);
      const toIdx = layers.findIndex((l) => l.id === beforeId);
      if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return;
      const [moved] = layers.splice(fromIdx, 1);
      const adjustedTo = fromIdx < toIdx ? toIdx - 1 : toIdx;
      layers.splice(adjustedTo, 0, moved);
    },
  });

  return {
    ...style,
    layers,
  };
}

/**
 * Fallback runtime mutator used if the basemap style URL is passed directly without pre-fetching.
 */
export function applyRoadFocusedBasemapStyle(map: maplibregl.Map): void {
  applyRoadFocusedMutations({
    setPaint: (layerId, prop, value) => {
      if (map.getLayer(layerId)) map.setPaintProperty(layerId, prop, value);
    },
    setLayout: (layerId, prop, value) => {
      if (map.getLayer(layerId)) map.setLayoutProperty(layerId, prop, value);
    },
    setZoomRange: (layerId, minzoom, maxzoom = 24) => {
      if (map.getLayer(layerId)) map.setLayerZoomRange(layerId, minzoom, maxzoom);
    },
    moveLayerBefore: (layerId, beforeId) => {
      if (map.getLayer(layerId) && map.getLayer(beforeId)) {
        map.moveLayer(layerId, beforeId);
      }
    },
  });
}

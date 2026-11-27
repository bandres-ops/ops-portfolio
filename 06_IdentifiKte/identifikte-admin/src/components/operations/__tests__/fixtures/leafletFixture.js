import { vi } from 'vitest';

export function createLeafletFixture(fake) {
  const record = (name, args) => fake.calls.push([name, args]);
  const layer = (type, args) => {
    record(type, args);
    const result = { fixtureLayer: type };
    for (const method of ['addTo', 'bindPopup', 'bindTooltip', 'on', 'addLayer', 'clearLayers', 'extend', 'pad']) {
      result[method] = (...args) => { record(`${type}.${method}`, args); return result; };
    }
    return result;
  };
  const map = (container, options) => {
    record('map', [options]);
    const result = { fixtureLayer: 'map', getContainer: () => container, invalidateSize: vi.fn() };
    for (const method of ['setView', 'fitBounds', 'flyTo', 'remove', 'on', 'off']) {
      result[method] = (...args) => { record(`map.${method}`, args); return result; };
    }
    result.latLngToContainerPoint = () => ({ x: 50, y: 60 });
    return result;
  };
  return {
    map,
    ...Object.fromEntries(['tileLayer', 'layerGroup', 'circle', 'marker', 'polyline', 'circleMarker', 'latLngBounds'].map(
      name => [name, (...args) => layer(name, args)]
    )),
    control: { zoom: (...args) => layer('zoom', args) },
    divIcon: (options) => { record('divIcon', [options]); return options; },
  };
}

export function normalizeLeafletCalls(value) {
  if (typeof value === 'function') return '[callback]';
  if (Array.isArray(value)) return value.map(normalizeLeafletCalls);
  if (!value || typeof value !== 'object') return value;
  if (value.fixtureLayer) return `[${value.fixtureLayer}]`;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, normalizeLeafletCalls(item)]));
}

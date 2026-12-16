// scripts/simulation/trails/trailNearbyGeometry.js
// Purpose: Share immutable segment bounds while leaving trail ecology and point
// arrays editable. Mutable geometry is checked on every query; no steering is cached.
import {createNearbySourceQuery} from '../../spatial/nearbySourceCandidates.js';
import {isImmutablePlainData} from '../perception/preparedWallSnapshots.js';
const cache = new WeakMap();
const nearby = createNearbySourceQuery(s => s);

/** Return ordered segment records, or null to use the ordinary scan. */
export function selectNearbyTrailSegments(points, x, y, radius) {
  if (!Array.isArray(points) || points.length < 257 || !Number.isFinite(radius) || radius < 0) return null;
  let prepared = cache.get(points);
  if (!prepared || (!prepared.immutable && !matchesGeometry(points, prepared))) {
    prepared = prepareGeometry(points);
    if (!prepared) { cache.delete(points); return null; }
    cache.set(points, prepared);
  }
  return nearby(prepared.segments, x, y, radius);
}

function matchesGeometry(points, prepared) {
  if (points.length !== prepared.coordinates.length / 2) return false;
  for (let i = 0; i < points.length; i++) {
    if (points[i]?.x !== prepared.coordinates[i * 2] || points[i]?.y !== prepared.coordinates[i * 2 + 1]) return false;
  }
  return true;
}

function prepareGeometry(points) {
  if (Object.getPrototypeOf(points) !== Array.prototype || Object.hasOwn(points, Symbol.iterator)) return null;
  const coordinates = [], segments = [];
  for (let i = 0; i < points.length; i++) {
    const slot = Object.getOwnPropertyDescriptor(points, i);
    const point = slot && Object.hasOwn(slot, 'value') ? slot.value : null;
    if (!point || ![Object.prototype, null].includes(Object.getPrototypeOf(point))) return null;
    const px = Object.getOwnPropertyDescriptor(point, 'x'), py = Object.getOwnPropertyDescriptor(point, 'y');
    if (!px || !py || !Object.hasOwn(px, 'value') || !Object.hasOwn(py, 'value') ||
        !Number.isFinite(px.value) || !Number.isFinite(py.value) ||
        Math.max(Math.abs(px.value), Math.abs(py.value)) > 1e8) return null;
    coordinates.push(px.value, py.value);
    if (i > 0) {
      const x = coordinates[(i - 1) * 2], y = coordinates[(i - 1) * 2 + 1];
      segments.push(Object.freeze({segmentIndex: i - 1,
        left: Math.min(x, px.value), right: Math.max(x, px.value),
        top: Math.min(y, py.value), bottom: Math.max(y, py.value)}));
    }
  }
  return {coordinates, segments: Object.freeze(segments), immutable: isImmutablePlainData(points)};
}

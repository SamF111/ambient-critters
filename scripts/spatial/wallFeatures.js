// scripts/spatial/wallFeatures.js
// Purpose: Prepare wall segments and joined endpoints for nearby geometry queries.
// Movement/sight eligibility belongs to the caller; mutable inputs are rebuilt.
import {prepareImmutableWallSnapshot} from '../simulation/perception/preparedWallSnapshots.js';
import {createNearbySourceQuery} from './nearbySourceCandidates.js';
const normalized = new WeakMap(), featureCache = new WeakMap();

export const selectNearbyWallFeatures = createNearbySourceQuery(s => ({
  left: Math.min(s.x1,s.x2), right: Math.max(s.x1,s.x2),
  top: Math.min(s.y1,s.y2), bottom: Math.max(s.y1,s.y2)
}));
export const selectNearbyWallCorners = createNearbySourceQuery(s => ({left:s.x,right:s.x,top:s.y,bottom:s.y}));

export function prepareWallFeatures(walls) {
  const prepared = prepareImmutableWallSnapshot(walls, normaliseWallSegmentEndpoints, normalized);
  const cached = prepared && featureCache.get(prepared);
  if (cached) return cached;
  const segments = prepared ?? Object.freeze(walls.map(normaliseWallSegmentEndpoints).filter(Boolean).map(Object.freeze));
  const byKey = new Map();
  for (const segment of segments) {
    for (const point of [{x:segment.x1,y:segment.y1},{x:segment.x2,y:segment.y2}]) {
      const key = `${point.x.toFixed(3)}:${point.y.toFixed(3)}`;
      const corner = byKey.get(key) ?? {...point,count:0};
      corner.count++;
      byKey.set(key,corner);
    }
  }
  const result = Object.freeze({segments, corners:Object.freeze([...byKey.values()].filter(c=>c.count>=2).map(Object.freeze))});
  if (prepared) featureCache.set(prepared,result);
  return result;
}

function finiteNumber(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function normaliseWallSegmentEndpoints(
  wallSegment
) {
  if (
    !wallSegment ||
    typeof wallSegment !==
      "object"
  ) {
    return null;
  }

  const x1 =
    finiteNumber(
      wallSegment.x1 ??
        wallSegment.startX ??
        wallSegment.a?.x ??
        wallSegment.from?.x,
      null
    );

  const y1 =
    finiteNumber(
      wallSegment.y1 ??
        wallSegment.startY ??
        wallSegment.a?.y ??
        wallSegment.from?.y,
      null
    );

  const x2 =
    finiteNumber(
      wallSegment.x2 ??
        wallSegment.endX ??
        wallSegment.b?.x ??
        wallSegment.to?.x,
      null
    );

  const y2 =
    finiteNumber(
      wallSegment.y2 ??
        wallSegment.endY ??
        wallSegment.b?.y ??
        wallSegment.to?.y,
      null
    );

  if (
    !Number.isFinite(
      x1
    ) ||
    !Number.isFinite(
      y1
    ) ||
    !Number.isFinite(
      x2
    ) ||
    !Number.isFinite(
      y2
    ) ||
    (
      x1 ===
        x2 &&
      y1 ===
        y2
    )
  ) {
    return null;
  }

  return {
    x1,
    y1,
    x2,
    y2
  };
}

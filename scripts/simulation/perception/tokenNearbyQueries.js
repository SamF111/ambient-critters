// scripts/simulation/perception/tokenNearbyQueries.js
// Purpose: Shortlist token centres and swept paths while retaining each caller's exact eligibility and distance rules.
import {createNearbySourceQuery} from '../../spatial/nearbySourceCandidates.js';

export const selectNearbyTokenTargets = createNearbySourceQuery(source => readBounds(source,'x','y','x','y'));
export const selectNearbyTokenMovements = createNearbySourceQuery(source => readBounds(source,'previousCenterX','previousCenterY','centerX','centerY'));
export const selectNearbyPreparedTokenMovements = createNearbySourceQuery(source => readBounds(source,'startX','startY','endX','endY'));

function readBounds(source,startXKey,startYKey,endXKey,endYKey) {
  const startX=readCoordinate(source,startXKey),startY=readCoordinate(source,startYKey);
  const endX=readCoordinate(source,endXKey),endY=readCoordinate(source,endYKey);
  const radius=readCoordinate(source,'radiusPx');
  if (![startX,startY,endX,endY,radius].every(Number.isFinite)) return null;
  const extent=Math.max(0,radius);
  return {left:Math.min(startX,endX)-extent,right:Math.max(startX,endX)+extent,
    top:Math.min(startY,endY)-extent,bottom:Math.max(startY,endY)+extent};
}

function readCoordinate(source,key) {
  const property=Object.getOwnPropertyDescriptor(source,key);
  // Numeric strings, missing fields and getters keep the caller's existing fallback.
  return property && Object.hasOwn(property,'value') && Number.isFinite(property.value) ? property.value : NaN;
}

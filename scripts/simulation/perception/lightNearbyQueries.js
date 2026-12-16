// scripts/simulation/perception/lightNearbyQueries.js
// Purpose: Bound light acquisition by source influence radius without caching
// attraction decisions, occlusion, or exposure diagnostics.
import {createNearbySourceQuery} from '../../spatial/nearbySourceCandidates.js';

export const selectNearbyLightTargets = createNearbySourceQuery(source => {
  const values = ['x', 'y', 'radiusPx'].map(key => {
    const field = Object.getOwnPropertyDescriptor(source, key);
    return field && Object.hasOwn(field, 'value') ? field.value : NaN;
  });
  if (!values.every(Number.isFinite)) return null;
  const [x, y, radius] = values, extent = Math.max(0, radius);
  return {left: x - extent, right: x + extent, top: y - extent, bottom: y + extent};
});

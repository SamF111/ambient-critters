// scripts/rendering/renderer/critter/elevationState.js
// Purpose: keep sprite placement and visibility queries at the same finite elevation.
export function resolveCritterRenderElevation(critter) {
  const elevation = Number(critter?.elevationBand?.bottom);
  return Number.isFinite(elevation) ? elevation : 0;
}

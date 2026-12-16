// scripts/spatial/regionRestrictionIndex.js

/** Stable public Region restriction API. Implementations retain document ownership,
 * native containment and level compatibility in focused sibling modules. */

export {
  isOwnedRegionRestrictionIndex,
  buildRegionRestrictionIndex
} from "./regionRestrictionBuilder.js";

export {
  isPointAllowedByRegionRestriction,
  isPointAllowedByRegionExclusion,
  isPointOccludedByRegionRestriction,
  resolveRegionRestrictionAtPoint,
  isPointSpawnableByRegionRestriction,
  getRegionRestrictionTagsAtPoint,
  getMatchingRegionRestrictionRegionsAtPoint
} from "./regionRestrictionQueries.js";

export {
  doesRegionRestrictionSegmentRequireDetailedProbing
} from "./regionRestrictionMovement.js";

export {
  createRegionRestrictionDiagnostics,
  probeRegionRestrictionPoints
} from "./regionRestrictionDiagnostics.js";

export {
  estimateAllowedRegionRestrictionArea
} from "./regionRestrictionArea.js";

export {
  samplePointAllowedByRegionRestriction,
  samplePointInTaggedRegions
} from "./regionRestrictionSampling.js";

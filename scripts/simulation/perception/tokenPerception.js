// scripts/simulation/perception/tokenPerception.js
// Purpose: Expose shared token facts, movement geometry, and visibility; species own attraction, panic, and steering.
export {collectTokenCandidates, isTokenCompatibleWithObserverLevel, resolveTokenActor, resolveTokenDocument, isTokenHidden, resolveTokenCentre, resolveTokenRadiusPx, resolveTokenLevelId} from "./tokenSources.js";
export {calculateApproachAlignment, closestPointOnSegment, isUsableTokenMovementSegment} from "./tokenMovementGeometry.js";
export {resolveTokenTargetOcclusionWalls, isTokenTargetBlockedByWalls, findTokenVisionOcclusion, normaliseVisionWallSegments} from "./tokenVisibility.js";
export {findNearestTokenMovementDisturbance} from "./tokenMovementDisturbance.js";

export {selectNearbyTokenTargets, selectNearbyTokenMovements} from "./tokenNearbyQueries.js";
export {NEARBY_SOURCE_INDEX_MINIMUM_SIZE} from "../../spatial/nearbySourceCandidates.js";

export {collectCurrentTokenPositions} from "./currentTokenPositions.js";

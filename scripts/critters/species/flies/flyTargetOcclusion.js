// scripts/critters/species/flies/flyTargetOcclusion.js
// Purpose: Adapt the shared token visibility query to the existing fly API.
import {resolveTokenTargetOcclusionWalls, isTokenTargetBlockedByWalls} from "../../../simulation/perception/tokenPerception.js";
export {resolveTokenTargetOcclusionWalls as resolveFlyTargetOcclusionWallSegments};
export function isFlyAttractorBlockedByWalls({critter, attractorTarget, wallSegments, occlusionService = null}) {
  return isTokenTargetBlockedByWalls({critter, tokenTarget: attractorTarget, wallSegments, occlusionService});
}

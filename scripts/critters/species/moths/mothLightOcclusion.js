// scripts/critters/species/moths/mothLightOcclusion.js
// Purpose: preserve moth visibility exports while delegating to shared source perception.
export {
  resolveLightSourceOcclusionWalls as resolveLightOcclusionWallSegments,
  isLightSourceBlockedByWalls as isMothLightTargetBlockedByWalls
} from "../../../simulation/perception/lightPerception.js";

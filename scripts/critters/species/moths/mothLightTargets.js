// scripts/critters/species/moths/mothLightTargets.js
// Purpose: Keep the existing moth light-query exports while using shared light perception.
export {
  resolvePerceivedLightSources as resolveLightTargets,
  resolvePerceivedLightSnapshot as resolveLightTargetSnapshot
} from "../../../simulation/perception/lightPerception.js";

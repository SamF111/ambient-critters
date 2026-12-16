// scripts/simulation/perception/lightPerception.js
// Purpose: Expose species-independent light perception queries through one stable module.
/** Source detection and position exposure are distinct reusable queries.
 * Source targets preserve level/provenance rules and timed resource caching.
 * Exposure preserves its numeric falloff and per-frame caching; neither query
 * chooses attraction, fear, orbiting, or movement cadence.
 */
export {resolvePerceivedLightSources, resolvePerceivedLightSnapshot} from './lightSourceDetection.js';
export {calculateLightExposure, resolveExposureLightTargets} from './lightExposure.js';
export {resolveLightFrameIdentity} from './lightPerceptionSnapshots.js';
export {resolveLightSourceOcclusionWalls, isLightSourceBlockedByWalls} from './lightSourceVisibility.js';

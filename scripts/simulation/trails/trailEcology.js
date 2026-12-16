// Purpose: Preserve the generic trail ecology public interface.



export {
  TRAIL_ENDPOINT_KINDS,
  TRAIL_ENDPOINT_PLACEMENTS,
  TRAIL_LIFECYCLE_STATES,
  TRAIL_INFLUENCE_KINDS,
  DEFAULT_TRAIL_ECOLOGY_OPTIONS
} from "./trailEcologyConstants.js";

export {
  createEcologicalTrail,
  createTrailEndpoint,
  createTrailInfluence
} from "./trailEcologyRecords.js";

export {
  createTrailEcologyState,
  createTrailEcologyStateFromTrails,
  ensureTrailEcologyState,
  addTrailToEcologyState,
  addTrailInfluenceToEcologyState,
  createTrailEcologyDebugSummary
} from "./trailEcologyState.js";

export {
  recordTrailUse,
  retireTrail,
  updateTrailEcologyState
} from "./trailEcologyLifecycle.js";

export {
  scoreTrail,
  chooseBestTrail,
  chooseWeightedTrail,
  getUsableTrails
} from "./trailEcologyScoring.js";

export {
  applyTrailDisturbanceAtPoint
} from "./trailEcologyDisturbance.js";

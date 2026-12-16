// Purpose: Preserve the public bat behavior API while internal modules own state, flight, perches and roosts.

export {
  BAT_MOVEMENT_STATES,
  initialiseBatBehaviourState,
  updateBatBehaviourState
} from "./batBehaviourController.js";

export { BAT_ANIMATION_FRAME_SETS } from "./batAnimation.js";

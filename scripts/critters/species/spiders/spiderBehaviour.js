// Purpose: Preserve the spider behavior public interface.



export {
  SPIDER_MOVEMENT_STATES
} from "./spiderBehaviourConstants.js";

export {
  updateSpiderBehaviourState
} from "./spiderBehaviourController.js";

export {
  initialiseSpiderBehaviourState,
  initialiseSpiderWebWaitingState
} from "./spiderBehaviourState.js";

// scripts/api/motivationApi.js

export {
  getPublicCritterMotivation,
  getPublicCritterMotivationDecisions,
  getPublicCritterPerception
} from "./motivationReadApi.js";

export {
  addPublicCritterFatigue,
  addPublicCritterFear,
  markPublicCritterFed,
  recoverPublicCritterFatigue,
  reducePublicCritterFear,
  setPublicCritterMotivation
} from "./motivationMutationApi.js";

// Purpose: Preserve the cockroach movement public interface and shared turning export.



export {
  isCockroachRegionBoundaryThreatSuppressed
} from "./cockroachMovementValues.js";

export {
  updateCockroachSkitterMovement
} from "./cockroachSkitterMovement.js";

export {
  advanceCockroachLoiterState,
  beginCockroachLoiterPause,
  beginCockroachLoiterBurst,
  updateCockroachLoiterMovement,
  updateCockroachDarknessTrapAcceptance,
  applyCockroachStationaryLoiter,
  isCockroachLoiterMoving,
  shouldBeginLoiterPause
} from "./cockroachLoiterMovement.js";

export {
  createMovementContext,
  createCockroachMovementConfiguration,
  runMovementWithTemporaryValues
} from "./cockroachMovementContext.js";

export {turnCockroachTowards} from "./cockroachTurning.js";

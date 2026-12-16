// scripts/critters/species/ants/antBehaviour.js

import {
  MODULE_ID
} from "../../../module/moduleConstants.js";

import {
  ANT_MOVEMENT_STATES,
  VALID_ANT_MOVEMENT_STATES,
  enterWanderingState,
  initialiseBehaviourFields,
  updatePausedState
} from "./antStateMachine.js";

import {
  createAntBehaviourContext,
  normaliseAntBehaviourUpdateContext
} from "./antBehaviourContext.js";

import {
  updateFollowingTrailState,
  updateLeavingTrailState,
  updateSeekingTrailState,
  updateWanderingState
} from "./antTrailBehaviour.js";

import {
  updateWallFollowingState,
  updateWallJunctionEscapeState
} from "./antWallFollowing.js";

export {
  ANT_MOVEMENT_STATES,
  enterWanderingState
};

/**
 * Purpose
 *
 * This module owns the ant behaviour state machine. It receives an
 * ant-specific behaviour context from antBehaviourContext.js and coordinates
 * wandering, trails, and wall following. It does
 * not own renderer scheduling, wall geometry construction, trail-service
 * storage, squashing authority, or Foundry document mutation.
 */

/**
 * Create the per-ant behaviour state used for a newly constructed ant.
 *
 * Ants begin by wandering independently. After a random interval they may
 * seek a nearby procedural trail, follow it temporarily, leave it, and return
 * to wandering.
 *
 * This function owns ant movement state only. Shared lifecycle state, death
 * records, fading, and respawn coordination remain outside this module.
 *
 * AntCritterType must call this only for a living ant.
 *
 * @param {object} critter - Mutable living ant runtime state.
 * @param {object} preset - Active ant preset.
 * @returns {object} The same mutable ant state.
 */
export function createAntBehaviourState(
  critter,
  preset
) {
  validateCritter(
    critter
  );

  validatePreset(
    preset
  );

  initialiseBehaviourFields(
    critter,
    preset
  );

  return critter;
}

/**
 * Reset one living ant's behaviour state for a fresh lifecycle.
 *
 * The AntCritterType respawn implementation regenerates position, direction,
 * random state, speed, and animation state before calling this function. This
 * function then clears all previous movement-state and trail assignments.
 *
 * No shared lifecycle fields are read or written here.
 *
 * @param {object} critter - Mutable living ant runtime state.
 * @param {object} preset - Active ant preset.
 * @returns {object} The same mutable ant state.
 */
export function resetAntBehaviourState(
  critter,
  preset
) {
  validateCritter(
    critter
  );

  validatePreset(
    preset
  );

  initialiseBehaviourFields(
    critter,
    preset
  );

  return critter;
}

/**
 * Update one living ant's movement behaviour state machine.
 *
 * Preferred structured signature:
 *
 * updateAntBehaviourState(critter, {
 *   runtime,
 *   population,
 *   environment,
 *   services,
 *   frame,
 *   preset,
 *   trailEcology,
 *   sharedPopulationState
 * });
 *
 * State cycle:
 *
 * wandering -> seeking-trail -> following-trail -> leaving-trail -> wandering
 *
 * Ants are never permanently assigned to trails. Each living ant alternates
 * independently between free wandering and temporary trail use.
 *
 * AntCritterType and the shared animation loop are responsible for ensuring
 * that only living ants reach this function. This module intentionally does
 * not know about shared death or lifecycle states.
 *
 * This coordinator owns ant-specific state selection only:
 *
 * - wandering
 * - trail seeking and following
 * - wall following
 * - wall-junction escape
 * - ordinary ant movement-state transitions
 *
 * Generic structured context is normalised at the boundary and then passed to
 * the existing ant submodules as a behaviour context. The animation loop
 * should not need to import or call ant submodules directly.
 *
 * @param {object} critter - Mutable living ant runtime state.
 * @param {object} context - Structured update context.
 * @returns {boolean} True when a behaviour update was processed.
 */
export function updateAntBehaviourState(
  critter,
  context
) {
  if (
    !isUsableCritter(
      critter
    )
  ) {
    return false;
  }

  const speciesProfiler =
    resolveAntSpeciesProfiler(
      context?.speciesProfiler
    );

  let phaseStartedAt =
    readAntProfilerTime(
      speciesProfiler
    );

  const updateContext =
    normaliseAntBehaviourUpdateContext({
      critter,
      context,
      prepareForAdaptation: true
    });

  phaseStartedAt =
    recordAntProfilerPhase(
      speciesProfiler,
      "contextNormalisation",
      phaseStartedAt
    );

  if (!updateContext) {
    return false;
  }

  ensureBehaviourState(
    critter,
    updateContext.preset
  );

  const speciesProfileState =
    speciesProfiler
      ? {
          movementResolutionMs:
            0
        }
      : null;

  const behaviourContext =
    createAntBehaviourContext({
      movementContext:
        updateContext.movementContext,

      structuredContext:
        updateContext,

      critter,

      trails:
        updateContext.trails,

      speciesProfileState
    });

  phaseStartedAt =
    recordAntProfilerPhase(
      speciesProfiler,
      "contextAdaptation",
      phaseStartedAt
    );

  critter.movementStateElapsedMs +=
    updateContext.deltaMS;

  const movementState =
    critter.movementState;

  phaseStartedAt =
    recordAntProfilerPhase(
      speciesProfiler,
      "statePreparation",
      phaseStartedAt
    );

  switch (
    movementState
  ) {
    case ANT_MOVEMENT_STATES.WANDERING:
      updateWanderingState(
        critter,
        updateContext.preset,
        updateContext.trails,
        updateContext.sceneRect,
        updateContext.deltaMS,
        behaviourContext
      );
      break;

    case ANT_MOVEMENT_STATES.SEEKING_TRAIL:
      updateSeekingTrailState(
        critter,
        updateContext.preset,
        updateContext.trails,
        updateContext.sceneRect,
        updateContext.deltaMS,
        behaviourContext
      );
      break;

    case ANT_MOVEMENT_STATES.FOLLOWING_TRAIL:
      updateFollowingTrailState(
        critter,
        updateContext.preset,
        updateContext.trails,
        updateContext.deltaMS,
        behaviourContext
      );
      break;

    case ANT_MOVEMENT_STATES.LEAVING_TRAIL:
      updateLeavingTrailState(
        critter,
        updateContext.preset,
        updateContext.sceneRect,
        updateContext.deltaMS,
        behaviourContext
      );
      break;

    case ANT_MOVEMENT_STATES.WALL_FOLLOWING:
      updateWallFollowingState(
        critter,
        updateContext.preset,
        updateContext.sceneRect,
        updateContext.deltaMS,
        behaviourContext
      );
      break;

    case ANT_MOVEMENT_STATES.WALL_JUNCTION_ESCAPE:
      updateWallJunctionEscapeState(
        critter,
        updateContext.preset,
        updateContext.sceneRect,
        updateContext.deltaMS,
        behaviourContext
      );
      break;

    case ANT_MOVEMENT_STATES.PAUSED:
      updatePausedState(
        critter,
        updateContext.preset,
        updateContext.deltaMS
      );
      break;

    default:
      enterWanderingState(
        critter,
        updateContext.preset
      );
      break;
  }

  recordAntStateProfilerPhase({
    speciesProfiler,
    phaseName:
      resolveAntMovementStateProfilerPhase(
        movementState
      ),
    startedAt:
      phaseStartedAt,
    nestedMovementResolutionMs:
      speciesProfileState
        ?.movementResolutionMs ??
      0
  });

  recordAntMovementStateDiagnostic(
    speciesProfiler,
    movementState
  );

  return true;
}

/**
 * Resolve the shared profiler facade supplied for sampled runtime frames.
 *
 * @param {unknown} candidate - Candidate profiler.
 * @returns {Readonly<object>|null} Usable profiler or null.
 */
function resolveAntSpeciesProfiler(
  candidate
) {
  return (
    candidate &&
    typeof candidate.now ===
      "function" &&
    typeof candidate.record ===
      "function"
  )
    ? candidate
    : null;
}

function readAntProfilerTime(
  speciesProfiler
) {
  if (!speciesProfiler) {
    return null;
  }

  const timestamp =
    Number(
      speciesProfiler.now()
    );

  return Number.isFinite(
    timestamp
  )
    ? timestamp
    : null;
}

function recordAntProfilerPhase(
  speciesProfiler,
  phaseName,
  startedAt
) {
  if (
    !speciesProfiler ||
    !Number.isFinite(
      startedAt
    )
  ) {
    return startedAt;
  }

  const completedAt =
    readAntProfilerTime(
      speciesProfiler
    );

  if (
    !Number.isFinite(
      completedAt
    )
  ) {
    return startedAt;
  }

  speciesProfiler.record(
    phaseName,
    Math.max(
      0,
      completedAt -
        startedAt
    )
  );

  return completedAt;
}

function recordAntMovementStateDiagnostic(
  speciesProfiler,
  movementState
) {
  if (
    typeof speciesProfiler?.recordDiagnostic !==
      "function" ||
    typeof movementState !==
      "string"
  ) {
    return;
  }

  speciesProfiler.recordDiagnostic(
    `state.${movementState}`,
    {
      movementState
    }
  );
}

function recordAntStateProfilerPhase({
  speciesProfiler,
  phaseName,
  startedAt,
  nestedMovementResolutionMs
}) {
  if (
    !speciesProfiler ||
    !Number.isFinite(
      startedAt
    )
  ) {
    return;
  }

  const completedAt =
    readAntProfilerTime(
      speciesProfiler
    );

  if (
    !Number.isFinite(
      completedAt
    )
  ) {
    return;
  }

  const totalStateMs =
    Math.max(
      0,
      completedAt -
        startedAt
    );

  const nestedMs =
    Math.min(
      totalStateMs,
      Math.max(
        0,
        Number(
          nestedMovementResolutionMs
        ) ||
          0
      )
    );

  speciesProfiler.record(
    phaseName,
    Math.max(
      0,
      totalStateMs -
        nestedMs
    )
  );
}

function resolveAntMovementStateProfilerPhase(
  movementState
) {
  switch (movementState) {
    case ANT_MOVEMENT_STATES.WANDERING:
      return "ordinaryMovement";

    case ANT_MOVEMENT_STATES.SEEKING_TRAIL:
      return "trailAcquisition";

    case ANT_MOVEMENT_STATES.FOLLOWING_TRAIL:
      return "trailFollowing";

    case ANT_MOVEMENT_STATES.LEAVING_TRAIL:
      return "trailLeaving";

    case ANT_MOVEMENT_STATES.WALL_FOLLOWING:
    case ANT_MOVEMENT_STATES.WALL_JUNCTION_ESCAPE:
      return "wallFollowing";

    case ANT_MOVEMENT_STATES.PAUSED:
      return "paused";

    default:
      return "stateRecovery";
  }
}

/**
 * Ensure an ant has a complete ant-specific behaviour state.
 *
 * This supports locally rendered states created before behaviour fields were
 * initialised. It does not infer or modify shared lifecycle state.
 *
 * @param {object} critter - Mutable living ant state.
 * @param {object} preset - Active ant preset.
 */
function ensureBehaviourState(
  critter,
  preset
) {
  if (
    !VALID_ANT_MOVEMENT_STATES.has(
      critter.movementState
    ) ||
    !Number.isFinite(
      critter.movementStateElapsedMs
    ) ||
    !Number.isFinite(
      critter.movementStateDurationMs
    )
  ) {
    resetAntBehaviourState(
      critter,
      preset
    );
  }
}

/**
 * Determine whether an ant has the local movement fields required by this
 * ant-specific behaviour system.
 *
 * Shared lifecycle eligibility is intentionally not checked here.
 *
 * @param {object|null} critter - Candidate ant state.
 * @returns {boolean} True when ant movement can be updated.
 */
function isUsableCritter(
  critter
) {
  return Boolean(
    critter &&
    typeof critter ===
      "object" &&
    Number.isFinite(
      critter.x
    ) &&
    Number.isFinite(
      critter.y
    ) &&
    Number.isFinite(
      critter.rotation
    )
  );
}

/**
 * Validate a living ant before behaviour creation or reset.
 *
 * @param {object} critter - Candidate ant state.
 */
function validateCritter(
  critter
) {
  if (
    !isUsableCritter(
      critter
    )
  ) {
    throw new TypeError(
      `${MODULE_ID} | A valid living ant state is required to initialise ant behaviour.`
    );
  }
}

/**
 * Validate an ant preset before behaviour creation or reset.
 *
 * @param {object} preset - Candidate ant preset.
 */
function validatePreset(
  preset
) {
  if (
    !preset ||
    typeof preset !==
      "object"
  ) {
    throw new TypeError(
      `${MODULE_ID} | A valid ant preset is required to initialise ant behaviour.`
    );
  }
}

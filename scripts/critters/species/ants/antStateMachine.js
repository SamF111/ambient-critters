// scripts/critters/species/ants/antStateMachine.js

import {
  DEFAULT_WALL_FOLLOW_OFFSET_PX,
  DEFAULT_WALL_JUNCTION_ESCAPE_SPEED_MULTIPLIER,
  DEFAULT_WANDER_DURATION_RANGE_MS
} from "./antConstants.js";

import {
  randomRangeValue,
  resolveRange
} from "./antUtilities.js";

/**
 * Ant-specific movement states.
 *
 * These states belong to the ant behaviour implementation rather than the
 * shared critter or lifecycle layers. Other critter types may implement
 * completely different behaviour-state models.
 */
export const ANT_MOVEMENT_STATES =
  Object.freeze({
    WANDERING:
      "wandering",

    SEEKING_TRAIL:
      "seeking-trail",

    FOLLOWING_TRAIL:
      "following-trail",

    LEAVING_TRAIL:
      "leaving-trail",

    WALL_FOLLOWING:
      "wall-following",

    WALL_JUNCTION_ESCAPE:
      "wall-junction-escape",

    PAUSED:
      "paused"
  });

export const VALID_ANT_MOVEMENT_STATES =
  new Set(
    Object.values(
      ANT_MOVEMENT_STATES
    )
  );

/**
 * Return a living ant to free wandering.
 *
 * Any current trail assignment is cleared. A new random wandering duration is
 * selected so the population does not attempt to join trails simultaneously.
 *
 * @param {object} critter - Mutable living ant state.
 * @param {object} preset - Active ant preset.
 * @returns {object} The same mutable ant state.
 */
export function enterWanderingState(
  critter,
  preset
) {
  setMovementState(
    critter,
    ANT_MOVEMENT_STATES.WANDERING,
    randomRangeValue(
      resolveRange(
        preset.wanderDurationRangeMs,
        DEFAULT_WANDER_DURATION_RANGE_MS
      ),
      critter
    )
  );

  clearTrailAssignment(
    critter
  );

  clearWallFollowAssignment(
    critter
  );

  return critter;
}

/**
 * Apply the initial movement-state and trail fields shared by ant creation and
 * respawn resetting.
 *
 * @param {object} critter - Mutable living ant state.
 * @param {object} preset - Active ant preset.
 */
export function initialiseBehaviourFields(
  critter,
  preset
) {
  critter.movementState =
    ANT_MOVEMENT_STATES.WANDERING;

  critter.movementStateElapsedMs =
    0;

  critter.movementStateDurationMs =
    randomRangeValue(
      resolveRange(
        preset.wanderDurationRangeMs,
        DEFAULT_WANDER_DURATION_RANGE_MS
      ),
      critter
    );

  critter.previousMovementState =
    null;

  critter.resumeMovementState =
    null;

  critter.paused =
    false;

  critter.pauseRemainingMs =
    0;

  clearTrailAssignment(
    critter
  );

  clearWallFollowAssignment(
    critter
  );

  clearWallJunctionAssignment(
    critter
  );
}

/**
 * Update an explicitly paused ant movement state.
 *
 * Ordinary short movement pauses may still be handled by movement.js. This
 * state is retained for ant-specific reactions that suspend the complete
 * movement-state machine.
 *
 * @param {object} critter - Mutable living ant state.
 * @param {object} preset - Active ant preset.
 * @param {number} deltaMS - Safe elapsed time.
 */
export function updatePausedState(
  critter,
  preset,
  deltaMS
) {
  critter.pauseRemainingMs =
    Math.max(
      0,
      (
        Number(
          critter.pauseRemainingMs
        ) || 0
      ) - deltaMS
    );

  if (
    critter.pauseRemainingMs > 0
  ) {
    return;
  }

  const resumeState =
    critter.resumeMovementState;

  critter.resumeMovementState =
    null;

  if (
    resumeState ===
      ANT_MOVEMENT_STATES.SEEKING_TRAIL ||
    resumeState ===
      ANT_MOVEMENT_STATES.FOLLOWING_TRAIL ||
    resumeState ===
      ANT_MOVEMENT_STATES.LEAVING_TRAIL ||
    resumeState ===
      ANT_MOVEMENT_STATES.WALL_FOLLOWING ||
    resumeState ===
      ANT_MOVEMENT_STATES.WALL_JUNCTION_ESCAPE
  ) {
    critter.movementState =
      resumeState;

    critter.movementStateElapsedMs =
      0;

    return;
  }

  enterWanderingState(
    critter,
    preset
  );
}

/**
 * Apply a new ant movement state and reset its timer.
 *
 * @param {object} critter - Mutable living ant state.
 * @param {string} movementState - New ant-specific state.
 * @param {number} durationMs - State duration.
 */
export function setMovementState(
  critter,
  movementState,
  durationMs
) {
  critter.previousMovementState =
    critter.movementState ??
    null;

  critter.movementState =
    movementState;

  critter.movementStateElapsedMs =
    0;

  critter.movementStateDurationMs =
    Number.isFinite(
      durationMs
    )
      ? Math.max(
          0,
          durationMs
        )
      : 0;
}

/**
 * Remove the current procedural-trail assignment.
 *
 * @param {object} critter - Mutable living ant state.
 * @param {boolean} [clearOffset=true] - Whether lateral offset is cleared.
 */
export function clearTrailAssignment(
  critter,
  clearOffset = true
) {
  critter.trailId =
    null;

  critter.trailDistancePx =
    0;

  critter.trailDirection =
    1;

  critter.trailJoinDistancePx =
    0;

  critter.trailJoinX =
    null;

  critter.trailJoinY =
    null;

  critter.trailBlendStartX =
    null;

  critter.trailBlendStartY =
    null;

  critter.trailBlendStartRotation =
    null;

  critter.trailBlendElapsedMs =
    0;

  critter.trailBlendDurationMs =
    0;

  if (clearOffset) {
    critter.trailOffsetPx =
      0;
  }
}

/**
 * Clear wall-follow fields while preserving the required runtime keys.
 *
 * @param {object} critter - Mutable living ant state.
 */
export function clearWallFollowAssignment(
  critter
) {
  critter.wallFollowUntil =
    null;

  critter.wallFollowRotation =
    null;

  critter.wallFollowWallId =
    null;

  critter.wallFollowDirection =
    1;

  critter.wallFollowTangentX =
    null;

  critter.wallFollowTangentY =
    null;

  critter.wallFollowNormalX =
    null;

  critter.wallFollowNormalY =
    null;

  critter.wallFollowSide =
    null;

  critter.wallFollowContactX =
    null;

  critter.wallFollowContactY =
    null;

  critter.wallFollowOffsetPx =
    DEFAULT_WALL_FOLLOW_OFFSET_PX;

  critter.wallFollowLostElapsedMs =
    0;

  critter.wallFollowApproachX =
    null;

  critter.wallFollowApproachY =
    null;

  critter.wallFollowDirectionLockedUntil =
    0;
}

/**
 * Clear wall-junction escape fields.
 *
 * This is used on creation and respawn. Ordinary returns to wandering do not
 * call this helper because the recontact cooldown must survive briefly after
 * escape.
 *
 * @param {object} critter - Mutable living ant state.
 */
export function clearWallJunctionAssignment(
  critter
) {
  critter.wallJunctionEscapeUntil =
    null;

  critter.wallJunctionEscapeContactX =
    null;

  critter.wallJunctionEscapeContactY =
    null;

  critter.wallJunctionEscapeWallId =
    null;

  critter.wallJunctionEscapeSpeedMultiplier =
    DEFAULT_WALL_JUNCTION_ESCAPE_SPEED_MULTIPLIER;

  critter.wallJunctionRecontactCooldownUntil =
    0;

  critter.wallFollowLastCollisionAt =
    0;

  critter.wallFollowLastWallId =
    null;

  critter.wallFollowLastContactX =
    null;

  critter.wallFollowLastContactY =
    null;
}


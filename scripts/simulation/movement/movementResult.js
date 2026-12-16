// scripts/simulation/movement/movementResult.js

import {
  MODULE_ID
} from "../../module/moduleConstants.js";

import {
  resolveCritterSpeed,
  resolveCritterTurnRate
} from "./movementConfiguration.js";

/**
 * Clear the most recent wall collision marker from one critter.
 *
 * @param {object} critter - Mutable local critter state.
 */
export function clearLastWallCollision(
  critter
) {
  if (
    critter &&
    typeof critter ===
      "object"
  ) {
    critter.lastWallCollision =
      null;
  }
}

/**
 * Create an immutable movement result object.
 *
 * @param {object} values - Optional result overrides.
 * @returns {Readonly<object>} Movement result.
 */
export function createMovementResult(
  values = {}
) {
  return Object.freeze({
    moved:
      values.moved ===
      true,

    paused:
      values.paused ===
      true,

    blocked:
      values.blocked ===
      true,

    blockedByWall:
      values.blockedByWall ===
        true ||
      (
        values.blocked ===
          true &&
        values.blockedByWall !==
          false &&
        values.blockedByRegion !==
          true
      ),

    blockedByRegion:
      values.blockedByRegion ===
      true,

    regionRestricted:
      values.regionRestricted ===
        true ||
      values.blockedByRegion ===
        true,

    regionRecovered:
      values.regionRecovered ===
      true,

    regionRecoveryFailed:
      values.regionRecoveryFailed ===
      true,

    boundaryAvoided:
      values.boundaryAvoided ===
      true,

    wallAvoided:
      values.wallAvoided ===
      true,

    regionAvoided:
      values.regionAvoided ===
      true,

    localNavigation:
      values.localNavigation &&
      typeof values.localNavigation ===
        "object"
        ? Object.freeze({
            ...values.localNavigation
          })
        : null,

    wallId:
      values.wallId ??
      null,

    wallSegment:
      values.wallSegment &&
      typeof values.wallSegment ===
        "object"
        ? Object.freeze({
            ...values.wallSegment
          })
        : null,

    secondaryWallId:
      values.secondaryWallId ??
      null,

    secondaryWallSegment:
      values.secondaryWallSegment &&
      typeof values.secondaryWallSegment ===
        "object"
        ? Object.freeze({
            ...values.secondaryWallSegment
          })
        : null,

    secondaryCollisionX:
      Number.isFinite(
        values.secondaryCollisionX
      )
        ? values.secondaryCollisionX
        : null,

    secondaryCollisionY:
      Number.isFinite(
        values.secondaryCollisionY
      )
        ? values.secondaryCollisionY
        : null,

    collisionX:
      Number.isFinite(
        values.collisionX
      )
        ? values.collisionX
        : null,

    collisionY:
      Number.isFinite(
        values.collisionY
      )
        ? values.collisionY
        : null,

    approachRotation:
      Number.isFinite(
        values.approachRotation
      )
        ? values.approachRotation
        : null,

    incomingRotation:
      Number.isFinite(
        values.incomingRotation
      )
        ? values.incomingRotation
        : null,

    tangentRotation:
      Number.isFinite(
        values.tangentRotation
      )
        ? values.tangentRotation
        : null,

    surfaceTangentRotation:
      Number.isFinite(
        values.surfaceTangentRotation
      )
        ? values.surfaceTangentRotation
        : null,

    tangentX:
      Number.isFinite(
        values.tangentX
      )
        ? values.tangentX
        : null,

    tangentY:
      Number.isFinite(
        values.tangentY
      )
        ? values.tangentY
        : null,

    wallTangentX:
      Number.isFinite(
        values.wallTangentX
      )
        ? values.wallTangentX
        : Number.isFinite(
            values.tangentX
          )
          ? values.tangentX
          : null,

    wallTangentY:
      Number.isFinite(
        values.wallTangentY
      )
        ? values.wallTangentY
        : Number.isFinite(
            values.tangentY
          )
          ? values.tangentY
          : null,

    normalX:
      Number.isFinite(
        values.normalX
      )
        ? values.normalX
        : null,

    normalY:
      Number.isFinite(
        values.normalY
      )
        ? values.normalY
        : null,

    contactX:
      Number.isFinite(
        values.contactX
      )
        ? values.contactX
        : null,

    contactY:
      Number.isFinite(
        values.contactY
      )
        ? values.contactY
        : null,

    wallFollowingAllowed:
      values.wallFollowingAllowed ===
      true,

    x:
      Number.isFinite(
        values.x
      )
        ? values.x
        : null,

    y:
      Number.isFinite(
        values.y
      )
        ? values.y
        : null,

    rotation:
      Number.isFinite(
        values.rotation
      )
        ? values.rotation
        : null,

    attemptedStartX:
      Number.isFinite(
        values.attemptedStartX
      )
        ? values.attemptedStartX
        : null,

    attemptedStartY:
      Number.isFinite(
        values.attemptedStartY
      )
        ? values.attemptedStartY
        : null,

    attemptedEndX:
      Number.isFinite(
        values.attemptedEndX
      )
        ? values.attemptedEndX
        : null,

    attemptedEndY:
      Number.isFinite(
        values.attemptedEndY
      )
        ? values.attemptedEndY
        : null,

    finalX:
      Number.isFinite(
        values.finalX
      )
        ? values.finalX
        : Number.isFinite(
            values.x
          )
          ? values.x
          : null,

    finalY:
      Number.isFinite(
        values.finalY
      )
        ? values.finalY
        : Number.isFinite(
            values.y
          )
          ? values.y
          : null
  });
}

/**
 * Validate the mutable state required by generic wandering movement.
 *
 * This deliberately does not inspect lifecycle or death fields. Dead critters
 * must be filtered by animation.js before movement is called.
 *
 * @param {object} critter - Candidate critter state.
 */
export function validateCritterMovementState(critter) {
  validateCritterPosition(
    critter
  );

  if (
    !Number.isFinite(
      critter.rotation
    ) ||
    typeof critter.random !==
      "function"
  ) {
    throw new TypeError(
      `${MODULE_ID} | The critter is missing required wandering movement state.`
    );
  }

  resolveCritterSpeed(
    critter
  );

  resolveCritterTurnRate(
    critter
  );

  if (
    typeof critter.paused !==
      "boolean"
  ) {
    critter.paused =
      false;
  }

  if (
    !Number.isFinite(
      critter.pauseRemainingMs
    ) ||
    critter.pauseRemainingMs < 0
  ) {
    critter.pauseRemainingMs =
      0;
  }
}

/**
 * Validate world-space coordinates required by boundary handling.
 *
 * @param {object} critter - Candidate critter state.
 */
function validateCritterPosition(critter) {
  if (
    !critter ||
    typeof critter !==
      "object" ||
    !Number.isFinite(
      critter.x
    ) ||
    !Number.isFinite(
      critter.y
    )
  ) {
    throw new TypeError(
      `${MODULE_ID} | The critter requires finite world-space coordinates.`
    );
  }
}

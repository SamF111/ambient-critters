// Purpose: Find affected trails, apply strength loss and record disturbance influences.

import {
  validateTrailEcologyState,
  incrementTrailEcologyRevision
} from "./trailEcologyState.js";

import {
  normalisePoint,
  resolveTimestamp,
  normalisePositiveNumber,
  normaliseNonNegativeNumber,
  normaliseOptionalString,
  normaliseOptionalBoolean,
  clampNumber,
  normaliseNonNegativeInteger
} from "./trailEcologyValues.js";

import {
  createTrailInfluence
} from "./trailEcologyRecords.js";

import {
  TRAIL_INFLUENCE_KINDS,
  TRAIL_LIFECYCLE_STATES
} from "./trailEcologyConstants.js";

import {
  findClosestPointOnTrail
} from "./trailEcologyGeometry.js";

import {
  updateTrailLifecycleAfterStrengthChange
} from "./trailEcologyLifecycle.js";

/**
 * Apply a generic ecological disturbance at a world-space point.
 *
 * This operation is intentionally generic. It does not know whether the
 * disturbance came from squashing, fire, predators, resources, water, magic, or
 * scripted Scene effects. Callers supply only a point and optional tuning.
 *
 * Trails within the disturbance radius lose strength using linear falloff from
 * the disturbance point to the closest point on each trail. A negative
 * influence can also be added so future trail selection can avoid the disturbed
 * area even after the immediate strength change.
 *
 * This function mutates only the supplied trail ecology state. It never reads
 * or writes Foundry documents, PIXI objects, Tokens, Actors, Scenes, Walls,
 * Drawings, Tiles, or Regions.
 *
 * @param {object} state - Trail ecology state.
 * @param {object} options - Disturbance options.
 * @param {number} options.x - World-space x position.
 * @param {number} options.y - World-space y position.
 * @param {number} [options.radiusPx] - Trail strength-loss radius.
 * @param {number} [options.strengthLoss] - Maximum strength loss at centre.
 * @param {boolean} [options.addNegativeInfluence=true] - Whether to add an influence.
 * @param {number} [options.influenceRadiusPx] - Negative influence radius.
 * @param {number} [options.influenceMagnitude] - Negative influence magnitude.
 * @param {number} [options.influenceDurationMs] - Influence duration.
 * @param {string|null} [options.reason=null] - Disturbance reason.
 * @param {string|null} [options.source=null] - Disturbance source identifier.
 * @param {object|null} [options.metadata=null] - Additional plain metadata.
 * @param {number|null} [options.currentTime=null] - Current timestamp.
 * @returns {Readonly<object>} Disturbance summary.
 */
export function applyTrailDisturbanceAtPoint(
  state,
  options = {}
) {
  validateTrailEcologyState(
    state
  );

  const point =
    normalisePoint(
      options
    );

  if (!point) {
    return Object.freeze({
      changed:
        false,

      affectedTrailCount:
        0,

      affectedTrailIds:
        Object.freeze(
          []
        ),

      totalStrengthLoss:
        0,

      nearestTrailId:
        null,

      nearestDistancePx:
        null,

      influenceAdded:
        false,

      revision:
        state.revision
    });
  }

  const currentTime =
    resolveTimestamp(
      options.currentTime,
      Date.now()
    );

  const radiusPx =
    normalisePositiveNumber(
      options.radiusPx ??
      options.disturbanceRadiusPx,
      state.options.disturbanceRadiusPx
    );

  const strengthLoss =
    normaliseNonNegativeNumber(
      options.strengthLoss ??
      options.disturbanceStrengthLoss,
      state.options.disturbanceStrengthLoss
    );

  const reason =
    normaliseOptionalString(
      options.reason
    ) ??
    "disturbance";

  const source =
    normaliseOptionalString(
      options.source ??
      options.sourceId
    );

  const targets =
    findTrailDisturbanceTargets({
      state,
      point,
      radiusPx
    });

  const affectedTrailIds = [];

  let totalStrengthLoss =
    0;

  let nearestTrailId =
    null;

  let nearestDistancePx =
    null;

  if (
    targets.nearestTarget
  ) {
    nearestTrailId =
      targets.nearestTarget.trail.id ??
      null;

    nearestDistancePx =
      targets.nearestTarget.distancePx;
  }

  for (
    const target of
    targets.targets
  ) {
    const appliedStrengthLoss =
      applyDisturbanceToTrail({
        trail:
          target.trail,
        point,
        nearestPoint:
          target.nearestPoint,
        distancePx:
          target.distancePx,
        radiusPx,
        strengthLoss,
        reason,
        source,
        currentTime,
        stateOptions:
          state.options
      });

    if (
      appliedStrengthLoss <=
        0
    ) {
      continue;
    }

    affectedTrailIds.push(
      target.trail.id
    );

    totalStrengthLoss +=
      appliedStrengthLoss;
  }

  const shouldAddNegativeInfluence =
    normaliseOptionalBoolean(
      options.addNegativeInfluence ??
      options.addInfluence,
      true
    );

  let influenceAdded =
    false;

  if (
    shouldAddNegativeInfluence
  ) {
    const influenceDurationMs =
      normaliseNonNegativeNumber(
        options.influenceDurationMs ??
        options.disturbanceInfluenceDurationMs,
        state.options.disturbanceInfluenceDurationMs
      );

    const influence =
      createTrailInfluence({
        kind:
          TRAIL_INFLUENCE_KINDS.NEGATIVE,

        x:
          point.x,

        y:
          point.y,

        radiusPx:
          normalisePositiveNumber(
            options.influenceRadiusPx ??
            options.disturbanceInfluenceRadiusPx,
            state.options.disturbanceInfluenceRadiusPx
          ),

        magnitude:
          normaliseNonNegativeNumber(
            options.influenceMagnitude ??
            options.disturbanceInfluenceMagnitude,
            state.options.disturbanceInfluenceMagnitude
          ),

        createdAt:
          currentTime,

        expiresAt:
          influenceDurationMs > 0
            ? currentTime +
              influenceDurationMs
            : null,

        source,

        metadata:
          createTrailDisturbanceMetadata({
            metadata:
              options.metadata,
            reason,
            source,
            affectedTrailIds,
            totalStrengthLoss
          })
      });

    if (influence) {
      state.influences.push(
        influence
      );

      influenceAdded =
        true;
    }
  }

  const changed =
    affectedTrailIds.length >
      0 ||
    influenceAdded ===
      true;

  if (changed) {
    incrementTrailEcologyRevision(
      state
    );
  }

  return Object.freeze({
    changed,

    affectedTrailCount:
      affectedTrailIds.length,

    affectedTrailIds:
      Object.freeze(
        affectedTrailIds
      ),

    totalStrengthLoss,

    nearestTrailId,

    nearestDistancePx,

    influenceAdded,

    revision:
      state.revision
  });
}

/**
 * Find disturbance targets for a point.
 *
 * @param {object} options - Target search options.
 * @param {object} options.state - Trail ecology state.
 * @param {object} options.point - Disturbance point.
 * @param {number} options.radiusPx - Search radius.
 * @returns {{targets:object[], nearestTarget:object|null}} Target summary.
 */
function findTrailDisturbanceTargets({
  state,
  point,
  radiusPx
}) {
  const targets = [];

  let nearestTarget =
    null;

  for (
    const trail of
    state.trails
  ) {
    if (
      !trail ||
      typeof trail !==
        "object" ||
      trail.lifecycleState ===
        TRAIL_LIFECYCLE_STATES.RETIRED
    ) {
      continue;
    }

    const closestPoint =
      findClosestPointOnTrail(
        trail,
        point
      );

    if (!closestPoint) {
      continue;
    }

    const target = {
      trail,

      nearestPoint:
        closestPoint.point,

      distancePx:
        closestPoint.distancePx,

      distanceAlongTrailPx:
        closestPoint.distanceAlongTrailPx,

      segmentIndex:
        closestPoint.segmentIndex
    };

    if (
      !nearestTarget ||
      target.distancePx <
        nearestTarget.distancePx
    ) {
      nearestTarget =
        target;
    }

    if (
      target.distancePx <=
      radiusPx
    ) {
      targets.push(
        target
      );
    }
  }

  targets.sort(
    (
      firstTarget,
      secondTarget
    ) =>
      firstTarget.distancePx -
      secondTarget.distancePx
  );

  return {
    targets,

    nearestTarget
  };
}

/**
 * Apply one disturbance to one trail.
 *
 * @param {object} options - Disturbance values.
 * @returns {number} Applied strength loss.
 */
function applyDisturbanceToTrail({
  trail,
  point,
  nearestPoint,
  distancePx,
  radiusPx,
  strengthLoss,
  reason,
  source,
  currentTime,
  stateOptions
}) {
  const falloff =
    clampNumber(
      1 -
        distancePx /
          radiusPx,
      0,
      1,
      0
    );

  const appliedStrengthLoss =
    Math.min(
      Math.max(
        0,
        Number(
          trail.strength
        ) -
          stateOptions.minimumStrength
      ),
      strengthLoss *
        falloff
    );

  if (
    appliedStrengthLoss <=
      0
  ) {
    return 0;
  }

  trail.strength =
    clampNumber(
      Number(
        trail.strength
      ) -
        appliedStrengthLoss,
      stateOptions.minimumStrength,
      stateOptions.maximumStrength,
      stateOptions.initialStrength
    );

  trail.updatedAt =
    currentTime;

  trail.lastDisturbedAt =
    currentTime;

  trail.lastDisturbanceReason =
    reason;

  trail.lastDisturbanceSource =
    source;

  trail.lastDisturbancePoint =
    Object.freeze({
      x:
        point.x,

      y:
        point.y,

      nearestX:
        nearestPoint.x,

      nearestY:
        nearestPoint.y,

      distancePx
    });

  trail.disturbanceCount =
    normaliseNonNegativeInteger(
      trail.disturbanceCount,
      0
    ) +
    1;

  trail.totalDisturbanceStrengthLoss =
    normaliseNonNegativeNumber(
      trail.totalDisturbanceStrengthLoss,
      0
    ) +
    appliedStrengthLoss;

  updateTrailLifecycleAfterStrengthChange({
    trail,
    currentTime,
    reason,
    stateOptions
  });

  return appliedStrengthLoss;
}

/**
 * Create plain metadata for a disturbance influence.
 *
 * @param {object} options - Metadata values.
 * @returns {object} Plain metadata object.
 */
function createTrailDisturbanceMetadata({
  metadata,
  reason,
  source,
  affectedTrailIds,
  totalStrengthLoss
}) {
  const output =
    metadata &&
    typeof metadata ===
      "object" &&
    !Array.isArray(
      metadata
    )
      ? {
          ...metadata
        }
      : {};

  output.reason =
    reason;

  output.source =
    source;

  output.affectedTrailIds =
    [
      ...affectedTrailIds
    ];

  output.totalStrengthLoss =
    totalStrengthLoss;

  return output;
}

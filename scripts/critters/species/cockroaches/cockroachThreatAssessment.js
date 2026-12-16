// scripts/critters/species/cockroaches/cockroachThreatAssessment.js

/**
 * Cockroach moving-token threat detection and panic memory application.
 */

import {findTokenVisionOcclusion, normaliseVisionWallSegments, selectNearbyTokenMovements, NEARBY_SOURCE_INDEX_MINIMUM_SIZE} from "../../../simulation/perception/tokenPerception.js";

import {
  COCKROACH_HARBOURAGE_HIDE_STATES,
  calculateApproachAlignment,
  calculateAwayDirection,
  calculateAwayFromCurrentTokenCentre,
  clamp,
  closestPointOnSegment,
  getBooleanConfigurationValue,
  getNonNegativeConfigurationNumber,
  getPositiveConfigurationNumber,
  getApproachAlignmentThreshold,
  isClosePassingSegment,
  isUsableTokenMovementSegment,
  normaliseNonNegativeNumber,
  normaliseOptionalString,
  normalisePositiveNumber,
  normaliseRotation
} from "./cockroachUtilities.js";

import {
  isActiveHarbourageHideState
} from "./cockroachHarbourageBehaviour.js";

import {
  writeCockroachThreatDebugState
} from "./cockroachDebugDiagnostics.js";

import {
  COCKROACH_CONFIG
} from "./cockroachDefinition.js";

/**
 * Find the strongest recent token movement segment that threatens a cockroach.
 *
 * A segment is threatening only when it is recent, long enough, fast enough,
 * close enough, and sufficiently aligned towards the cockroach. This prevents
 * cockroaches from reacting to stationary tokens or tokens moving away from
 * them.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @param {object} updateContext - Normalised behaviour context.
 * @returns {Readonly<object>|null} Best threat or null.
 */
export function findBestApproachingTokenThreat(
  critter,
  updateContext
) {
  if (
    getBooleanConfigurationValue(
      updateContext.preset,
      "avoidMovingTokens",
      COCKROACH_CONFIG.avoidMovingTokens
    ) !==
      true
  ) {
    return null;
  }

  const segments =
    updateContext.tokenMovementContext.segments;

  const visionWallSegments =
    normaliseVisionWallSegments(
      updateContext.visionWallSegments ??
      updateContext.threatOcclusionWallSegments
    );

  writeCockroachThreatOcclusionDebugState(
    critter,
    {
      occluded:
        false,
      reason:
        "not-evaluated",
      visionWallSegmentCount:
        visionWallSegments.length
    }
  );

  if (
    segments.length ===
      0
  ) {
    return null;
  }

  const avoidanceRadiusPx =
    getPositiveConfigurationNumber(
      updateContext.preset,
      "avoidanceRadiusPx",
      COCKROACH_CONFIG.avoidanceRadiusPx
    );

  const minimumMovementPx =
    getNonNegativeConfigurationNumber(
      updateContext.preset,
      "avoidanceMinimumTokenMovementPx",
      COCKROACH_CONFIG.avoidanceMinimumTokenMovementPx
    );

  const minimumSpeedPxPerSecond =
    getNonNegativeConfigurationNumber(
      updateContext.preset,
      "avoidanceMinimumTokenSpeedPxPerSecond",
      COCKROACH_CONFIG.avoidanceMinimumTokenSpeedPxPerSecond
    );

  const impulseLifetimeMs =
    getPositiveConfigurationNumber(
      updateContext.preset,
      "avoidanceImpulseLifetimeMs",
      COCKROACH_CONFIG.avoidanceImpulseLifetimeMs
    );

  let bestThreat =
    null;

  const nearbySegments = segments.length >= NEARBY_SOURCE_INDEX_MINIMUM_SIZE
    ? selectNearbyTokenMovements(segments, Number(critter.x), Number(critter.y), avoidanceRadiusPx) : segments;
  for (const segment of nearbySegments) {
    const threat =
      evaluateTokenMovementSegmentThreat({
        critter,
        segment,
        currentTime:
          updateContext.currentTime,
        avoidanceRadiusPx,
        minimumMovementPx,
        minimumSpeedPxPerSecond,
        impulseLifetimeMs,
        visionWallSegments,
        approachAlignmentThreshold:
          getApproachAlignmentThreshold(
            updateContext.preset,
            segment
          )
      });

    if (
      !threat
    ) {
      continue;
    }

    if (
      !bestThreat ||
      threat.score >
        bestThreat.score
    ) {
      bestThreat =
        threat;
    }
  }

  return bestThreat;
}

/**
 * Evaluate whether one token movement segment is a cockroach threat.
 *
 * The distance test uses the closest point on the token centre movement segment
 * and subtracts token radius before comparing against the cockroach avoidance
 * radius. This lets large tokens scare cockroaches realistically without
 * requiring species behaviour to read Token documents.
 *
 * @param {object} options - Threat evaluation options.
 * @returns {Readonly<object>|null} Threat result or null.
 */
export function evaluateTokenMovementSegmentThreat({
  critter,
  segment,
  currentTime,
  avoidanceRadiusPx,
  minimumMovementPx,
  minimumSpeedPxPerSecond,
  impulseLifetimeMs,
  visionWallSegments = [],
  approachAlignmentThreshold
}) {
  if (
    !isUsableTokenMovementSegment(
      segment
    )
  ) {
    return null;
  }

  if (
    segment.hidden ===
      true
  ) {
    return null;
  }

  const movedAt =
    Number(
      segment.movedAt
    );

  const expiresAt =
    Number(
      segment.expiresAt
    );

  if (
    Number.isFinite(
      expiresAt
    ) &&
    currentTime >
      expiresAt
  ) {
    return null;
  }

  if (
    Number.isFinite(
      movedAt
    ) &&
    currentTime -
      movedAt >
      impulseLifetimeMs
  ) {
    return null;
  }

  const movementDistance =
    Number(
      segment.distancePx
    );

  if (
    movementDistance <
      minimumMovementPx
  ) {
    return null;
  }

  const speedPxPerSecond =
    Number(
      segment.speedPxPerSecond
    );

  if (
    speedPxPerSecond <
      minimumSpeedPxPerSecond
  ) {
    return null;
  }

  const closestPoint =
    closestPointOnSegment({
      pointX:
        critter.x,
      pointY:
        critter.y,
      startX:
        segment.previousCenterX,
      startY:
        segment.previousCenterY,
      endX:
        segment.centerX,
      endY:
        segment.centerY
    });

  const distanceToSegment =
    Math.hypot(
      critter.x -
        closestPoint.x,
      critter.y -
        closestPoint.y
    );

  const tokenRadius =
    normaliseNonNegativeNumber(
      segment.radiusPx,
      0
    );

  const currentTokenDistance =
    Math.hypot(
      critter.x -
        segment.centerX,
      critter.y -
        segment.centerY
    );

  const currentTokenClearanceDistance =
    Math.max(
      0,
      currentTokenDistance -
        tokenRadius
    );

  const immediateDangerAccepted =
    currentTokenClearanceDistance <=
    avoidanceRadiusPx;

  const clearanceDistance =
    Math.max(
      0,
      distanceToSegment -
        tokenRadius
    );

  if (
    clearanceDistance >
      avoidanceRadiusPx &&
    immediateDangerAccepted !==
      true
  ) {
    return null;
  }

  const approachAlignment =
    calculateApproachAlignment({
      critter,
      segment
    });

  const closePassAccepted =
    isClosePassingSegment({
      closestPoint,
      clearanceDistance,
      avoidanceRadiusPx,
      approachAlignment,
      approachAlignmentThreshold
    });

  if (
    approachAlignment <
      approachAlignmentThreshold &&
    closePassAccepted !==
      true &&
    immediateDangerAccepted !==
      true
  ) {
    return null;
  }

  const perceptionTarget =
    resolveThreatPerceptionTarget({
      immediateDangerAccepted,
      closestPoint,
      segment
    });

  const occlusion =
    findTokenVisionOcclusion({
      startX:
        critter.x,
      startY:
        critter.y,
      endX:
        perceptionTarget.x,
      endY:
        perceptionTarget.y,
      visionWallSegments
    });

  if (
    occlusion
  ) {
    writeCockroachThreatOcclusionDebugState(
      critter,
      {
        occluded:
          true,
        reason:
          "occluded-by-vision-wall",
        wallId:
          occlusion.wallId,
        occlusionPointX:
          occlusion.x,
        occlusionPointY:
          occlusion.y,
        perceptionTargetX:
          perceptionTarget.x,
        perceptionTargetY:
          perceptionTarget.y,
        perceptionTargetKind:
          perceptionTarget.kind,
        visionWallSegmentCount:
          normaliseVisionWallSegments(
            visionWallSegments
          ).length
      }
    );

    return null;
  }

  writeCockroachThreatOcclusionDebugState(
    critter,
    {
      occluded:
        false,
      reason:
        "clear-line-of-sight",
      perceptionTargetX:
        perceptionTarget.x,
      perceptionTargetY:
        perceptionTarget.y,
      perceptionTargetKind:
        perceptionTarget.kind,
      visionWallSegmentCount:
        normaliseVisionWallSegments(
          visionWallSegments
        ).length
    }
  );

  const awayDirection =
    immediateDangerAccepted ===
      true
      ? calculateAwayFromCurrentTokenCentre({
          critter,
          segment
        })
      : calculateAwayDirection({
          critter,
          closestPoint,
          segment
        });

  const scoringClearanceDistance =
    immediateDangerAccepted ===
      true
      ? Math.min(
          clearanceDistance,
          currentTokenClearanceDistance
        )
      : clearanceDistance;

  const proximityScore =
    1 -
    clamp(
      scoringClearanceDistance /
        avoidanceRadiusPx,
      0,
      1,
      1
    );

  const ageScore =
    Number.isFinite(
      movedAt
    )
      ? 1 -
          clamp(
            (
              currentTime -
              movedAt
            ) /
              impulseLifetimeMs,
            0,
            1,
            1
          )
      : 1;

  const speedScore =
    clamp(
      speedPxPerSecond /
        Math.max(
          minimumSpeedPxPerSecond *
            4,
          1
        ),
      0,
      1,
      1
    );

  return Object.freeze({
    tokenId:
      segment.tokenId,

    tokenName:
      normaliseOptionalString(
        segment.tokenName
      ),

    direction:
      awayDirection,

    score:
      proximityScore *
      Math.max(
        immediateDangerAccepted
          ? 1
          : closePassAccepted
            ? Math.max(
                approachAlignment,
                0.25
              )
            : approachAlignment,
        0
      ) *
      Math.max(
        ageScore,
        0.1
      ) *
      Math.max(
        speedScore,
        0.25
      ),

    approachAlignment,

    approachAlignmentThreshold,

    closePassAccepted,

    immediateDangerAccepted,

    clearanceDistance,

    currentTokenDistance,

    currentTokenClearanceDistance,

    movementDistance,

    speedPxPerSecond,

    segmentKind:
      normaliseOptionalString(
        segment.movementKind
      ) ??
      normaliseOptionalString(
        segment.classification
      ) ??
      normaliseOptionalString(
        segment.kind
      ) ??
      "movement",

    movedAt,

    expiresAt,

    segmentAgeMs:
      Number.isFinite(
        movedAt
      )
        ? Math.max(
            0,
            currentTime -
              movedAt
          )
        : null,

    remainingImpulseMs:
      Number.isFinite(
        expiresAt
      )
        ? Math.max(
            0,
            expiresAt -
              currentTime
          )
        : null,

    currentTokenCenterX:
      segment.centerX,

    currentTokenCenterY:
      segment.centerY,

    previousTokenCenterX:
      segment.previousCenterX,

    previousTokenCenterY:
      segment.previousCenterY,

    closestX:
      closestPoint.x,

    closestY:
      closestPoint.y,

    perceptionTargetX:
      perceptionTarget.x,

    perceptionTargetY:
      perceptionTarget.y,

    perceptionTargetKind:
      perceptionTarget.kind,

    threatOccludedByVisionWall:
      false,

    threatVisionWallSegmentCount:
      normaliseVisionWallSegments(
        visionWallSegments
      ).length
  });
}

/**
 * Resolve the perception target used for vision-wall occlusion.
 *
 * Immediate danger uses the token's current centre because the token has
 * already arrived close enough to matter. Close-pass and ordinary approach
 * use the closest point on the movement path, because that is the point that
 * made the movement segment threatening.
 *
 * @param {object} options - Threat perception options.
 * @returns {Readonly<object>} Perception target.
 */
function resolveThreatPerceptionTarget({
  immediateDangerAccepted,
  closestPoint,
  segment
}) {
  if (
    immediateDangerAccepted ===
      true
  ) {
    return Object.freeze({
      kind:
        "current-token-centre",
      x:
        Number(
          segment.centerX
        ),
      y:
        Number(
          segment.centerY
        )
    });
  }

  return Object.freeze({
    kind:
      "movement-segment-closest-point",
    x:
      Number(
        closestPoint.x
      ),
    y:
      Number(
        closestPoint.y
      )
  });
}

/**
 * Store local threat-occlusion diagnostics.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @param {object} details - Diagnostic details.
 */
function writeCockroachThreatOcclusionDebugState(
  critter,
  details = {}
) {
  critter.cockroachDebugThreatOccludedByVisionWall =
    details.occluded ===
      true;

  critter.cockroachDebugThreatOcclusionReason =
    details.reason ??
    "none";

  critter.cockroachDebugThreatOccludingWallId =
    details.wallId ??
    null;

  critter.cockroachDebugThreatOcclusionPointX =
    Number.isFinite(
      Number(
        details.occlusionPointX
      )
    )
      ? Number(
          details.occlusionPointX
        )
      : null;

  critter.cockroachDebugThreatOcclusionPointY =
    Number.isFinite(
      Number(
        details.occlusionPointY
      )
    )
      ? Number(
          details.occlusionPointY
        )
      : null;

  critter.cockroachDebugThreatPerceptionTargetX =
    Number.isFinite(
      Number(
        details.perceptionTargetX
      )
    )
      ? Number(
          details.perceptionTargetX
        )
      : null;

  critter.cockroachDebugThreatPerceptionTargetY =
    Number.isFinite(
      Number(
        details.perceptionTargetY
      )
    )
      ? Number(
          details.perceptionTargetY
        )
      : null;

  critter.cockroachDebugThreatPerceptionTargetKind =
    details.perceptionTargetKind ??
    null;

  critter.cockroachDebugThreatVisionWallSegmentCount =
    normaliseNonNegativeNumber(
      details.visionWallSegmentCount,
      0
    );
}

/**
 * Apply one detected threat to the cockroach's panic memory.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @param {object} updateContext - Normalised behaviour context.
 * @param {object} threat - Threat result.
 */
export function applyCockroachThreat(
  critter,
  updateContext,
  threat
) {
  const memoryMs =
    getPositiveConfigurationNumber(
      updateContext.preset,
      "avoidanceMemoryMs",
      COCKROACH_CONFIG.avoidanceMemoryMs
    );

  const skitterMultiplier =
    getPositiveConfigurationNumber(
      updateContext.preset,
      "avoidanceSpeedMultiplier",
      COCKROACH_CONFIG.avoidanceSpeedMultiplier
    );

  critter.cockroachAvoidanceRemainingMs =
    Math.max(
      normaliseNonNegativeNumber(
        critter.cockroachAvoidanceRemainingMs,
        0
      ),
      memoryMs
    );

  critter.cockroachAvoidanceIntensity =
    1;

  critter.cockroachAvoidanceDirection =
    normaliseRotation(
      threat.direction
    );

  critter.rotation =
    normaliseRotation(
      threat.direction
    );

  critter.cockroachSkitterSpeedMultiplier =
    Math.max(
      normalisePositiveNumber(
        critter.cockroachSkitterSpeedMultiplier,
        1
      ),
      skitterMultiplier
    );

  critter.cockroachLastThreatAt =
    updateContext.currentTime;

  critter.cockroachHarbourageReturnRemainingMs =
    0;

  if (
    !isActiveHarbourageHideState(
      critter.cockroachHarbourageHideState
    )
  ) {
    critter.cockroachHarbourageHideState =
      COCKROACH_HARBOURAGE_HIDE_STATES.VISIBLE;
  }

  critter.cockroachLoiterMode =
    "burst";

  critter.cockroachLoiterRemainingMs =
    Math.max(
      normaliseNonNegativeNumber(
        critter.cockroachLoiterRemainingMs,
        0
      ),
      memoryMs
    );

  writeCockroachThreatDebugState(
    critter,
    updateContext,
    threat
  );
}

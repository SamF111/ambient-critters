// scripts/critters/species/cockroaches/cockroachDebugDiagnostics.js

/**
 * Cockroach behaviour debug-state writers.
 */

import {
  COCKROACH_HARBOURAGE_HIDE_STATES,
  normaliseNonNegativeNumber,
  normalisePositiveNumber,
  normaliseRotation
} from "./cockroachUtilities.js";

/**
 * Store local environmental diagnostics on the cockroach state.
 *
 * These values are display-only. They explain whether a cockroach is walking
 * because it is locally crowded, because it is weakly returning to its source
 * wall harbourage, or because no environmental movement bias is active.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @param {object} updateContext - Normalised behaviour context.
 * @param {object} influence - Environmental influence snapshot.
 */
export function writeCockroachEnvironmentalDebugState(
  critter,
  updateContext,
  influence
) {
  const crowding =
    influence?.crowding ??
    null;

  const harbourage =
    influence?.harbourage ??
    null;

  const darkness =
    influence?.darkness ??
    null;

  critter.cockroachDebugEnvironmentalMode =
    influence?.kind ??
    "none";

  critter.cockroachDebugEnvironmentalReason =
    influence?.reason ??
    "none";

  critter.cockroachDebugEnvironmentalActive =
    influence?.active ===
      true;

  critter.cockroachDebugEnvironmentalDirection =
    Number.isFinite(
      Number(
        influence?.direction
      )
    )
      ? normaliseRotation(
          influence.direction
        )
      : null;

  critter.cockroachDebugEnvironmentalSpeedMultiplier =
    normalisePositiveNumber(
      influence?.speedMultiplier,
      1
    );

  critter.cockroachDebugCrowdingEnabled =
    crowding?.enabled ===
      true;

  critter.cockroachDebugCrowdingActive =
    crowding?.active ===
      true;

  critter.cockroachDebugCrowdingReason =
    crowding?.reason ??
    "none";

  critter.cockroachDebugCrowdingCount =
    normaliseNonNegativeNumber(
      crowding?.count,
      0
    );

  critter.cockroachDebugCrowdingThreshold =
    normaliseNonNegativeNumber(
      crowding?.threshold,
      0
    );

  critter.cockroachDebugCrowdingRadiusPx =
    normaliseNonNegativeNumber(
      crowding?.radiusPx,
      0
    );

  critter.cockroachDebugCrowdingScore =
    normaliseNonNegativeNumber(
      crowding?.score,
      0
    );

  critter.cockroachDebugCrowdingCentreX =
    Number.isFinite(
      Number(
        crowding?.centreX
      )
    )
      ? Number(
          crowding.centreX
        )
      : null;

  critter.cockroachDebugCrowdingCentreY =
    Number.isFinite(
      Number(
        crowding?.centreY
      )
    )
      ? Number(
          crowding.centreY
        )
      : null;

  critter.cockroachDebugCrowdingDirection =
    Number.isFinite(
      Number(
        crowding?.direction
      )
    )
      ? normaliseRotation(
          crowding.direction
        )
      : null;

  critter.cockroachDebugCrowdingSpeedMultiplier =
    normalisePositiveNumber(
      crowding?.speedMultiplier,
      1
    );

  critter.cockroachDebugCrowdingTurnStrength =
    normaliseNonNegativeNumber(
      crowding?.turnStrength,
      0
    );

  critter.cockroachDebugDarknessEnabled =
    darkness?.enabled ===
      true;

  critter.cockroachDebugDarknessActive =
    darkness?.active ===
      true;

  critter.cockroachDebugDarknessReason =
    darkness?.reason ??
    "none";

  critter.cockroachDebugDarknessLightCount =
    normaliseNonNegativeNumber(
      darkness?.lightCount,
      0
    );

  critter.cockroachDebugDarknessVisibleLightCount =
    normaliseNonNegativeNumber(
      darkness?.visibleLightCount,
      0
    );

  critter.cockroachDebugDarknessBlockedLightCount =
    normaliseNonNegativeNumber(
      darkness?.blockedLightCount,
      0
    );

  critter.cockroachDebugDarknessNearestLightId =
    darkness?.nearestLightId ??
    null;

  critter.cockroachDebugDarknessNearestLightDistancePx =
    Number.isFinite(
      Number(
        darkness?.nearestLightDistancePx
      )
    )
      ? Number(
          darkness.nearestLightDistancePx
        )
      : null;

  critter.cockroachDebugDarknessWeightedLightX =
    Number.isFinite(
      Number(
        darkness?.weightedLightX
      )
    )
      ? Number(
          darkness.weightedLightX
        )
      : null;

  critter.cockroachDebugDarknessWeightedLightY =
    Number.isFinite(
      Number(
        darkness?.weightedLightY
      )
    )
      ? Number(
          darkness.weightedLightY
        )
      : null;

  critter.cockroachDebugDarknessRadiusPx =
    normaliseNonNegativeNumber(
      darkness?.radiusPx,
      0
    );

  critter.cockroachDebugDarknessComfortRadiusPx =
    normaliseNonNegativeNumber(
      darkness?.comfortRadiusPx,
      0
    );

  critter.cockroachDebugDarknessScore =
    normaliseNonNegativeNumber(
      darkness?.score,
      0
    );

  critter.cockroachDebugDarknessSeekProbability =
    normaliseNonNegativeNumber(
      darkness?.probability,
      0
    );

  critter.cockroachDebugDarknessCheckIntervalMs =
    normaliseNonNegativeNumber(
      darkness?.checkIntervalMs,
      0
    );

  critter.cockroachDebugDarknessNextCheckAtMs =
    Number.isFinite(
      Number(
        darkness?.nextCheckAtMs
      )
    )
      ? Number(
          darkness.nextCheckAtMs
        )
      : null;

  critter.cockroachDebugDarknessTrappedBlockedMs =
    normaliseNonNegativeNumber(
      darkness?.trappedBlockedMs,
      0
    );

  critter.cockroachDebugDarknessAcceptedUntilMs =
    Number.isFinite(
      Number(
        darkness?.acceptedUntilMs
      )
    )
      ? Number(
          darkness.acceptedUntilMs
        )
      : null;

  critter.cockroachDebugDarknessAcceptedLightId =
    darkness?.acceptedLightId ??
    null;

  critter.cockroachDebugDarknessDirection =
    Number.isFinite(
      Number(
        darkness?.direction
      )
    )
      ? normaliseRotation(
          darkness.direction
        )
      : null;

  critter.cockroachDebugDarknessSpeedMultiplier =
    normalisePositiveNumber(
      darkness?.speedMultiplier,
      1
    );

  critter.cockroachDebugDarknessTurnStrength =
    normaliseNonNegativeNumber(
      darkness?.turnStrength,
      0
    );

  critter.cockroachDebugHarbourageEnabled =
    harbourage?.enabled ===
      true;

  critter.cockroachDebugHarbourageActive =
    harbourage?.active ===
      true;

  critter.cockroachDebugHarbourageReason =
    harbourage?.reason ??
    "none";

  critter.cockroachDebugHasHarbourage =
    harbourage?.hasHarbourage ===
      true;

  critter.cockroachDebugHarbourageX =
    Number.isFinite(
      Number(
        harbourage?.harbourageX
      )
    )
      ? Number(
          harbourage.harbourageX
        )
      : null;

  critter.cockroachDebugHarbourageY =
    Number.isFinite(
      Number(
        harbourage?.harbourageY
      )
    )
      ? Number(
          harbourage.harbourageY
        )
      : null;

  critter.cockroachDebugHarbourageWallId =
    harbourage?.harbourageWallId ??
    null;

  critter.cockroachDebugHarbourageDistancePx =
    Number.isFinite(
      Number(
        harbourage?.distancePx
      )
    )
      ? Number(
          harbourage.distancePx
        )
      : null;

  critter.cockroachDebugHarbourageComfortRadiusPx =
    Number.isFinite(
      Number(
        harbourage?.comfortRadiusPx
      )
    )
      ? Number(
          harbourage.comfortRadiusPx
        )
      : null;

  critter.cockroachDebugHarbourageReturnRadiusPx =
    Number.isFinite(
      Number(
        harbourage?.returnRadiusPx
      )
    )
      ? Number(
          harbourage.returnRadiusPx
        )
      : null;

  critter.cockroachDebugHarbourageReturnProbability =
    normaliseNonNegativeNumber(
      harbourage?.probability,
      0
    );

  critter.cockroachDebugHarbourageRecentThreatAgeMs =
    Number.isFinite(
      Number(
        harbourage?.recentThreatAgeMs
      )
    )
      ? Number(
          harbourage.recentThreatAgeMs
        )
      : null;

  critter.cockroachDebugHarbourageSpeedMultiplier =
    normalisePositiveNumber(
      harbourage?.speedMultiplier,
      1
    );

  critter.cockroachDebugHarbourageTurnStrength =
    normaliseNonNegativeNumber(
      harbourage?.turnStrength,
      0
    );

  critter.cockroachDebugLastEnvironmentalAt =
    updateContext.currentTime;
}

/**
 * Store debug values for a cockroach that accepted a movement threat.
 *
 * These fields are local, transient, and display-only. They let the debug
 * overlay or console diagnostics explain whether a cockroach detected a token,
 * which token caused the reaction, and what escape direction was selected.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @param {object} updateContext - Normalised behaviour context.
 * @param {object} threat - Accepted threat.
 */
export function writeCockroachThreatDebugState(
  critter,
  updateContext,
  threat
) {
  critter.cockroachDebugLastUpdatedAt =
    updateContext.currentTime;

  critter.cockroachLastThreatAt =
    updateContext.currentTime;

  critter.cockroachDebugThreatAccepted =
    true;

  critter.cockroachDebugThreatReason =
    threat.immediateDangerAccepted ===
      true
      ? "immediate-danger"
      : threat.closePassAccepted ===
        true
        ? "close-pass"
        : "approach";

  critter.cockroachLastThreatTokenId =
    threat.tokenId ??
    null;

  critter.cockroachLastThreatTokenName =
    threat.tokenName ??
    null;

  critter.cockroachLastThreatAlignment =
    threat.approachAlignment;

  critter.cockroachLastThreatAlignmentThreshold =
    threat.approachAlignmentThreshold;

  critter.cockroachLastThreatDistancePx =
    threat.clearanceDistance;

  critter.cockroachLastThreatCurrentTokenDistancePx =
    threat.currentTokenDistance;

  critter.cockroachLastThreatCurrentTokenClearancePx =
    threat.currentTokenClearanceDistance;

  critter.cockroachLastThreatImmediateDangerAccepted =
    threat.immediateDangerAccepted ===
      true;

  critter.cockroachLastThreatMovementPx =
    threat.movementDistance;

  critter.cockroachLastThreatSpeedPxPerSecond =
    threat.speedPxPerSecond;

  critter.cockroachLastThreatScore =
    threat.score;

  critter.cockroachLastThreatSegmentKind =
    threat.segmentKind;

  critter.cockroachLastThreatSegmentAgeMs =
    threat.segmentAgeMs;

  critter.cockroachLastThreatRemainingImpulseMs =
    threat.remainingImpulseMs;

  critter.cockroachLastThreatClosestX =
    threat.closestX;

  critter.cockroachLastThreatClosestY =
    threat.closestY;

  critter.cockroachLastThreatCurrentTokenCenterX =
    threat.currentTokenCenterX;

  critter.cockroachLastThreatCurrentTokenCenterY =
    threat.currentTokenCenterY;

  critter.cockroachLastFleeDirection =
    threat.direction;

  critter.cockroachDebugAvoidanceDirection =
    critter.cockroachAvoidanceDirection;

  critter.cockroachDebugAvoidanceRemainingMs =
    critter.cockroachAvoidanceRemainingMs;

  critter.cockroachDebugSkitterSpeedMultiplier =
    critter.cockroachSkitterSpeedMultiplier;

  writeCockroachThreatOcclusionDebugState(
    critter,
    {
      occluded:
        threat.threatOccludedByVisionWall ===
          true,
      reason:
        threat.threatOcclusionReason ??
        (
          threat.threatOccludedByVisionWall ===
            true
            ? "occluded-by-vision-wall"
            : "accepted-clear"
        ),
      wallId:
        threat.threatOccludingWallId ??
        null,
      occlusionPointX:
        threat.threatOcclusionPointX ??
        null,
      occlusionPointY:
        threat.threatOcclusionPointY ??
        null,
      perceptionTargetX:
        threat.threatPerceptionTargetX ??
        threat.closestX ??
        null,
      perceptionTargetY:
        threat.threatPerceptionTargetY ??
        threat.closestY ??
        null,
      perceptionTargetKind:
        threat.threatPerceptionTargetKind ??
        (
          threat.immediateDangerAccepted ===
            true
            ? "current-token-centre"
            : "closest-movement-point"
        ),
      visionWallSegmentCount:
        threat.threatVisionWallSegmentCount ??
        resolveThreatVisionWallSegmentCount(
          updateContext
        )
    }
  );
}

/**
 * Store debug values when no token movement segment was accepted.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @param {object} updateContext - Normalised behaviour context.
 * @param {string} reason - Diagnostic reason.
 */
export function writeCockroachNoThreatDebugState(
  critter,
  updateContext,
  reason
) {
  critter.cockroachDebugLastUpdatedAt =
    updateContext.currentTime;

  critter.cockroachDebugThreatAccepted =
    false;

  critter.cockroachDebugThreatReason =
    reason;

  critter.cockroachDebugTokenMovementSegmentCount =
    updateContext.tokenMovementContext.segments.length;

  critter.cockroachDebugAvoidanceDirection =
    critter.cockroachAvoidanceDirection;

  critter.cockroachDebugAvoidanceRemainingMs =
    critter.cockroachAvoidanceRemainingMs;

  critter.cockroachDebugSkitterSpeedMultiplier =
    critter.cockroachSkitterSpeedMultiplier;

  normaliseExistingThreatOcclusionDebugState(
    critter,
    updateContext,
    reason
  );
}

/**
 * Store local threat-occlusion diagnostics on the cockroach state.
 *
 * This writer is intentionally kept in cockroachDebug.js as the stable debug
 * surface for threat visibility. cockroachThreats.js may also write these
 * fields while evaluating rejected candidates, but this function guarantees
 * the GM debug view always has the same field names regardless of whether a
 * threat was accepted, rejected by a vision wall, or ignored for another
 * reason.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @param {object} [details={}] - Diagnostic details.
 */
export function writeCockroachThreatOcclusionDebugState(
  critter,
  details = {}
) {
  critter.cockroachDebugThreatOccludedByVisionWall =
    details.occluded ===
      true;

  critter.cockroachDebugThreatOcclusionReason =
    normaliseOptionalDebugString(
      details.reason
    ) ??
    "none";

  critter.cockroachDebugThreatOccludingWallId =
    normaliseOptionalDebugString(
      details.wallId ??
      details.occludingWallId
    );

  critter.cockroachDebugThreatOcclusionPointX =
    normaliseNullableFiniteNumber(
      details.occlusionPointX
    );

  critter.cockroachDebugThreatOcclusionPointY =
    normaliseNullableFiniteNumber(
      details.occlusionPointY
    );

  critter.cockroachDebugThreatPerceptionTargetX =
    normaliseNullableFiniteNumber(
      details.perceptionTargetX
    );

  critter.cockroachDebugThreatPerceptionTargetY =
    normaliseNullableFiniteNumber(
      details.perceptionTargetY
    );

  critter.cockroachDebugThreatPerceptionTargetKind =
    normaliseOptionalDebugString(
      details.perceptionTargetKind
    );

  critter.cockroachDebugThreatVisionWallSegmentCount =
    normaliseNonNegativeNumber(
      details.visionWallSegmentCount,
      0
    );
}

/**
 * Preserve or clear threat-occlusion diagnostics when no threat was accepted.
 *
 * If cockroachThreats.js has just rejected a candidate because a vision wall
 * blocked the perception ray, it may already have written the exact occluding
 * wall and intersection point. In that case this helper preserves the detailed
 * occlusion fields while still ensuring the headline no-threat state is
 * present. For all other no-threat reasons, stale occlusion details are
 * cleared.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @param {object} updateContext - Normalised behaviour context.
 * @param {string} reason - No-threat diagnostic reason.
 */
function normaliseExistingThreatOcclusionDebugState(
  critter,
  updateContext,
  reason
) {
  const existingOccluded =
    critter.cockroachDebugThreatOccludedByVisionWall ===
      true;

  const existingReason =
    normaliseOptionalDebugString(
      critter.cockroachDebugThreatOcclusionReason
    );

  const shouldPreserveOcclusion =
    existingOccluded ===
      true &&
    (
      reason ===
        "occluded-by-vision-wall" ||
      existingReason ===
        "occluded-by-vision-wall"
    );

  writeCockroachThreatOcclusionDebugState(
    critter,
    {
      occluded:
        shouldPreserveOcclusion,
      reason:
        shouldPreserveOcclusion
          ? existingReason ??
            "occluded-by-vision-wall"
          : reason ??
            "none",
      wallId:
        shouldPreserveOcclusion
          ? critter.cockroachDebugThreatOccludingWallId
          : null,
      occlusionPointX:
        shouldPreserveOcclusion
          ? critter.cockroachDebugThreatOcclusionPointX
          : null,
      occlusionPointY:
        shouldPreserveOcclusion
          ? critter.cockroachDebugThreatOcclusionPointY
          : null,
      perceptionTargetX:
        shouldPreserveOcclusion
          ? critter.cockroachDebugThreatPerceptionTargetX
          : null,
      perceptionTargetY:
        shouldPreserveOcclusion
          ? critter.cockroachDebugThreatPerceptionTargetY
          : null,
      perceptionTargetKind:
        shouldPreserveOcclusion
          ? critter.cockroachDebugThreatPerceptionTargetKind
          : null,
      visionWallSegmentCount:
        resolveThreatVisionWallSegmentCount(
          updateContext
        )
    }
  );
}

/**
 * Resolve the current threat-occlusion vision-wall segment count.
 *
 * @param {object} updateContext - Normalised behaviour context.
 * @returns {number} Non-negative segment count.
 */
function resolveThreatVisionWallSegmentCount(
  updateContext
) {
  const candidates = [
    updateContext?.visionWallSegments,
    updateContext?.threatOcclusionWallSegments
  ];

  for (const candidate of candidates) {
    if (
      Array.isArray(
        candidate
      )
    ) {
      return candidate.length;
    }
  }

  return 0;
}

/**
 * Store current movement-mode diagnostics on the cockroach state.
 *
 * This function deliberately normalises harbourage-hide state locally instead
 * of importing from cockroachHarbourageHiding.js. The hiding module already
 * imports this debug writer for movement suppression diagnostics, so importing
 * back from it would create a fragile circular dependency.
 *
 * Panic wall-follow and panic hiding values are also normalised here so the
 * debug overlay can show whether a cockroach failed to hide because it did not
 * hit its harbourage wall, hit the wrong wall, lacked wall tangent metadata,
 * or was still in a non-eligible state.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @param {object} updateContext - Normalised behaviour context.
 * @param {string} mode - Current movement mode.
 */
export function writeCockroachMovementDebugState(
  critter,
  updateContext,
  mode
) {
  critter.cockroachDebugMovementMode =
    mode;

  critter.cockroachDebugLastMovementAt =
    updateContext.currentTime;

  critter.cockroachDebugSkitterSpeedMultiplier =
    critter.cockroachSkitterSpeedMultiplier;

  critter.cockroachDebugAvoidanceDirection =
    critter.cockroachAvoidanceDirection;

  critter.cockroachDebugAvoidanceRemainingMs =
    critter.cockroachAvoidanceRemainingMs;

  critter.cockroachDebugCrowdingBurstRemainingMs =
    critter.cockroachCrowdingBurstRemainingMs;

  critter.cockroachDebugHarbourageReturnRemainingMs =
    critter.cockroachHarbourageReturnRemainingMs;

  critter.cockroachDebugDarknessSeekRemainingMs =
    critter.cockroachDarknessSeekRemainingMs;

  critter.cockroachDebugHarbourageHideState =
    normaliseHarbourageHideStateForDebug(
      critter.cockroachHarbourageHideState
    );

  critter.cockroachDebugHarbourageHideRemainingMs =
    normaliseNonNegativeNumber(
      critter.cockroachHarbourageHideRemainingMs,
      0
    );

  critter.cockroachDebugHarbourageHideCooldownMs =
    normaliseNonNegativeNumber(
      critter.cockroachHarbourageHideCooldownMs,
      0
    );

  writeCockroachVisualDebugState(
    critter
  );

  writeCockroachPanicWallDebugState(
    critter
  );

  writeCockroachPanicHideDebugState(
    critter
  );
}

/**
 * Store living visual-frame diagnostics on the cockroach state.
 *
 * Behaviour owns these fields. The generic renderer should only honour the
 * frame mode and held frame; it should not invent cockroach idle rules.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 */
function writeCockroachVisualDebugState(
  critter
) {
  critter.cockroachDebugVisualState =
    normaliseOptionalDebugString(
      critter.cockroachVisualState
    ) ??
    "unknown";

  critter.cockroachDebugAnimationFrameMode =
    normaliseOptionalDebugString(
      critter.animationFrameMode
    ) ??
    "cycle";

  critter.cockroachDebugHeldFrameIndex =
    normaliseNullableFiniteNumber(
      critter.animationHeldFrameIndex
    );

  critter.cockroachDebugLastMovementDistancePx =
    normaliseNullableFiniteNumber(
      critter.cockroachLastMovementDistancePx
    ) ??
    0;

  critter.cockroachDebugIdleTwitchActive =
    critter.cockroachIdleTwitchActive ===
      true;

  critter.cockroachDebugIdleTwitchDueAtMs =
    normaliseNullableFiniteNumber(
      critter.cockroachIdleTwitchDueAtMs
    );

  critter.cockroachDebugIdleTwitchUntilMs =
    normaliseNullableFiniteNumber(
      critter.cockroachIdleTwitchUntilMs
    );
}

/**
 * Store panic wall-contact diagnostics on the cockroach state.
 *
 * The authoritative panic wall-contact fields are written by
 * cockroachMovement.js after skitter movement sees a blocking collision. This
 * debug writer only mirrors and normalises those values so the GM debug view
 * can inspect them consistently.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 */
function writeCockroachPanicWallDebugState(
  critter
) {
  critter.cockroachDebugLastWallBlockAt =
    normaliseNullableFiniteNumber(
      critter.cockroachLastWallBlockAt
    );

  critter.cockroachDebugLastBlockedWallId =
    normaliseOptionalDebugString(
      critter.cockroachLastBlockedWallId
    );

  critter.cockroachDebugLastBlockedWallWasHarbourage =
    critter.cockroachLastBlockedWallWasHarbourage ===
      true;

  critter.cockroachDebugLastBlockedWallX =
    normaliseNullableFiniteNumber(
      critter.cockroachLastBlockedWallX
    );

  critter.cockroachDebugLastBlockedWallY =
    normaliseNullableFiniteNumber(
      critter.cockroachLastBlockedWallY
    );

  const wallFollowDirection =
    resolveWallFollowDirectionFromPanicWallState(
      critter
    );

  critter.cockroachDebugWallFollowActive =
    critter.cockroachDebugWallFollowActive ===
      true;

  critter.cockroachDebugWallFollowDirection =
    wallFollowDirection;

  if (
    normaliseOptionalDebugString(
      critter.cockroachDebugWallFollowReason
    ) ===
      null
  ) {
    critter.cockroachDebugWallFollowReason =
      wallFollowDirection ===
        null
        ? "missing-wall-tangent"
        : critter.cockroachLastBlockedWallWasHarbourage ===
          true
          ? "harbourage-contact"
          : "wall-tangent-available";
  }
}

/**
 * Store panic hiding diagnostics on the cockroach state.
 *
 * The detailed panic-hide eligibility decision is written by
 * cockroachHarbourageHiding.js. This helper only guarantees that the headline
 * debug fields exist even before the hiding path has evaluated for the current
 * frame.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 */
function writeCockroachPanicHideDebugState(
  critter
) {
  critter.cockroachDebugPanicHideEligible =
    critter.cockroachDebugPanicHideEligible ===
      true;

  if (
    normaliseOptionalDebugString(
      critter.cockroachDebugPanicHideReason
    ) ===
      null
  ) {
    critter.cockroachDebugPanicHideReason =
      "not-evaluated";
  }
}

/**
 * Resolve the wall-follow direction from the last skitter wall-contact state.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @returns {number|null} Normalised direction or null.
 */
function resolveWallFollowDirectionFromPanicWallState(
  critter
) {
  const tangentX =
    Number(
      critter.cockroachLastBlockedWallTangentX
    );

  const tangentY =
    Number(
      critter.cockroachLastBlockedWallTangentY
    );

  if (
    !Number.isFinite(
      tangentX
    ) ||
    !Number.isFinite(
      tangentY
    ) ||
    Math.hypot(
      tangentX,
      tangentY
    ) <=
      0.000001
  ) {
    return null;
  }

  return normaliseRotation(
    Math.atan2(
      tangentY,
      tangentX
    )
  );
}

/**
 * Normalise a nullable finite number for debug output.
 *
 * @param {unknown} value - Candidate value.
 * @returns {number|null} Finite number or null.
 */
function normaliseNullableFiniteNumber(
  value
) {
  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  )
    ? numericValue
    : null;
}

/**
 * Normalise a string for debug output.
 *
 * @param {unknown} value - Candidate string-like value.
 * @returns {string|null} Trimmed string or null.
 */
function normaliseOptionalDebugString(
  value
) {
  if (
    value ===
      null ||
    value ===
      undefined
  ) {
    return null;
  }

  const normalisedValue =
    String(
      value
    ).trim();

  return normalisedValue.length >
    0
    ? normalisedValue
    : null;
}

/**
 * Normalise a harbourage-hide state for debug output only.
 *
 * The authoritative state machine lives in cockroachHarbourageHiding.js. This
 * local helper only prevents debug output from referencing an unavailable
 * helper during warm-up or live movement diagnostics.
 *
 * @param {unknown} value - Candidate state.
 * @returns {string} Supported harbourage-hide state.
 */
function normaliseHarbourageHideStateForDebug(
  value
) {
  const states =
    Object.values(
      COCKROACH_HARBOURAGE_HIDE_STATES
    );

  return states.includes(
    value
  )
    ? value
    : COCKROACH_HARBOURAGE_HIDE_STATES.VISIBLE;
}

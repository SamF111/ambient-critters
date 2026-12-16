// scripts/critters/species/cockroaches/cockroachBehaviour.js

/**
 * Purpose
 *
 * This module orchestrates the living cockroach behaviour state machine. It
 * coordinates species-specific hiding, environmental bias, token-threat
 * reaction, loitering, and movement modules while leaving renderer state,
 * Foundry documents, wall collision, and shared runtime services to their own
 * modules.
 */

import {
  isMutableCockroachState,
  isCockroachAvoiding
} from "./cockroachUtilities.js";

import {
  normaliseCockroachBehaviourContext
} from "./cockroachBehaviourContext.js";

import {
  decayCockroachAvoidanceState,
  decayCockroachEnvironmentalState,
  ensureCockroachBehaviourState
} from "./cockroachStateMachine.js";

import {
  updateCockroachHarbourageHidingState
} from "./cockroachHarbourageBehaviour.js";

import {
  applyCockroachEnvironmentalInfluence,
  createCockroachEnvironmentalInfluence
} from "./cockroachEnvironment.js";

import {
  applyCockroachThreat,
  findBestApproachingTokenThreat
} from "./cockroachThreatAssessment.js";

import {
  advanceCockroachLoiterState,
  applyCockroachStationaryLoiter,
  isCockroachLoiterMoving,
  isCockroachRegionBoundaryThreatSuppressed,
  updateCockroachLoiterMovement,
  updateCockroachSkitterMovement
} from "./cockroachMovement.js";

import {
  writeCockroachEnvironmentalDebugState,
  writeCockroachNoThreatDebugState
} from "./cockroachDebugDiagnostics.js";

/**
 * Update one cockroach's loitering and skittering behaviour.
 *
 * Cockroaches are deliberately not ant-like wanderers. Their ordinary state is
 * mostly stationary, with occasional short movement bursts. They react to the
 * generic tokenMovementContext built once per animation frame by animation.js,
 * disperse when locally crowded by other cockroaches, can locally fade into
 * nearby harbourage, and retain a weak harbourage bias without using ant-style
 * trails.
 *
 * A token only matters when its recent movement segment passed near the
 * cockroach and the token was moving towards, or close past, the cockroach. The
 * behaviour then stores a short panic memory, turns away from the threat,
 * applies a temporary skitter speed multiplier, and lets that multiplier decay
 * back to nominal speed.
 *
 * This module remains species-specific. It does not read Foundry Token objects,
 * mutate Foundry documents, create Scene data, or implement wall collision.
 * Movement and wall blocking remain delegated to movement.js.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @param {object} context - Generic structured behaviour update context.
 * @returns {Readonly<object>|null} Movement or behaviour result.
 */
export function updateCockroachBehaviourState(
  critter,
  context = {}
) {
  if (
    !isMutableCockroachState(
      critter
    )
  ) {
    return null;
  }

  const updateContext =
    normaliseCockroachBehaviourContext(
      critter,
      context
    );

  if (
    updateContext.deltaMS <=
      0
  ) {
    return null;
  }

  ensureCockroachBehaviourState(
    critter,
    updateContext
  );

  decayCockroachAvoidanceState(
    critter,
    updateContext
  );

  decayCockroachEnvironmentalState(
    critter,
    updateContext
  );

  const hidingResult =
    updateCockroachHarbourageHidingState(
      critter,
      updateContext
    );

  if (
    hidingResult?.active ===
      true
  ) {
    return hidingResult;
  }

  const environmentalInfluence =
    createCockroachEnvironmentalInfluence(
      critter,
      updateContext
    );

  writeCockroachEnvironmentalDebugState(
    critter,
    updateContext,
    environmentalInfluence
  );

  const threatSuppressedByRegionBoundary =
    isCockroachRegionBoundaryThreatSuppressed(
      critter,
      updateContext
    );

  const threat =
    threatSuppressedByRegionBoundary
      ? null
      : findBestApproachingTokenThreat(
          critter,
          updateContext
        );

  if (threat) {
    applyCockroachThreat(
      critter,
      updateContext,
      threat
    );
  } else {
    writeCockroachNoThreatDebugState(
      critter,
      updateContext,
      threatSuppressedByRegionBoundary
        ? "region-boundary-recovery"
        : "no-accepted-threat"
    );
  }

  if (
    isCockroachAvoiding(
      critter
    )
  ) {
    return updateCockroachSkitterMovement(
      critter,
      updateContext
    );
  }

  applyCockroachEnvironmentalInfluence(
    critter,
    updateContext,
    environmentalInfluence
  );

  advanceCockroachLoiterState(
    critter,
    updateContext
  );

  if (
    isCockroachLoiterMoving(
      critter
    )
  ) {
    return updateCockroachLoiterMovement(
      critter,
      updateContext
    );
  }

  return applyCockroachStationaryLoiter(
    critter,
    updateContext
  );
}

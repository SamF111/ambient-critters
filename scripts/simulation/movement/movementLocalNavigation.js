// scripts/simulation/movement/movementLocalNavigation.js

import {
  MOVEMENT_BOUNDARY_MODES,
  MOVEMENT_LOCAL_NAVIGATION_MODES,
  resolveCritterTurnRate
} from "./movementConfiguration.js";

import {
  normaliseRotation,
  normaliseSceneRectangle
} from "./movementBoundary.js";

import {
  resolveWallPathClearance
} from "./movementWallCollision.js";

import {
  doesRegionRestrictionSegmentRequireDetailedProbing
} from "../../spatial/regionRestrictionIndex.js";

import {
  selectPreparedWallSegmentCandidates
} from "../../spatial/wallSegmentCandidates.js";

import {
  recordMovementProfilerCounter
} from "./movementProfiler.js";

import {hasNativeRegionMovementPredicate} from "./regionMovementQueries.js";

const NAVIGATION_EPSILON =
  0.000001;

const CANDIDATE_ANGLE_OFFSETS =
  Object.freeze([
    0,
    -Math.PI / 12,
    Math.PI / 12,
    -Math.PI / 6,
    Math.PI / 6,
    -Math.PI / 4,
    Math.PI / 4,
    -Math.PI / 3,
    Math.PI / 3,
    -Math.PI / 2,
    Math.PI / 2,
    -2 * Math.PI / 3,
    2 * Math.PI / 3,
    -5 * Math.PI / 6,
    5 * Math.PI / 6,
    Math.PI
  ]);

const REGION_PROBE_STEPS =
  8;

const REGION_EDGE_REFINEMENT_STEPS =
  6;

/**
 * Resolve shared local navigation before one movement update.
 *
 * Species supply movement intent by changing heading, speed, and turn rate.
 * This resolver is the generic environmental layer that validates that intent
 * against blocking walls, clamped movement bounds, and active Region
 * restrictions. It retains a selected route briefly so competing nearby
 * obstacles cannot make a critter recalculate opposite headings every frame.
 *
 * @param {object} options - Navigation inputs.
 * @returns {Readonly<object>} Navigation decision.
 */
export function resolveLocalNavigationBeforeMovement({
  critter,
  configuration,
  context,
  desiredRotation,
  movementDistance
}) {
  const navigation =
    configuration?.localNavigation;

  recordMovementProfilerCounter(
    context,
    "localNavigationCalls"
  );

  if (
    navigation?.enabled !==
      true ||
    context?.warmup ===
      true
  ) {
    recordMovementProfilerCounter(
      context,
      "localNavigationInactiveFastPaths"
    );

    clearExpiredLocalNavigation(
      critter,
      Number(
        context?.deltaMS
      )
    );

    setLastLocalNavigation(
      critter,
      null
    );

    return createInactiveDecision(
      desiredRotation
    );
  }

  const deltaMS =
    Math.max(
      Number.isFinite(
        Number(
          context?.deltaMS
        )
      )
        ? Number(
            context.deltaMS
          )
        : 0,
      0
    );

  if (
    isIntentionalWallNavigation(
      context
    ) &&
    isWallNavigationReason(
      critter?.localNavigationReason
    )
  ) {
    clearLocalNavigationState(
      critter
    );
  }

  updateRetainedNavigationTime(
    critter,
    deltaMS
  );

  const retainedDecision =
    resolveRetainedNavigation({
      critter,
      configuration,
      context,
      desiredRotation,
      movementDistance
    });

  if (retainedDecision) {
    recordMovementProfilerCounter(
      context,
      "localNavigationRetainedHits"
    );

    setLastLocalNavigation(
      critter,
      retainedDecision
    );

    return retainedDecision;
  }

  const lookahead =
    resolveNavigationLookahead({
      configuration,
      context,
      movementDistance,
      collisionRecovery:
        false,
      ignoreWallConstraints:
        isIntentionalWallNavigation(
          context
        )
    });

  if (
    lookahead.distancePx <=
      NAVIGATION_EPSILON ||
    lookahead.hasConstraint !==
      true
  ) {
    recordMovementProfilerCounter(
      context,
      "localNavigationInactiveFastPaths"
    );

    clearLocalNavigationState(
      critter
    );

    setLastLocalNavigation(
      critter,
      null
    );

    return createInactiveDecision(
      desiredRotation
    );
  }

  const decision =
    resolveNavigationDecision({
      critter,
      configuration,
      context,
      desiredRotation,
      movementDistance,
      lookahead,
      force:
        false,
      forceWallProbes:
        false,
      ignoreWallConstraints:
        isIntentionalWallNavigation(
          context
        ),
      reason:
        "avoidance"
    });

  if (
    decision.active !==
      true
  ) {
    clearLocalNavigationState(
      critter
    );

    setLastLocalNavigation(
      critter,
      null
    );

    return decision;
  }

  retainLocalNavigation({
    critter,
    decision,
    durationMs:
      navigation.retentionMs
  });

  setLastLocalNavigation(
    critter,
    decision
  );

  return decision;
}

/**
 * Commit a generic route after a blocking wall collision.
 *
 * Collision recovery is active even when anticipatory wall avoidance is
 * disabled. This preserves intentional wall contact for ants, cockroaches, and
 * spiders while ensuring that ordinary movement does not immediately steer
 * back into the same wall or remain trapped at a junction.
 *
 * @param {object} options - Recovery inputs.
 * @returns {Readonly<object>} Recovery decision.
 */
export function commitLocalNavigationAfterWallCollision({
  critter,
  configuration,
  context,
  desiredRotation,
  movementDistance,
  collisionResult
}) {
  const navigation =
    configuration?.localNavigation;

  if (
    navigation?.enabled !==
      true ||
    context?.warmup ===
      true ||
    isIntentionalWallNavigation(
      context
    ) ||
    collisionResult?.blockedByWall !==
      true
  ) {
    return createInactiveDecision(
      desiredRotation
    );
  }

  const lookahead =
    resolveNavigationLookahead({
      configuration,
      context,
      movementDistance,
      collisionRecovery:
        true
    });

  const decision =
    resolveNavigationDecision({
      critter,
      configuration,
      context,
      desiredRotation,
      movementDistance:
        Math.min(
          Math.max(
            movementDistance,
            1
          ),
          lookahead.distancePx
        ),
      lookahead,
      force:
        true,
      forceWallProbes:
        true,
      reason:
        collisionResult.secondaryWallId
          ? "wall-junction"
          : "wall-collision"
    });

  if (
    decision.active !==
      true
  ) {
    return decision;
  }

  const collisionCount =
    resolveRepeatedCollisionCount({
      critter,
      collisionResult
    });

  const retentionMultiplier =
    Math.min(
      1 +
        collisionCount *
          0.35,
      2.5
    );

  retainLocalNavigation({
    critter,
    decision,
    durationMs:
      navigation.collisionRetentionMs *
      retentionMultiplier
  });

  setLastLocalNavigation(
    critter,
    Object.freeze({
      ...decision,
      collisionCount,
      primaryWallId:
        collisionResult.wallId ??
        null,
      secondaryWallId:
        collisionResult.secondaryWallId ??
        null
    })
  );

  return decision;
}

/**
 * Apply one generic navigation target to the intended heading.
 *
 * Emergency decisions use the selected route immediately. Anticipatory
 * decisions turn progressively according to the critter's own turn rate and
 * configured generic avoidance strength.
 *
 * @param {object} options - Heading inputs.
 * @returns {number} Resolved movement rotation.
 */
export function applyLocalNavigationRotation({
  critter,
  configuration,
  desiredRotation,
  decision,
  deltaMS
}) {
  if (
    decision?.active !==
      true ||
    !Number.isFinite(
      decision.rotation
    )
  ) {
    return normaliseRotation(
      desiredRotation
    );
  }

  if (
    decision.emergency ===
      true ||
    decision.retained ===
      true
  ) {
    return normaliseRotation(
      decision.rotation
    );
  }

  const deltaSeconds =
    Math.max(
      Number(
        deltaMS
      ) /
        1000,
      0
    );

  const turnRate =
    resolveCritterTurnRate(
      critter
    );

  const strength =
    clamp(
      Number(
        decision.strength
      ),
      0,
      1
    );

  const maximumStep =
    turnRate *
    deltaSeconds *
    (
      1 +
      strength *
        2
    );

  const difference =
    signedRotationDifference(
      desiredRotation,
      decision.rotation
    );

  if (
    maximumStep <=
      NAVIGATION_EPSILON ||
    Math.abs(
      difference
    ) <=
      maximumStep
  ) {
    return normaliseRotation(
      decision.rotation
    );
  }

  return normaliseRotation(
    desiredRotation +
    Math.sign(
      difference
    ) *
      maximumStep
  );
}

export function clearLocalNavigationState(
  critter
) {
  if (
    !critter ||
    typeof critter !==
      "object"
  ) {
    return;
  }

  critter.localNavigationRotation =
    null;

  critter.localNavigationRemainingMs =
    0;

  critter.localNavigationReason =
    null;

  critter.localNavigationCollisionKey =
    null;

  critter.localNavigationCollisionCount =
    0;
}

function resolveRetainedNavigation({
  critter,
  configuration,
  context,
  desiredRotation,
  movementDistance
}) {
  const remainingMs =
    Number(
      critter?.localNavigationRemainingMs
    );

  const retainedRotation =
    Number(
      critter?.localNavigationRotation
    );

  if (
    !Number.isFinite(
      remainingMs
    ) ||
    remainingMs <=
      0 ||
    !Number.isFinite(
      retainedRotation
    )
  ) {
    return null;
  }

  recordMovementProfilerCounter(
    context,
    "localNavigationRetainedAttempts"
  );

  const lookahead =
    resolveNavigationLookahead({
      configuration,
      context,
      movementDistance,
      collisionRecovery:
        true,
      ignoreWallConstraints:
        isIntentionalWallNavigation(
          context
        )
    });

  const wallProbeSet =
    resolveNearbyWallProbeSet({
      critter,
      context,
      lookaheadDistancePx:
        lookahead.distancePx,
      ignoreWallConstraints:
        isIntentionalWallNavigation(
          context
        )
    });

  const probe =
    resolveHeadingClearance({
      critter,
      context,
      configuration,
      rotation:
        retainedRotation,
      lookaheadDistancePx:
        lookahead.distancePx,
      movementDistance,
      forceWallProbes:
        true,
      ignoreWallConstraints:
        isIntentionalWallNavigation(
          context
        ),
      wallSegments:
        wallProbeSet.wallSegments
    });

  if (
    probe.immediateAllowed !==
      true ||
    probe.clearancePx <=
      NAVIGATION_EPSILON
  ) {
    clearLocalNavigationState(
      critter
    );

    return null;
  }

  return Object.freeze({
    active:
      true,
    retained:
      true,
    emergency:
      false,
    rotation:
      normaliseRotation(
        retainedRotation
      ),
    desiredRotation:
      normaliseRotation(
        desiredRotation
      ),
    reason:
      critter.localNavigationReason ??
      "retained-route",
    clearancePx:
      probe.clearancePx,
    lookaheadDistancePx:
      lookahead.distancePx,
    wallLimited:
      probe.wallLimited,
    boundaryLimited:
      probe.boundaryLimited,
    regionLimited:
      probe.regionLimited,
    strength:
      resolveDecisionStrength({
        configuration,
        probe
      }),
    candidateCount:
      1,
    probeCount:
      probe.probeCount +
      wallProbeSet.prefilterProbeCount
  });
}

function resolveNavigationDecision({
  critter,
  configuration,
  context,
  desiredRotation,
  movementDistance,
  lookahead,
  force,
  forceWallProbes,
  ignoreWallConstraints = false,
  reason
}) {
  recordMovementProfilerCounter(
    context,
    "localNavigationFullSearches"
  );

  // An ordinary Region-only search does not read walls. Keep the old
  // preparation for mutable inputs and for clearing an empty wall snapshot.
  const skipWallPrefilter = !ignoreWallConstraints &&
    !shouldProbeNavigationWalls(critter, configuration, forceWallProbes, ignoreWallConstraints) &&
    context?.wallGeometryRevision != null && Array.isArray(context.wallSegments) &&
    context.wallSegments.length > 0 && Object.isFrozen(context.wallSegments);
  const wallProbeSet = skipWallPrefilter ? null : resolveNearbyWallProbeSet({
    critter,
    context,
    lookaheadDistancePx: lookahead.distancePx,
    ignoreWallConstraints
  });
  const wallSegments = wallProbeSet?.wallSegments ?? null;

  const directProbe =
    resolveHeadingClearance({
      critter,
      context,
      configuration,
      rotation:
        desiredRotation,
      lookaheadDistancePx:
        lookahead.distancePx,
      movementDistance,
      forceWallProbes,
      ignoreWallConstraints,
      wallSegments
    });

  if (
    force !==
      true &&
    directProbe.clearancePx >=
      lookahead.distancePx -
        NAVIGATION_EPSILON
  ) {
    return createInactiveDecision(
      desiredRotation
    );
  }

  let bestCandidate =
    null;

  let candidateCount =
    0;

  let totalProbeCount =
    directProbe.probeCount +
    (wallProbeSet?.prefilterProbeCount ?? 0);

  for (const offset of CANDIDATE_ANGLE_OFFSETS) {
    const rotation =
      normaliseRotation(
        desiredRotation +
        offset
      );

    const probe =
      offset ===
        0
        ? directProbe
        : resolveHeadingClearance({
            critter,
            context,
            configuration,
            rotation,
            lookaheadDistancePx:
              lookahead.distancePx,
            movementDistance,
            forceWallProbes,
            ignoreWallConstraints,
            wallSegments
          });

    if (
      offset !==
        0
    ) {
      totalProbeCount +=
        probe.probeCount;
    }

    candidateCount +=
      1;

    if (
      probe.immediateAllowed !==
        true &&
      force !==
        true
    ) {
      continue;
    }

    const clearanceRatio =
      clamp(
        probe.clearancePx /
          Math.max(
            lookahead.distancePx,
            1
          ),
        0,
        1
      );

    const deviation =
      Math.abs(
        signedRotationDifference(
          desiredRotation,
          rotation
        )
      ) /
      Math.PI;

    const retainedDifference =
      Number.isFinite(
        Number(
          critter?.localNavigationRotation
        )
      )
        ? Math.abs(
            signedRotationDifference(
              critter.localNavigationRotation,
              rotation
            )
          ) /
          Math.PI
        : 1;

    const score =
      clearanceRatio *
        4 +
      (
        probe.immediateAllowed
          ? 1
          : 0
      ) -
      deviation *
        0.65 -
      retainedDifference *
        0.15;

    if (
      !bestCandidate ||
      score >
        bestCandidate.score +
          NAVIGATION_EPSILON
    ) {
      bestCandidate =
        {
          rotation,
          offset,
          score,
          probe
        };
    }

    if (
      probe.immediateAllowed ===
        true &&
      probe.clearancePx >=
        lookahead.distancePx -
          NAVIGATION_EPSILON &&
      !Number.isFinite(
        Number(
          critter?.localNavigationRotation
        )
      )
    ) {
      break;
    }
  }

  recordMovementProfilerCounter(
    context,
    "localNavigationCandidateHeadings",
    candidateCount
  );

  if (!bestCandidate) {
    return Object.freeze({
      ...createInactiveDecision(
        desiredRotation
      ),
      emergency:
        true,
      reason:
        "no-valid-route",
      clearancePx:
        directProbe.clearancePx,
      lookaheadDistancePx:
        lookahead.distancePx,
      candidateCount,
      probeCount:
        totalProbeCount
    });
  }

  const directImmediateAllowed =
    directProbe.immediateAllowed ===
      true;

  return Object.freeze({
    active:
      Math.abs(
        signedRotationDifference(
          desiredRotation,
          bestCandidate.rotation
        )
      ) >
        NAVIGATION_EPSILON ||
      force ===
        true,
    retained:
      false,
    emergency:
      !directImmediateAllowed,
    rotation:
      bestCandidate.rotation,
    desiredRotation:
      normaliseRotation(
        desiredRotation
      ),
    reason:
      resolveDecisionReason({
        requestedReason:
          reason,
        directProbe
      }),
    clearancePx:
      bestCandidate.probe.clearancePx,
    lookaheadDistancePx:
      lookahead.distancePx,
    wallLimited:
      directProbe.wallLimited,
    boundaryLimited:
      directProbe.boundaryLimited,
    regionLimited:
      directProbe.regionLimited,
    strength:
      resolveDecisionStrength({
        configuration,
        probe:
          directProbe
      }),
    candidateCount,
    probeCount:
      totalProbeCount
  });
}

function resolveHeadingClearance({
  critter,
  context,
  configuration,
  rotation,
  lookaheadDistancePx,
  movementDistance,
  forceWallProbes = false,
  ignoreWallConstraints = false,
  wallSegments = null
}) {
  const startX =
    Number(
      critter?.x
    );

  const startY =
    Number(
      critter?.y
    );

  const distance =
    Math.max(
      Number(
        lookaheadDistancePx
      ),
      0
    );

  if (
    !Number.isFinite(
      startX
    ) ||
    !Number.isFinite(
      startY
    ) ||
    distance <=
      NAVIGATION_EPSILON
  ) {
    return Object.freeze({
      clearancePx:
        0,
      immediateAllowed:
        false,
      wallLimited:
        false,
      boundaryLimited:
        false,
      regionLimited:
        false,
      probeCount:
        0
    });
  }

  const wallClearance =
    resolveWallClearance({
      critter,
      context,
      configuration,
      rotation,
      distance,
      forceWallProbes,
      ignoreWallConstraints,
      wallSegments
    });

  const boundaryClearance =
    resolveBoundaryClearance({
      critter,
      context,
      configuration,
      rotation,
      distance
    });

  const regionClearance =
    resolveRegionClearance({
      critter,
      context,
      configuration,
      rotation,
      distance
    });

  const clearancePx =
    Math.min(
      wallClearance.distancePx,
      boundaryClearance.distancePx,
      regionClearance.distancePx,
      distance
    );

  const requiredImmediateDistance =
    Math.min(
      Math.max(
        Number(
          movementDistance
        ),
        0
      ),
      distance
    );

  return Object.freeze({
    clearancePx,
    immediateAllowed:
      clearancePx >=
      requiredImmediateDistance -
        NAVIGATION_EPSILON,
    wallLimited:
      wallClearance.distancePx <
      distance -
        NAVIGATION_EPSILON,
    boundaryLimited:
      boundaryClearance.distancePx <
      distance -
        NAVIGATION_EPSILON,
    regionLimited:
      regionClearance.distancePx <
      distance -
        NAVIGATION_EPSILON,
    probeCount:
      wallClearance.probeCount +
      boundaryClearance.probeCount +
      regionClearance.probeCount
  });
}

function resolveNearbyWallProbeSet({
  critter,
  context,
  lookaheadDistancePx,
  ignoreWallConstraints
}) {
  const sourceSegments =
    Array.isArray(
      context?.wallSegments
    )
      ? context.wallSegments
      : [];

  if (
    ignoreWallConstraints ===
      true
  ) {
    return Object.freeze({
      wallSegments:
        [],
      prefilterProbeCount:
        0,
      cacheHit:
        false
    });
  }

  if (sourceSegments.length === 0) {
    clearLocalNavigationWallCache(
      critter
    );

    return Object.freeze({
      wallSegments:
        [],
      prefilterProbeCount:
        0,
      cacheHit:
        false
    });
  }

  const x =
    Number(
      critter?.x
    );

  const y =
    Number(
      critter?.y
    );

  const requiredRadius =
    Math.max(
      Number(
        lookaheadDistancePx
      ),
      0
    ) +
    1;

  if (
    !Number.isFinite(
      x
    ) ||
    !Number.isFinite(
      y
    ) ||
    !Number.isFinite(
      requiredRadius
    )
  ) {
    return Object.freeze({
      wallSegments:
        sourceSegments,
      prefilterProbeCount:
        sourceSegments.length,
      cacheHit:
        false
    });
  }

  const geometryRevision =
    context?.wallGeometryRevision ??
    null;

  const cachedSegments =
    Array.isArray(
      critter?.localNavigationWallCandidates
    )
      ? critter.localNavigationWallCandidates
      : null;

  const cachedX =
    Number(
      critter?.localNavigationWallCandidateX
    );

  const cachedY =
    Number(
      critter?.localNavigationWallCandidateY
    );

  const cachedRadius =
    Number(
      critter?.localNavigationWallCandidateRadiusPx
    );

  const cacheSourceMatches =
    critter?.localNavigationWallCandidateSource ===
      sourceSegments;

  const hasStableGeometryRevision =
    geometryRevision !==
      null &&
    geometryRevision !==
      undefined;

  const cacheGeometryMatches =
    hasStableGeometryRevision
      ? critter?.localNavigationWallCandidateRevision ===
          geometryRevision
      : cacheSourceMatches;

  const cacheTravel =
    Math.hypot(
      x -
        cachedX,
      y -
        cachedY
    );

  if (
    cachedSegments &&
    cacheGeometryMatches &&
    Number.isFinite(
      cachedX
    ) &&
    Number.isFinite(
      cachedY
    ) &&
    Number.isFinite(
      cachedRadius
    ) &&
    cacheTravel +
      requiredRadius <=
      cachedRadius
  ) {
    recordMovementProfilerCounter(
      context,
      "localNavigationWallCacheHits"
    );

    return Object.freeze({
      wallSegments:
        cachedSegments,
      prefilterProbeCount:
        0,
      cacheHit:
        true
    });
  }

  const cacheRadius =
    requiredRadius +
    Math.max(
      32,
      requiredRadius *
        0.5
    );

  const radiusSquared =
    cacheRadius *
    cacheRadius;

  // The cache's circle fits inside this query rectangle. Keep the exact
  // distance check below and let unindexed inputs use the full source list.
  const candidates = selectPreparedWallSegmentCandidates(
    sourceSegments,
    x - cacheRadius,
    y - cacheRadius,
    x + cacheRadius,
    y + cacheRadius
  );
  const nearby =
    [];

  recordMovementProfilerCounter(
    context,
    "localNavigationWallPrefilterScans"
  );

  recordMovementProfilerCounter(
    context,
    "localNavigationWallPrefilterSegmentsTested",
    candidates.length
  );

  for (const segment of candidates) {
    const endpoints =
      resolveWallSegmentEndpoints(
        segment
      );

    if (!endpoints) {
      continue;
    }

    if (
      distancePointToSegmentSquared({
        x,
        y,
        ...endpoints
      }) <=
      radiusSquared
    ) {
      nearby.push(
        segment
      );
    }
  }

  recordMovementProfilerCounter(
    context,
    "localNavigationWallPrefilterCandidatesReturned",
    nearby.length
  );

  rememberLocalNavigationWallCache({
    critter,
    wallSegments:
      nearby,
    sourceSegments,
    geometryRevision,
    x,
    y,
    radiusPx:
      cacheRadius
  });

  return Object.freeze({
    wallSegments:
      nearby,
    prefilterProbeCount:
      candidates.length,
    cacheHit:
      false
  });
}

function rememberLocalNavigationWallCache({
  critter,
  wallSegments,
  sourceSegments,
  geometryRevision,
  x,
  y,
  radiusPx
}) {
  if (
    !critter ||
    typeof critter !==
      "object" ||
    (
      !Object.isExtensible(
        critter
      ) &&
      !Object.prototype.hasOwnProperty.call(
        critter,
        "localNavigationWallCandidates"
      )
    )
  ) {
    return;
  }

  critter.localNavigationWallCandidates =
    wallSegments;

  critter.localNavigationWallCandidateSource =
    sourceSegments;

  critter.localNavigationWallCandidateRevision =
    geometryRevision;

  critter.localNavigationWallCandidateX =
    x;

  critter.localNavigationWallCandidateY =
    y;

  critter.localNavigationWallCandidateRadiusPx =
    radiusPx;
}

function clearLocalNavigationWallCache(
  critter
) {
  if (
    !critter ||
    typeof critter !==
      "object"
  ) {
    return;
  }

  critter.localNavigationWallCandidates =
    null;

  critter.localNavigationWallCandidateSource =
    null;

  critter.localNavigationWallCandidateRevision =
    null;

  critter.localNavigationWallCandidateX =
    null;

  critter.localNavigationWallCandidateY =
    null;

  critter.localNavigationWallCandidateRadiusPx =
    0;
}

function resolveWallSegmentEndpoints(
  segment
) {
  const x1 =
    Number(
      segment?.x1 ??
      segment?.startX ??
      segment?.a?.x ??
      segment?.from?.x
    );

  const y1 =
    Number(
      segment?.y1 ??
      segment?.startY ??
      segment?.a?.y ??
      segment?.from?.y
    );

  const x2 =
    Number(
      segment?.x2 ??
      segment?.endX ??
      segment?.b?.x ??
      segment?.to?.x
    );

  const y2 =
    Number(
      segment?.y2 ??
      segment?.endY ??
      segment?.b?.y ??
      segment?.to?.y
    );

  if (
    !Number.isFinite(
      x1
    ) ||
    !Number.isFinite(
      y1
    ) ||
    !Number.isFinite(
      x2
    ) ||
    !Number.isFinite(
      y2
    )
  ) {
    return null;
  }

  return {
    x1,
    y1,
    x2,
    y2
  };
}

function distancePointToSegmentSquared({
  x,
  y,
  x1,
  y1,
  x2,
  y2
}) {
  const deltaX =
    x2 -
    x1;

  const deltaY =
    y2 -
    y1;

  const lengthSquared =
    deltaX *
    deltaX +
    deltaY *
    deltaY;

  if (
    lengthSquared <=
    NAVIGATION_EPSILON
  ) {
    const pointDeltaX =
      x -
      x1;

    const pointDeltaY =
      y -
      y1;

    return pointDeltaX *
      pointDeltaX +
      pointDeltaY *
      pointDeltaY;
  }

  const parameter =
    clamp(
      (
        (
          x -
          x1
        ) *
          deltaX +
        (
          y -
          y1
        ) *
          deltaY
      ) /
      lengthSquared,
      0,
      1
    );

  const nearestX =
    x1 +
    deltaX *
      parameter;

  const nearestY =
    y1 +
    deltaY *
      parameter;

  const nearestDeltaX =
    x -
    nearestX;

  const nearestDeltaY =
    y -
    nearestY;

  return nearestDeltaX *
    nearestDeltaX +
    nearestDeltaY *
    nearestDeltaY;
}

function shouldProbeNavigationWalls(critter, configuration, forceWallProbes, ignoreWallConstraints) {
  const wallRadius =
    Number(
      configuration?.localNavigation?.wallAvoidanceRadiusPx
    );

  const collisionRecoveryActive =
    Number(
      critter?.localNavigationRemainingMs
    ) >
      0 ||
    critter?.lastWallCollision?.blockedByWall ===
      true;

  const wallAvoidanceDisabled = wallRadius <= 0 && !collisionRecoveryActive && forceWallProbes !== true;
  return ignoreWallConstraints !== true && !wallAvoidanceDisabled;
}

function resolveWallClearance({
  critter,
  context,
  configuration,
  rotation,
  distance,
  forceWallProbes,
  ignoreWallConstraints,
  wallSegments
}) {
  if (!shouldProbeNavigationWalls(critter, configuration, forceWallProbes, ignoreWallConstraints)) {
    return {
      distancePx:
        distance,
      probeCount:
        0
    };
  }

  recordMovementProfilerCounter(
    context,
    "localNavigationWallClearanceCalls"
  );

  const result =
    resolveWallPathClearance({
      startX:
        critter.x,
      startY:
        critter.y,
      rotation,
      distance,
      wallSegments:
        Array.isArray(
          wallSegments
        )
          ? wallSegments
          : context?.wallSegments,
      profiler:
        context?.speciesProfiler
    });

  return {
    distancePx:
      result.distancePx,
    probeCount:
      result.probeCount
  };
}

function resolveBoundaryClearance({
  critter,
  context,
  configuration,
  rotation,
  distance
}) {
  if (
    configuration?.boundaryMode !==
      MOVEMENT_BOUNDARY_MODES.CLAMP ||
    configuration?.boundaryAvoidance?.enabled !==
      true ||
    configuration?.boundaryAvoidance?.radiusPx <=
      0
  ) {
    return {
      distancePx:
        distance,
      probeCount:
        0
    };
  }

  const rectangle =
    normaliseSceneRectangle(
      context?.sceneRect
    );

  const directionX =
    Math.cos(
      rotation
    );

  const directionY =
    Math.sin(
      rotation
    );

  let clearance =
    distance;

  if (
    directionX >
      NAVIGATION_EPSILON
  ) {
    clearance =
      Math.min(
        clearance,
        (
          rectangle.right -
          critter.x
        ) /
          directionX
      );
  } else if (
    directionX <
      -NAVIGATION_EPSILON
  ) {
    clearance =
      Math.min(
        clearance,
        (
          rectangle.left -
          critter.x
        ) /
          directionX
      );
  }

  if (
    directionY >
      NAVIGATION_EPSILON
  ) {
    clearance =
      Math.min(
        clearance,
        (
          rectangle.bottom -
          critter.y
        ) /
          directionY
      );
  } else if (
    directionY <
      -NAVIGATION_EPSILON
  ) {
    clearance =
      Math.min(
        clearance,
        (
          rectangle.top -
          critter.y
        ) /
          directionY
      );
  }

  return {
    distancePx:
      clamp(
        clearance,
        0,
        distance
      ),
    probeCount:
      1
  };
}

function resolveRegionClearance({
  critter,
  context,
  configuration,
  rotation,
  distance
}) {
  if (
    context?.regionRestrictionActive !==
      true ||
    typeof context?.isMovementPointAllowed !==
      "function" ||
    configuration?.localNavigation?.regionAvoidanceRadiusPx <=
      0
  ) {
    return {
      distancePx:
        distance,
      probeCount:
        0
    };
  }

  const directionX =
    Math.cos(
      rotation
    );

  const directionY =
    Math.sin(
      rotation
    );

  const endX =
    critter.x +
    directionX *
      distance;

  const endY =
    critter.y +
    directionY *
      distance;

  recordMovementProfilerCounter(
    context,
    "localNavigationRegionBroadPhaseChecks"
  );

  if (
    doesRegionRestrictionSegmentRequireDetailedProbing(
      context?.regionRestrictionIndex,
      critter.x,
      critter.y,
      endX,
      endY,
      hasNativeRegionMovementPredicate(context)
    ) !==
      true
  ) {
    recordMovementProfilerCounter(
      context,
      "localNavigationRegionBroadPhaseFastPaths"
    );

    return {
      distancePx:
        distance,
      probeCount:
        0
    };
  }

  recordMovementProfilerCounter(
    context,
    "localNavigationRegionDetailedProbePaths"
  );

  const predicate =
    context.isMovementPointAllowed;

  let probeCount =
    0;

  const isAllowed =
    (
      candidateDistance
    ) => {
      probeCount +=
        1;

      return predicate(
        critter.x +
          directionX *
            candidateDistance,
        critter.y +
          directionY *
            candidateDistance
      ) !==
        false;
    };

  if (!isAllowed(0)) {
    recordMovementProfilerCounter(
      context,
      "localNavigationRegionProbes",
      probeCount
    );

    return {
      distancePx:
        0,
      probeCount
    };
  }

  let lastAllowed =
    0;

  let firstBlocked =
    null;

  for (
    let step = 1;
    step <=
      REGION_PROBE_STEPS;
    step +=
      1
  ) {
    const candidateDistance =
      distance *
      step /
      REGION_PROBE_STEPS;

    if (isAllowed(candidateDistance)) {
      lastAllowed =
        candidateDistance;

      continue;
    }

    firstBlocked =
      candidateDistance;

    break;
  }

  if (
    firstBlocked ===
      null
  ) {
    recordMovementProfilerCounter(
      context,
      "localNavigationRegionProbes",
      probeCount
    );

    return {
      distancePx:
        distance,
      probeCount
    };
  }

  let low =
    lastAllowed;

  let high =
    firstBlocked;

  for (
    let step = 0;
    step <
      REGION_EDGE_REFINEMENT_STEPS;
    step +=
      1
  ) {
    const middle =
      (
        low +
        high
      ) /
      2;

    if (isAllowed(middle)) {
      low =
        middle;
    } else {
      high =
        middle;
    }
  }

  recordMovementProfilerCounter(
    context,
    "localNavigationRegionProbes",
    probeCount
  );

  return {
    distancePx:
      low,
    probeCount
  };
}

function resolveNavigationLookahead({
  configuration,
  context,
  movementDistance,
  collisionRecovery,
  ignoreWallConstraints = false
}) {
  const navigation =
    configuration?.localNavigation ??
    {};

  const wallRadius =
    ignoreWallConstraints ===
      true
      ? 0
      : collisionRecovery ===
          true
        ? Math.max(
            navigation.wallAvoidanceRadiusPx,
            navigation.minimumCollisionLookaheadPx
          )
        : navigation.wallStrength >
            0
          ? navigation.wallAvoidanceRadiusPx
          : 0;

  const boundaryRadius =
    configuration?.boundaryMode ===
      MOVEMENT_BOUNDARY_MODES.CLAMP &&
    configuration?.boundaryAvoidance?.enabled ===
      true
      ? configuration.boundaryAvoidance.radiusPx
      : 0;

  const regionRadius =
    context?.regionRestrictionActive ===
      true &&
    typeof context?.isMovementPointAllowed ===
      "function"
      ? navigation.regionStrength >
          0
        ? navigation.regionAvoidanceRadiusPx
        : 0
      : 0;

  const distancePx =
    Math.min(
      Math.max(
        Number(
          movementDistance
        ),
        wallRadius,
        boundaryRadius,
        regionRadius,
        collisionRecovery ===
          true
          ? navigation.minimumCollisionLookaheadPx
          : 0
      ),
      navigation.maximumLookaheadPx
    );

  return Object.freeze({
    distancePx,
    hasConstraint:
      wallRadius >
        0 ||
      boundaryRadius >
        0 ||
      regionRadius >
        0
  });
}

function retainLocalNavigation({
  critter,
  decision,
  durationMs
}) {
  critter.localNavigationRotation =
    decision.rotation;

  critter.localNavigationRemainingMs =
    Math.max(
      Number(
        durationMs
      ),
      0
    );

  critter.localNavigationReason =
    decision.reason;
}

function updateRetainedNavigationTime(
  critter,
  deltaMS
) {
  const remaining =
    Number(
      critter?.localNavigationRemainingMs
    );

  if (
    !Number.isFinite(
      remaining
    ) ||
    remaining <=
      0
  ) {
    clearLocalNavigationState(
      critter
    );

    return;
  }

  critter.localNavigationRemainingMs =
    Math.max(
      0,
      remaining -
        deltaMS
    );

  if (
    critter.localNavigationRemainingMs <=
      0
  ) {
    clearLocalNavigationState(
      critter
    );
  }
}

function clearExpiredLocalNavigation(
  critter,
  deltaMS
) {
  updateRetainedNavigationTime(
    critter,
    Number.isFinite(
      deltaMS
    )
      ? Math.max(
          deltaMS,
          0
        )
      : 0
  );
}

function resolveRepeatedCollisionCount({
  critter,
  collisionResult
}) {
  const primaryWallId =
    collisionResult?.wallId ??
    null;

  const secondaryWallId =
    collisionResult?.secondaryWallId ??
    null;

  const collisionKey =
    [
      primaryWallId,
      secondaryWallId
    ]
      .filter(
        Boolean
      )
      .sort()
      .join("|");

  const previousKey =
    critter.localNavigationCollisionKey ??
    null;

  const previousCount =
    Number.isInteger(
      critter.localNavigationCollisionCount
    )
      ? critter.localNavigationCollisionCount
      : 0;

  const count =
    collisionKey &&
    collisionKey ===
      previousKey
      ? previousCount +
        1
      : 0;

  critter.localNavigationCollisionKey =
    collisionKey ||
    null;

  critter.localNavigationCollisionCount =
    count;

  return count;
}

function resolveDecisionReason({
  requestedReason,
  directProbe
}) {
  if (
    requestedReason !==
      "avoidance"
  ) {
    return requestedReason;
  }

  const reasons =
    [];

  if (directProbe.wallLimited) {
    reasons.push(
      "wall"
    );
  }

  if (directProbe.boundaryLimited) {
    reasons.push(
      "boundary"
    );
  }

  if (directProbe.regionLimited) {
    reasons.push(
      "region"
    );
  }

  return reasons.length >
    0
    ? `${reasons.join("+")}-avoidance`
    : "local-avoidance";
}

function resolveDecisionStrength({
  configuration,
  probe
}) {
  const navigation =
    configuration?.localNavigation ??
    {};

  const strengths =
    [];

  if (probe?.wallLimited === true) {
    strengths.push(
      Number(
        navigation.wallStrength
      )
    );
  }

  if (probe?.boundaryLimited === true) {
    strengths.push(
      Number(
        navigation.boundaryStrength
      )
    );
  }

  if (probe?.regionLimited === true) {
    strengths.push(
      Number(
        navigation.regionStrength
      )
    );
  }

  return clamp(
    strengths.length >
      0
      ? Math.max(
          ...strengths
        )
      : 1,
    0,
    1
  );
}

function createInactiveDecision(
  desiredRotation
) {
  return Object.freeze({
    active:
      false,
    retained:
      false,
    emergency:
      false,
    rotation:
      normaliseRotation(
        desiredRotation
      ),
    desiredRotation:
      normaliseRotation(
        desiredRotation
      ),
    reason:
      null,
    clearancePx:
      null,
    lookaheadDistancePx:
      null,
    wallLimited:
      false,
    boundaryLimited:
      false,
    regionLimited:
      false,
    strength:
      0,
    candidateCount:
      0,
    probeCount:
      0
  });
}

function setLastLocalNavigation(
  critter,
  decision
) {
  if (
    critter &&
    typeof critter ===
      "object"
  ) {
    critter.lastLocalNavigation =
      decision;
  }
}

function isWallNavigationReason(
  reason
) {
  return typeof reason ===
    "string" &&
    reason
      .toLowerCase()
      .includes(
        "wall"
      );
}

function isIntentionalWallNavigation(
  context
) {
  const mode =
    typeof context?.localNavigationMode ===
      "string"
      ? context.localNavigationMode
          .trim()
          .toLowerCase()
      : "";

  return mode ===
    MOVEMENT_LOCAL_NAVIGATION_MODES.WALL_FOLLOW ||
    mode ===
      MOVEMENT_LOCAL_NAVIGATION_MODES.INTENTIONAL_WALL_CONTACT;
}

function signedRotationDifference(
  fromRotation,
  toRotation
) {
  return normaliseRotation(
    toRotation -
    fromRotation
  );
}

function clamp(
  value,
  minimum,
  maximum
) {
  const numericValue =
    Number(
      value
    );

  return Math.min(
    maximum,
    Math.max(
      minimum,
      Number.isFinite(
        numericValue
      )
        ? numericValue
        : minimum
    )
  );
}

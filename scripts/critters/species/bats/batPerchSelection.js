// Purpose: Choose legal wall perches with local spacing and collision attachments.

import {
  resolveBatWallSegments,
  isRealBatBlockingWallSegment,
  chooseWeightedWallSegment
} from "./batWallSegments.js";

import {
  resolveBatRoostCandidatePool,
  resolveBatRoostRegionTag,
  wallTargetTouchesRegionTag
} from "./batRoostRegions.js";

import {
  BAT_PERCH_TARGET_SELECTION_ATTEMPTS,
  BAT_PERCH_LOCAL_SPACING_PX
} from "./batBehaviourConstants.js";

import {
  resolveNonNegativeNumber,
  clamp
} from "./batBehaviourValues.js";

import {
  normaliseFiniteNumberOrNull
} from "./batValueUtils.js";

import {
  collectRuntimeCritters
} from "./batPredation.js";

import {
  isBatRouteTarget
} from "./batRouteTargets.js";

export function chooseWallPerchTarget({
  critter,
  preset,
  context = null,
  sceneRect,
  wallSegments,
  previousWallId = null,
  requireRoostRegion = false
}) {
  const candidates =
    resolveBatWallSegments(
      createBatWallSegmentContext(
        context,
        wallSegments
      ),
      null
    ).filter(
      isRealBatBlockingWallSegment
    );

  if (
    candidates.length ===
      0
  ) {
    return null;
  }

  const preferredCandidates =
    previousWallId
      ? candidates.filter(
          (segment) =>
            segment.wallId !==
            previousWallId
        )
      : candidates;

  const rolePreferredCandidates =
    resolveBatRoostCandidatePool({
      critter,
      preset,
      context,
      candidates:
        preferredCandidates.length > 0
          ? preferredCandidates
          : candidates,
      requireRoostRegion
    });

  return chooseLocallySpacedBatPerchTarget({
    critter,
    preset,
    context,
    candidates:
      rolePreferredCandidates
  });
}

function createBatWallSegmentContext(
  context,
  wallSegments
) {
  return {
    ...(
      context &&
      typeof context ===
        "object"
        ? context
        : {}
    ),
    wallSegments
  };
}

function chooseLocallySpacedBatPerchTarget({
  critter,
  preset,
  context,
  candidates
}) {
  const occupiedPoints =
    collectOccupiedBatPerchPoints({
      critter,
      context
    });

  const spacingPx =
    resolveBatPerchLocalSpacingPx(
      preset
    );

  let bestTarget =
    null;

  let bestCrowding =
    null;

  for (
    let attempt = 0;
    attempt <
      BAT_PERCH_TARGET_SELECTION_ATTEMPTS;
    attempt += 1
  ) {
    const selectedSegment =
      chooseWeightedWallSegment(
        critter.random,
        candidates
      );

    const target =
      createBatPerchTargetFromWallSegment({
        segment:
          selectedSegment,
        critter,
        preset,
        context
      });

    if (!target) {
      continue;
    }

    const crowding =
      measureBatPerchCrowding({
        target,
        occupiedPoints,
        spacingPx
      });

    if (
      crowding.nearbyCount <=
        0
    ) {
      return target;
    }

    if (
      !bestTarget ||
      compareBatPerchCrowding(
        crowding,
        bestCrowding
      ) <
        0
    ) {
      bestTarget =
        target;
      bestCrowding =
        crowding;
    }
  }

  return bestTarget;
}

function createBatPerchTargetFromWallSegment({
  segment,
  critter,
  preset,
  context
}) {
  if (!segment) {
    return null;
  }

  const padding =
    Math.min(
      segment.length /
        2,
      resolveNonNegativeNumber(
        preset.perchWallEndpointPaddingPx,
        24
      )
    );

  const usableLength =
    Math.max(
      0,
      segment.length -
        padding *
          2
    );

  const alongDistance =
    padding +
    usableLength *
      clamp(
        critter.random(),
        0,
        0.999999999
      );

  const side =
    critter.random() <
      0.5
      ? -1
      : 1;

  const offsetPx =
    resolveNonNegativeNumber(
      preset.perchWallOffsetPx,
      6
    );

  const wallX =
    segment.x1 +
    segment.tangentX *
      alongDistance;

  const wallY =
    segment.y1 +
    segment.tangentY *
      alongDistance;

  const x =
    wallX +
    segment.normalX *
      side *
      offsetPx;

  const y =
    wallY +
    segment.normalY *
      side *
      offsetPx;

  const roostRegionTag =
    resolveBatRoostRegionTag(
      preset
    );

  const roostRegion =
    Boolean(
      roostRegionTag &&
      wallTargetTouchesRegionTag({
        target:
          {
            x,
            y,
            wallX,
            wallY
          },
        context,
        tag:
          roostRegionTag
      })
    );

  return Object.freeze({
    kind:
      "wall",
    wallId:
      segment.wallId,
    sceneBoundary:
      segment.sceneBoundary ===
      true,
    syntheticBoundary:
      segment.syntheticBoundary ===
      true,
    x,
    y,
    wallX,
    wallY,
    tangentX:
      segment.tangentX,
    tangentY:
      segment.tangentY,
    normalX:
      segment.normalX *
      side,
    normalY:
      segment.normalY *
      side,
    wallCritterRoleIds:
      segment.wallCritterRoleIds,
    critterRoleIds:
      segment.critterRoleIds,
    roostRegion,
    roostRegionTag:
      roostRegion
        ? roostRegionTag
        : null,
    perchRotation:
      Math.atan2(
        segment.normalY *
          side,
        segment.normalX *
          side
      )
  });
}

export function createBatPerchTargetFromWallCollision({
  movementResult,
  preset,
  context
}) {
  const segment =
    movementResult?.wallSegment;

  if (
    !segment ||
    typeof segment !==
      "object"
  ) {
    return null;
  }

  const wallX =
    normaliseFiniteNumberOrNull(
      movementResult.collisionX
    );

  const wallY =
    normaliseFiniteNumberOrNull(
      movementResult.collisionY
    );

  const normalX =
    normaliseFiniteNumberOrNull(
      movementResult.normalX
    );

  const normalY =
    normaliseFiniteNumberOrNull(
      movementResult.normalY
    );

  if (
    wallX ===
      null ||
    wallY ===
      null ||
    normalX ===
      null ||
    normalY ===
      null
  ) {
    return null;
  }

  const offsetPx =
    resolveNonNegativeNumber(
      preset.perchWallOffsetPx,
      6
    );

  const x =
    wallX +
    normalX *
      offsetPx;

  const y =
    wallY +
    normalY *
      offsetPx;

  const roostRegionTag =
    resolveBatRoostRegionTag(
      preset
    );

  const roostRegion =
    Boolean(
      roostRegionTag &&
      wallTargetTouchesRegionTag({
        target:
          {
            x,
            y,
            wallX,
            wallY
          },
        context,
        tag:
          roostRegionTag
      })
    );

  return Object.freeze({
    kind:
      "wall",
    wallId:
      segment.wallId,
    x,
    y,
    wallX,
    wallY,
    tangentX:
      segment.tangentX,
    tangentY:
      segment.tangentY,
    normalX,
    normalY,
    wallCritterRoleIds:
      segment.wallCritterRoleIds,
    critterRoleIds:
      segment.critterRoleIds,
    roostRegion,
    roostRegionTag:
      roostRegion
        ? roostRegionTag
        : null,
    blockedByWall:
      true,
    perchRotation:
      Math.atan2(
        normalY,
        normalX
      )
  });
}

function collectOccupiedBatPerchPoints({
  critter,
  context
}) {
  const occupiedPoints =
    [];

  for (
    const candidate of
    collectRuntimeCritters(
      context ?? {}
    )
  ) {
    if (
      !candidate ||
      candidate ===
        critter ||
      candidate.typeId !==
        "bat"
    ) {
      continue;
    }

    const point =
      normaliseBatPerchPoint(
        candidate.batPerchTarget
      ) ??
      normaliseBatPerchPoint(
        candidate.batGlideTarget?.kind ===
          "wall"
          ? candidate.batGlideTarget
          : null
      ) ??
      normaliseBatPerchPoint(
        isBatRouteTarget(
          candidate.batGlideTarget
        ) &&
        candidate.batGlideTarget.destination?.kind ===
          "wall"
          ? candidate.batGlideTarget.destination
          : null
      );

    if (point) {
      occupiedPoints.push(
        point
      );
    }
  }

  return Object.freeze(
    occupiedPoints
  );
}

function normaliseBatPerchPoint(
  target
) {
  if (
    !target ||
    typeof target !==
      "object"
  ) {
    return null;
  }

  const x =
    normaliseFiniteNumberOrNull(
      target.x ??
      target.wallX
    );

  const y =
    normaliseFiniteNumberOrNull(
      target.y ??
      target.wallY
    );

  if (
    x ===
      null ||
    y ===
      null
  ) {
    return null;
  }

  return Object.freeze({
    x,
    y
  });
}

function measureBatPerchCrowding({
  target,
  occupiedPoints,
  spacingPx
}) {
  const spacingSquared =
    Math.max(
      0,
      spacingPx *
        spacingPx
    );

  let nearbyCount =
    0;

  let nearestDistanceSquared =
    Number.POSITIVE_INFINITY;

  for (
    const point of
    occupiedPoints
  ) {
    const distanceSquared =
      (
        target.x -
        point.x
      ) *
      (
        target.x -
        point.x
      ) +
      (
        target.y -
        point.y
      ) *
      (
        target.y -
        point.y
      );

    if (
      distanceSquared <
      nearestDistanceSquared
    ) {
      nearestDistanceSquared =
        distanceSquared;
    }

    if (
      distanceSquared <=
      spacingSquared
    ) {
      nearbyCount +=
        1;
    }
  }

  return Object.freeze({
    nearbyCount,
    nearestDistanceSquared
  });
}

function compareBatPerchCrowding(
  first,
  second
) {
  if (!second) {
    return -1;
  }

  if (
    first.nearbyCount !==
    second.nearbyCount
  ) {
    return first.nearbyCount -
      second.nearbyCount;
  }

  return second.nearestDistanceSquared -
    first.nearestDistanceSquared;
}

function resolveBatPerchLocalSpacingPx(
  preset
) {
  const configuredSpacing =
    Number(
      preset?.perchLocalSpacingPx ??
      preset?.perchSpacingPx
    );

  if (
    Number.isFinite(
      configuredSpacing
    ) &&
    configuredSpacing >=
      0
  ) {
    return configuredSpacing;
  }

  return BAT_PERCH_LOCAL_SPACING_PX;
}

export function resolveBatSleepRoostTarget({
  critter,
  preset,
  context,
  sceneRect,
  wallSegments,
  allowFallback = true
}) {
  const roostTarget =
    chooseWallPerchTarget({
      critter,
      preset,
      context,
      sceneRect,
      wallSegments,
      requireRoostRegion:
        true
    });

  if (
    roostTarget &&
    roostTarget.roostRegion ===
      true
  ) {
    return roostTarget;
  }

  if (
    allowFallback !==
      true
  ) {
    return null;
  }

  return chooseWallPerchTarget({
    critter,
    preset,
    context,
    sceneRect,
    wallSegments
  });
}

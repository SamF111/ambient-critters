// scripts/simulation/movement/movementRegionAvoidance.js

const FULL_ROTATION =
  Math.PI * 2;

const REGION_AVOIDANCE_EPSILON =
  0.000001;

const DEFAULT_REGION_AVOIDANCE_ANGLE_OFFSETS =
  Object.freeze([
    -Math.PI / 6,
    Math.PI / 6,
    -Math.PI / 3,
    Math.PI / 3,
    -Math.PI / 2,
    Math.PI / 2,
    -2 * Math.PI / 3,
    2 * Math.PI / 3,
    Math.PI
  ]);

const DEFAULT_REGION_AVOIDANCE_DISTANCE_FACTORS =
  Object.freeze([
    1,
    0.66,
    0.33
  ]);

/**
 * Resolve a lightweight steering target away from an allowed Region edge.
 *
 * The helper only asks the caller's authoritative point predicate. It does not
 * inspect or cache Region geometry, so edited holes and Foundry's Region
 * containment rules stay authoritative.
 *
 * @param {object} options - Avoidance inputs.
 * @param {object} options.critter - Mutable critter-like position/heading.
 * @param {Function} options.isPointAllowed - Region movement predicate.
 * @param {number} options.radius - Forward probe radius in pixels.
 * @param {number} [options.movementDistance=0] - Current frame movement distance.
 * @returns {Readonly<object>|null} Avoidance target, or null when inactive.
 */
export function resolveRegionBoundaryAvoidance({
  critter,
  isPointAllowed,
  radius,
  movementDistance = 0
}) {
  const position =
    normaliseCritterPosition(
      critter
    );

  const avoidanceRadius =
    Number(
      radius
    );

  if (
    !position ||
    typeof isPointAllowed !==
      "function" ||
    !Number.isFinite(
      avoidanceRadius
    ) ||
    avoidanceRadius <=
      0
  ) {
    return null;
  }

  const probeState =
    createProbeState(
      isPointAllowed
    );

  if (
    isAllowedAtDistance({
      position,
      rotation:
        position.rotation,
      distance:
        avoidanceRadius,
      probeState
    })
  ) {
    return null;
  }

  if (
    !probeAllowedPoint(
      probeState,
      position.x,
      position.y
    )
  ) {
    return null;
  }

  const safeMovementDistance =
    Math.max(
      Number.isFinite(
        Number(
          movementDistance
        )
      )
        ? Number(
            movementDistance
          )
        : 0,
      0
    );

  const immediateAllowed =
    safeMovementDistance <=
      REGION_AVOIDANCE_EPSILON ||
    isAllowedAtDistance({
      position,
      rotation:
        position.rotation,
      distance:
        safeMovementDistance,
      probeState
    });

  const target =
    resolveBestAllowedRegionHeading({
      position,
      radius:
        avoidanceRadius,
      movementDistance:
        safeMovementDistance,
      probeState
    });

  if (!target) {
    return null;
  }

  const firstBlockedDistancePx =
    resolveFirstBlockedDistance({
      position,
      radius:
        avoidanceRadius,
      movementDistance:
        safeMovementDistance,
      probeState
    });

  const proximity =
    clamp(
      1 -
        firstBlockedDistancePx /
          avoidanceRadius,
      0,
      1
    );

  return Object.freeze({
    targetRotation:
      target.rotation,
    influence:
      clamp(
        0.35 +
          proximity *
            0.65,
        0,
        1
      ),
    emergency:
      !immediateAllowed,
    immediateTargetAllowed:
      target.immediateAllowed,
    nearestBlockedDistancePx:
      firstBlockedDistancePx,
    allowedDistancePx:
      target.allowedDistance,
    probeCount:
      probeState.probeCount
  });
}

function resolveBestAllowedRegionHeading({
  position,
  radius,
  movementDistance,
  probeState
}) {
  let bestTarget =
    null;

  for (const offset of DEFAULT_REGION_AVOIDANCE_ANGLE_OFFSETS) {
    const rotation =
      normaliseRotation(
        position.rotation +
          offset
      );

    const allowedDistance =
      resolveAllowedDistanceAtRotation({
        position,
        rotation,
        radius,
        probeState
      });

    if (
      allowedDistance <=
        0
    ) {
      continue;
    }

    const immediateAllowed =
      movementDistance <=
        REGION_AVOIDANCE_EPSILON ||
      isAllowedAtDistance({
        position,
        rotation,
        distance:
          movementDistance,
        probeState
      });

    const score =
      allowedDistance /
        radius *
        2 +
      (
        immediateAllowed
          ? 0.75
          : 0
      ) -
      Math.abs(
        normaliseRotation(
          offset
        )
      ) /
        Math.PI *
        0.75;

    if (
      !bestTarget ||
      score >
        bestTarget.score
    ) {
      bestTarget =
        {
          rotation,
          offset,
          score,
          allowedDistance,
          immediateAllowed
        };
    }
  }

  return bestTarget
    ? Object.freeze(
        bestTarget
      )
    : null;
}

function resolveAllowedDistanceAtRotation({
  position,
  rotation,
  radius,
  probeState
}) {
  for (const factor of DEFAULT_REGION_AVOIDANCE_DISTANCE_FACTORS) {
    const distance =
      radius *
      factor;

    if (
      isAllowedAtDistance({
        position,
        rotation,
        distance,
        probeState
      })
    ) {
      return distance;
    }
  }

  return 0;
}

function resolveFirstBlockedDistance({
  position,
  radius,
  movementDistance,
  probeState
}) {
  const distances =
    [
      movementDistance,
      radius * 0.25,
      radius * 0.5,
      radius
    ]
      .filter(
        (
          value
        ) =>
          Number.isFinite(
            value
          ) &&
          value >
            REGION_AVOIDANCE_EPSILON
      )
      .sort(
        (
          left,
          right
        ) =>
          left -
          right
      );

  for (const distance of distances) {
    if (
      !isAllowedAtDistance({
        position,
        rotation:
          position.rotation,
        distance,
        probeState
      })
    ) {
      return distance;
    }
  }

  return radius;
}

function isAllowedAtDistance({
  position,
  rotation,
  distance,
  probeState
}) {
  const x =
    position.x +
    Math.cos(
      rotation
    ) *
      distance;

  const y =
    position.y +
    Math.sin(
      rotation
    ) *
      distance;

  return probeAllowedPoint(
    probeState,
    x,
    y
  );
}

function createProbeState(
  isPointAllowed
) {
  return {
    isPointAllowed,
    probeCount:
      0
  };
}

function probeAllowedPoint(
  probeState,
  x,
  y
) {
  probeState.probeCount +=
    1;

  return probeState.isPointAllowed(
    x,
    y
  ) !==
    false;
}

function normaliseCritterPosition(
  critter
) {
  const x =
    Number(
      critter?.x
    );

  const y =
    Number(
      critter?.y
    );

  const rotation =
    normaliseRotation(
      Number(
        critter?.rotation
      )
    );

  if (
    !Number.isFinite(
      x
    ) ||
    !Number.isFinite(
      y
    ) ||
    !Number.isFinite(
      rotation
    )
  ) {
    return null;
  }

  return Object.freeze({
    x,
    y,
    rotation
  });
}

function normaliseRotation(
  rotation
) {
  if (
    !Number.isFinite(
      rotation
    )
  ) {
    return 0;
  }

  return (
    (
      (
        rotation +
        Math.PI
      ) %
        FULL_ROTATION +
      FULL_ROTATION
    ) %
      FULL_ROTATION
  ) -
    Math.PI;
}

function clamp(
  value,
  minimum,
  maximum
) {
  return Math.min(
    maximum,
    Math.max(
      minimum,
      value
    )
  );
}

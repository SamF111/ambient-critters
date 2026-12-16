// scripts/simulation/movement/movementBoundary.js

import {
  MODULE_ID
} from "../../module/moduleConstants.js";

import {
  MOVEMENT_BOUNDARY_MODES,
  resolveCritterTurnRate
} from "./movementConfiguration.js";

const FULL_ROTATION =
  Math.PI * 2;

const BOUNDARY_EPSILON =
  0.000001;

export function applyBoundaryBehaviourToMovement({
  movement,
  boundaryMode,
  rectangle
}) {
  const candidate = {
    x:
      movement.x,

    y:
      movement.y
  };

  applyBoundaryBehaviour(
    candidate,
    boundaryMode,
    rectangle
  );

  return Object.freeze({
    ...movement,

    boundaryAvoided:
      movement.boundaryAvoided ===
      true,

    x:
      candidate.x,

    y:
      candidate.y,

    finalX:
      candidate.x,

    finalY:
      candidate.y
  });
}

export function resolveBoundaryAvoidance({
  critter,
  configuration,
  rectangle,
  rotation
}) {
  if (
    configuration.boundaryMode !==
      MOVEMENT_BOUNDARY_MODES.CLAMP
  ) {
    return createInactiveBoundaryAvoidance();
  }

  const boundaryAvoidance =
    configuration.boundaryAvoidance;

  if (
    boundaryAvoidance.enabled !==
      true ||
    boundaryAvoidance.radiusPx <=
      0
  ) {
    return createInactiveBoundaryAvoidance();
  }

  const bounds =
    normaliseSceneRectangle(
      rectangle
    );

  const radiusPx =
    Math.min(
      boundaryAvoidance.radiusPx,
      bounds.width / 2,
      bounds.height / 2
    );

  if (
    !Number.isFinite(
      radiusPx
    ) ||
    radiusPx <=
      0
  ) {
    return createInactiveBoundaryAvoidance();
  }

  const leftWeight =
    calculateBoundaryAvoidanceWeight(
      critter.x - bounds.left,
      radiusPx
    );

  const rightWeight =
    calculateBoundaryAvoidanceWeight(
      bounds.right - critter.x,
      radiusPx
    );

  const topWeight =
    calculateBoundaryAvoidanceWeight(
      critter.y - bounds.top,
      radiusPx
    );

  const bottomWeight =
    calculateBoundaryAvoidanceWeight(
      bounds.bottom - critter.y,
      radiusPx
    );

  const inwardX =
    leftWeight - rightWeight;

  const inwardY =
    topWeight - bottomWeight;

  const proximity =
    Math.max(
      leftWeight,
      rightWeight,
      topWeight,
      bottomWeight
    );

  if (
    proximity <=
      0 ||
    Math.hypot(
      inwardX,
      inwardY
    ) <=
      BOUNDARY_EPSILON
  ) {
    return createInactiveBoundaryAvoidance();
  }

  const inward =
    normaliseVectorComponents(
      inwardX,
      inwardY
    );

  const headingX =
    Math.cos(
      rotation
    );

  const headingY =
    Math.sin(
      rotation
    );

  const inwardAlignment =
    dotProduct(
      headingX,
      headingY,
      inward.x,
      inward.y
    );

  if (
    inwardAlignment >=
      boundaryAvoidance.minimumInwardAlignment
  ) {
    return createInactiveBoundaryAvoidance();
  }

  return Object.freeze({
    active:
      true,
    targetRotation:
      normaliseRotation(
        Math.atan2(
          inward.y,
          inward.x
        )
      ),
    rotationBlend:
      clamp(
        boundaryAvoidance.strength *
          (
            0.45 +
            proximity *
              0.55
          ),
        0,
        1
      ),
    proximity,
    inwardAlignment,
    inwardX:
      inward.x,
    inwardY:
      inward.y
  });
}

export function applyBoundaryAvoidanceSteering({
  critter,
  configuration,
  targetRotation
}) {
  if (
    !Number.isFinite(
      targetRotation
    )
  ) {
    return;
  }

  const difference =
    signedRotationDifference(
      critter.rotation,
      targetRotation
    );

  const direction =
    difference >=
      0
      ? 1
      : -1;

  critter.steeringRate =
    resolveCritterTurnRate(
      critter
    ) *
    direction *
    Math.max(
      1,
      configuration.boundaryAvoidance.strength *
        2
    );

  critter.steeringRemainingMs =
    clamp(
      configuration.boundaryAvoidance.durationMs,
      120,
      1200
    );
}

export function wrapCritterToScene(
  critter,
  sceneRect
) {
  validateCritterPosition(
    critter
  );

  const rectangle =
    normaliseSceneRectangle(
      sceneRect
    );

  critter.x =
    wrapValue(
      critter.x,
      rectangle.left,
      rectangle.right
    );

  critter.y =
    wrapValue(
      critter.y,
      rectangle.top,
      rectangle.bottom
    );
}

export function clampCritterToScene(
  critter,
  sceneRect
) {
  validateCritterPosition(
    critter
  );

  const rectangle =
    normaliseSceneRectangle(
      sceneRect
    );

  critter.x =
    clamp(
      critter.x,
      rectangle.left,
      rectangle.right
    );

  critter.y =
    clamp(
      critter.y,
      rectangle.top,
      rectangle.bottom
    );
}

export function normaliseSceneRectangle(
  sceneRect
) {
  if (
    !sceneRect ||
    typeof sceneRect !==
      "object"
  ) {
    throw new TypeError(
      `${MODULE_ID} | A valid Scene rectangle is required.`
    );
  }

  const left =
    Number(
      sceneRect.left ??
      sceneRect.x
    );

  const top =
    Number(
      sceneRect.top ??
      sceneRect.y
    );

  const right =
    Number(
      sceneRect.right ??
      (
        left +
        Number(
          sceneRect.width
        )
      )
    );

  const bottom =
    Number(
      sceneRect.bottom ??
      (
        top +
        Number(
          sceneRect.height
        )
      )
    );

  if (
    !Number.isFinite(
      left
    ) ||
    !Number.isFinite(
      top
    ) ||
    !Number.isFinite(
      right
    ) ||
    !Number.isFinite(
      bottom
    ) ||
    right <=
      left ||
    bottom <=
      top
  ) {
    throw new TypeError(
      `${MODULE_ID} | A valid Scene rectangle is required.`
    );
  }

  return {
    left,
    top,
    right,
    bottom,
    x:
      left,
    y:
      top,
    width:
      right -
      left,
    height:
      bottom -
      top
  };
}

export function interpolateRotation(
  from,
  to,
  amount
) {
  return normaliseRotation(
    from +
      signedRotationDifference(
        from,
        to
      ) *
      clamp(
        amount,
        0,
        1
      )
  );
}

function applyBoundaryBehaviour(
  critter,
  boundaryMode,
  sceneRect
) {
  switch (boundaryMode) {
    case MOVEMENT_BOUNDARY_MODES.CLAMP:
      clampCritterToScene(
        critter,
        sceneRect
      );
      break;

    case MOVEMENT_BOUNDARY_MODES.WRAP:
      wrapCritterToScene(
        critter,
        sceneRect
      );
      break;

    default:
      throw new Error(
        `${MODULE_ID} | Unsupported movement boundary mode: ${String(boundaryMode)}`
      );
  }
}

function createInactiveBoundaryAvoidance() {
  return Object.freeze({
    active:
      false,
    targetRotation:
      null,
    rotationBlend:
      0,
    proximity:
      0,
    inwardAlignment:
      null,
    inwardX:
      0,
    inwardY:
      0
  });
}

function calculateBoundaryAvoidanceWeight(
  distanceFromEdge,
  radiusPx
) {
  if (
    !Number.isFinite(
      distanceFromEdge
    )
  ) {
    return 0;
  }

  return clamp(
    (
      radiusPx -
      Math.max(
        distanceFromEdge,
        0
      )
    ) /
      radiusPx,
    0,
    1
  );
}

function validateCritterPosition(
  critter
) {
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

function wrapValue(
  value,
  minimum,
  maximum
) {
  const range =
    maximum -
    minimum;

  if (
    !Number.isFinite(
      range
    ) ||
    range <=
      0
  ) {
    return minimum;
  }

  return (
    (
      (
        value -
        minimum
      ) %
        range +
      range
    ) %
      range
  ) +
    minimum;
}

function normaliseVectorComponents(
  x,
  y
) {
  const length =
    Math.hypot(
      x,
      y
    );

  if (
    !Number.isFinite(
      length
    ) ||
    length <=
      BOUNDARY_EPSILON
  ) {
    return {
      x:
        1,

      y:
        0
    };
  }

  return {
    x:
      x /
      length,

    y:
      y /
      length
  };
}

function dotProduct(
  ax,
  ay,
  bx,
  by
) {
  return (
    ax *
    bx
  ) +
  (
    ay *
    by
  );
}

function signedRotationDifference(
  from,
  to
) {
  return normaliseRotation(
    to -
      from
  );
}

export function normaliseRotation(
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

// scripts/critters/species/cockroaches/cockroachCrowdingEnvironment.js
// Purpose: Crowding detection, local neighbour geometry, and short separation bursts.

import {areInteractionFloorsCompatible} from "../../../spatial/levelAwareness.js";

import {
  clamp,
  getBooleanConfigurationValue,
  getNonNegativeConfigurationNumber,
  getPositiveConfigurationNumber,
  normaliseNonNegativeNumber,
  normaliseNumericRange,
  normaliseOptionalString,
  normaliseRotation
} from "./cockroachUtilities.js";

import {
  COCKROACH_CONFIG
} from "./cockroachDefinition.js";

/**
 * Create a crowding influence by scanning nearby local cockroach states.
 *
 * The scan uses only the existing runtime.critters plain state array. It does
 * not query Foundry documents, canvas tokens, or PIXI display objects.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @param {object} updateContext - Normalised behaviour context.
 * @returns {Readonly<object>} Crowding influence snapshot.
 */
export function createCockroachCrowdingInfluence(
  critter,
  updateContext
) {
  const enabled =
    getBooleanConfigurationValue(
      updateContext.preset,
      "crowdingEnabled",
      COCKROACH_CONFIG.crowdingEnabled ??
        true
    );

  const radiusPx =
    getPositiveConfigurationNumber(
      updateContext.preset,
      "crowdingRadiusPx",
      COCKROACH_CONFIG.crowdingRadiusPx ??
        90
    );

  const threshold =
    Math.max(
      1,
      Math.round(
        getPositiveConfigurationNumber(
          updateContext.preset,
          "crowdingThreshold",
          COCKROACH_CONFIG.crowdingThreshold ??
            3
        )
      )
    );

  const rememberedRemainingMs =
    normaliseNonNegativeNumber(
      critter.cockroachCrowdingBurstRemainingMs,
      0
    );

  if (
    enabled !==
      true
  ) {
    return createEmptyCrowdingInfluence({
      enabled,
      radiusPx,
      threshold,
      reason:
        "disabled"
    });
  }

  const nearbyCockroaches =
    findNearbyCockroaches({
      critter,
      runtime:
        updateContext.runtime,
      radiusPx
    });

  const count =
    nearbyCockroaches.length;

  const centre =
    calculateAverageCockroachPosition(
      nearbyCockroaches
    );

  const currentlyCrowded =
    count >=
    threshold;

  if (
    !currentlyCrowded &&
    rememberedRemainingMs <=
      0
  ) {
    return createEmptyCrowdingInfluence({
      enabled,
      radiusPx,
      threshold,
      count,
      centre,
      reason:
        "below-threshold"
    });
  }

  const direction =
    currentlyCrowded &&
    centre
      ? Math.atan2(
          critter.y -
            centre.y,
          critter.x -
            centre.x
        )
      : normaliseRotation(
          critter.cockroachCrowdingDirection
        );

  const score =
    currentlyCrowded
      ? clamp(
          (
            count -
            threshold +
            1
          ) /
            Math.max(
              threshold,
              1
            ),
          0,
          1,
          0
        )
      : clamp(
          rememberedRemainingMs /
            Math.max(
              getCrowdingBurstMaximumMs(
                updateContext.preset
              ),
              1
            ),
          0,
          1,
          0
        );

  return Object.freeze({
    kind:
      "crowding",

    enabled:
      true,

    active:
      true,

    currentlyCrowded,

    forceMovement:
      true,

    reason:
      currentlyCrowded
        ? "nearby-cockroaches"
        : "crowding-memory",

    count,

    threshold,

    radiusPx,

    score,

    centreX:
      centre?.x ??
      null,

    centreY:
      centre?.y ??
      null,

    direction,

    speedMultiplier:
      getPositiveConfigurationNumber(
        updateContext.preset,
        "crowdingWalkMultiplier",
        COCKROACH_CONFIG.crowdingWalkMultiplier ??
          1.25
      ),

    turnStrength:
      getNonNegativeConfigurationNumber(
        updateContext.preset,
        "crowdingTurnAwayStrength",
        COCKROACH_CONFIG.crowdingTurnAwayStrength ??
          0.7
      ),

    burstRangeMs:
      getCrowdingBurstRangeMs(
        updateContext.preset
      ),

    burstRemainingMs:
      rememberedRemainingMs
  });
}

/**
 * Create an inactive crowding influence snapshot.
 *
 * @param {object} values - Inactive values.
 * @returns {Readonly<object>} Empty crowding influence.
 */
export function createEmptyCrowdingInfluence({
  enabled = false,
  radiusPx = 0,
  threshold = 1,
  count = 0,
  centre = null,
  reason = "inactive"
} = {}) {
  return Object.freeze({
    kind:
      "crowding",

    enabled,

    active:
      false,

    currentlyCrowded:
      false,

    forceMovement:
      false,

    reason,

    count,

    threshold,

    radiusPx,

    score:
      0,

    centreX:
      centre?.x ??
      null,

    centreY:
      centre?.y ??
      null,

    direction:
      null,

    speedMultiplier:
      1,

    turnStrength:
      0,

    burstRangeMs:
      null,

    burstRemainingMs:
      0
  });
}

/**
 * Find nearby living cockroach states around one cockroach.
 *
 * @param {object} options - Search options.
 * @returns {object[]} Nearby cockroach state objects.
 */
export function findNearbyCockroaches({
  critter,
  runtime,
  radiusPx
}) {
  const critters =
    Array.isArray(
      runtime?.critters
    )
      ? runtime.critters
      : [];

  const nearby = [];

  for (const candidate of critters) {
    if (
      !isNearbyCockroachCandidate({
        candidate,
        critter,
        radiusPx
      })
    ) {
      continue;
    }

    nearby.push(
      candidate
    );
  }

  return nearby;
}

/**
 * Determine whether one critter is a nearby living cockroach candidate.
 *
 * @param {object} options - Candidate options.
 * @returns {boolean} True when the candidate is nearby and relevant.
 */
export function isNearbyCockroachCandidate({
  candidate,
  critter,
  radiusPx
}) {
  if (
    !candidate ||
    candidate ===
      critter ||
    typeof candidate !==
      "object"
  ) {
    return false;
  }

  if (
    candidate.id !==
      undefined &&
    critter.id !==
      undefined &&
    candidate.id ===
      critter.id
  ) {
    return false;
  }

  if (
    normaliseOptionalString(
      candidate.typeId
    ) !==
      "cockroach" &&
    normaliseOptionalString(
      candidate.preset?.typeId
    ) !==
      "cockroach" &&
    normaliseOptionalString(
      candidate.critterType?.typeId
    ) !==
      "cockroach"
  ) {
    return false;
  }

  if (
    candidate.deathRecord ||
    candidate.squashPending ===
      true
  ) {
    return false;
  }

  const lifecycleState =
    normaliseOptionalString(
      candidate.lifecycleState
    );

  if (
    lifecycleState &&
    lifecycleState !==
      "alive"
  ) {
    return false;
  }

  const x =
    Number(
      candidate.x
    );

  const y =
    Number(
      candidate.y
    );

  if (
    !Number.isFinite(
      x
    ) ||
    !Number.isFinite(
      y
    )
  ) {
    return false;
  }

  const distancePx =
    Math.hypot(
      x -
        critter.x,
      y -
        critter.y
    );

  return distancePx <= radiusPx && areInteractionFloorsCompatible(critter, candidate);
}

/**
 * Calculate the average position of nearby cockroaches.
 *
 * @param {object[]} cockroaches - Nearby cockroach states.
 * @returns {{x:number,y:number}|null} Average position or null.
 */
export function calculateAverageCockroachPosition(
  cockroaches
) {
  if (
    !Array.isArray(
      cockroaches
    ) ||
    cockroaches.length ===
      0
  ) {
    return null;
  }

  let totalX =
    0;

  let totalY =
    0;

  let count =
    0;

  for (const cockroach of cockroaches) {
    const x =
      Number(
        cockroach.x
      );

    const y =
      Number(
        cockroach.y
      );

    if (
      !Number.isFinite(
        x
      ) ||
      !Number.isFinite(
        y
      )
    ) {
      continue;
    }

    totalX +=
      x;

    totalY +=
      y;

    count +=
      1;
  }

  if (
    count <=
      0
  ) {
    return null;
  }

  return {
    x:
      totalX /
      count,

    y:
      totalY /
      count
  };
}

/**
 * Resolve crowding burst range.
 *
 * @param {object} preset - Active preset.
 * @returns {readonly number[]} Two-entry millisecond range.
 */
export function getCrowdingBurstRangeMs(
  preset
) {
  return normaliseNumericRange(
    preset?.crowdingBurstRangeMs,
    COCKROACH_CONFIG.crowdingBurstRangeMs ??
      [
        900,
        2200
      ],
    "crowdingBurstRangeMs"
  );
}

/**
 * Resolve the upper end of the crowding burst range.
 *
 * @param {object} preset - Active preset.
 * @returns {number} Maximum crowding burst duration.
 */
export function getCrowdingBurstMaximumMs(
  preset
) {
  const range =
    getCrowdingBurstRangeMs(
      preset
    );

  return Number(
    range[1]
  );
}

// scripts/critters/species/cockroaches/cockroachUtilities.js

import {normaliseNonNegativeNumber, normaliseOptionalString, clamp} from "../../../simulation/perception/perceptionValues.js";
export {normaliseNonNegativeNumber, normaliseOptionalString, clamp};

/**
 * Purpose
 *
 * This module owns cockroach-local data normalisation, geometry, configuration,
 * vector, range, and plain behaviour helpers. Runtime, population,
 * environment, service, and frame context adaptation lives in
 * cockroachBehaviourContext.js.
 */

import {
  MODULE_TITLE
} from "../../../module/moduleConstants.js";

import {
  COCKROACH_CONFIG
} from "./cockroachDefinition.js";

import {
  resolveStandardMovementEnvironment,
  resolveStandardVisionWallSegments,
  resolveStandardWallSegmentCandidates
} from "../../../simulation/movement/MovementResolver.js";

/**
 * Local harbourage-hiding states used by cockroach behaviour.
 *
 * These states are local visual ecology only. They do not represent death, do
 * not create lifecycle records, do not affect Foundry documents, and do not
 * broadcast any authoritative state.
 */
export const COCKROACH_HARBOURAGE_HIDE_STATES =
  Object.freeze({
    VISIBLE:
      "visible",

    FADE_OUT:
      "fade-out",

    HIDDEN:
      "hidden",

    FADE_IN:
      "fade-in"
  });

export const DEFAULT_HARBOURAGE_REEMERGE_JITTER_PX =
  8;

/**
 * Resolve the age of the most recent accepted token threat.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @param {object} updateContext - Normalised behaviour context.
 * @returns {number|null} Threat age in milliseconds or null.
 */
export function resolveRecentThreatAgeMs(
  critter,
  updateContext
) {
  const lastThreatAt =
    Number(
      critter.cockroachLastThreatAt
    );

  if (
    !Number.isFinite(
      lastThreatAt
    )
  ) {
    return null;
  }

  return Math.max(
    0,
    updateContext.currentTime -
      lastThreatAt
  );
}

/**
 * Resolve one cockroach's harbourage, if available.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @returns {{x:number,y:number,wallId:string|null}|null} Harbourage or null.
 */
export function resolveCockroachHarbourage(
  critter
) {
  if (
    critter.cockroachHasHarbourage !==
      true
  ) {
    return null;
  }

  const x =
    Number(
      critter.cockroachHarbourageX
    );

  const y =
    Number(
      critter.cockroachHarbourageY
    );

  if (
    !Number.isFinite(
      x
    ) ||
    !Number.isFinite(
      y
    )
  ) {
    return null;
  }

  return {
    x,

    y,

    wallId:
      normaliseOptionalString(
        critter.cockroachHarbourageWallId
      )
  };
}

/**
 * Calculate the direction directly away from the token's current centre.
 *
 * This is used for immediate danger where a token has already arrived close
 * enough to squash the cockroach. In that case, the clearest escape direction
 * is directly away from the token's current position, not sideways away from
 * the movement path.
 *
 * @param {object} options - Direction options.
 * @param {object} options.critter - Mutable cockroach runtime state.
 * @param {object} options.segment - Token movement segment.
 * @returns {number} Rotation in radians.
 */
export function calculateAwayFromCurrentTokenCentre({
  critter,
  segment
}) {
  const awayVector =
    normaliseVectorComponents(
      critter.x -
        segment.centerX,
      critter.y -
        segment.centerY
    );

  if (awayVector) {
    return Math.atan2(
      awayVector.y,
      awayVector.x
    );
  }

  return normaliseRotation(
    critter.rotation +
      Math.PI
  );
}

/**
 * Calculate the direction directly away from a token movement segment.
 *
 * @param {object} options - Direction options.
 * @returns {number} Rotation in radians.
 */
export function calculateAwayDirection({
  critter,
  closestPoint,
  segment
}) {
  const currentTokenVector =
    normaliseVectorComponents(
      critter.x -
        segment.centerX,
      critter.y -
        segment.centerY
    );

  const segmentVector =
    normaliseVectorComponents(
      critter.x -
        closestPoint.x,
      critter.y -
        closestPoint.y
    );

  const currentTokenWeight =
    0.75;

  const segmentWeight =
    0.25;

  let awayX =
    (
      currentTokenVector?.x ??
      0
    ) *
      currentTokenWeight +
    (
      segmentVector?.x ??
      0
    ) *
      segmentWeight;

  let awayY =
    (
      currentTokenVector?.y ??
      0
    ) *
      currentTokenWeight +
    (
      segmentVector?.y ??
      0
    ) *
      segmentWeight;

  if (
    Math.hypot(
      awayX,
      awayY
    ) <=
      0.001
  ) {
    awayX =
      segmentVector?.x ??
      currentTokenVector?.x ??
      0;

    awayY =
      segmentVector?.y ??
      currentTokenVector?.y ??
      0;
  }

  if (
    Math.hypot(
      awayX,
      awayY
    ) <=
      0.001
  ) {
    return normaliseRotation(
      critter.rotation +
        Math.PI
    );
  }

  return Math.atan2(
    awayY,
    awayX
  );
}

/**
 * Determine whether a close-passing movement segment should scare a cockroach.
 *
 * This makes snap or side-on movement more reliable. The segment still has to
 * pass close to the cockroach, and the alignment must not indicate strongly
 * that the token was moving away.
 *
 * @param {object} options - Close-pass values.
 * @returns {boolean} True when close passing should count as a threat.
 */
export function isClosePassingSegment({
  closestPoint,
  clearanceDistance,
  avoidanceRadiusPx,
  approachAlignment,
  approachAlignmentThreshold
}) {
  const closestT =
    Number(
      closestPoint?.t
    );

  if (
    !Number.isFinite(
      closestT
    ) ||
    closestT <=
      0 ||
    closestT >=
      1
  ) {
    return false;
  }

  const closePassRadius =
    avoidanceRadiusPx *
    0.5;

  if (
    clearanceDistance >
      closePassRadius
  ) {
    return false;
  }

  const permissiveThreshold =
    Math.min(
      Number(
        approachAlignmentThreshold
      ),
      0.05
    );

  return approachAlignment >=
    permissiveThreshold;
}

/**
 * Normalise vector components.
 *
 * @param {number} x - Candidate x.
 * @param {number} y - Candidate y.
 * @returns {{x:number,y:number}|null} Unit vector or null.
 */
export function normaliseVectorComponents(
  x,
  y
) {
  const numericX =
    Number(
      x
    );

  const numericY =
    Number(
      y
    );

  if (
    !Number.isFinite(
      numericX
    ) ||
    !Number.isFinite(
      numericY
    )
  ) {
    return null;
  }

  const length =
    Math.hypot(
      numericX,
      numericY
    );

  if (
    !Number.isFinite(
      length
    ) ||
    length <=
      0
  ) {
    return null;
  }

  return {
    x:
      numericX /
      length,

    y:
      numericY /
      length
  };
}

/**
 * Pick the approach threshold for a movement segment.
 *
 * Large movement segments are treated as snap-style movement because Foundry
 * may update token position from old centre to new centre without smooth drag
 * animation. Snap movement gets a more forgiving threshold.
 *
 * @param {object} preset - Active preset.
 * @param {object} segment - Token movement segment.
 * @returns {number} Alignment threshold.
 */
export function getApproachAlignmentThreshold(
  preset,
  segment
) {
  const tokenRadius =
    normaliseNonNegativeNumber(
      segment?.radiusPx,
      0
    );

  const likelySnapMovement =
    Number(
      segment?.distancePx
    ) >=
    Math.max(
      tokenRadius,
      48
    );

  return likelySnapMovement
    ? getFiniteConfigurationNumber(
        preset,
        "avoidanceSnapApproachAlignmentThreshold",
        COCKROACH_CONFIG.avoidanceSnapApproachAlignmentThreshold
      )
    : getFiniteConfigurationNumber(
        preset,
        "avoidanceApproachAlignmentThreshold",
        COCKROACH_CONFIG.avoidanceApproachAlignmentThreshold
      );
}

/**
 * Resolve loiter pause range.
 *
 * @param {object} preset - Active preset.
 * @returns {readonly number[]} Two-entry millisecond range.
 */
export function getLoiterPauseRangeMs(
  preset
) {
  return normaliseNumericRange(
    preset?.loiterPauseRangeMs,
    COCKROACH_CONFIG.loiterPauseRangeMs,
    "loiterPauseRangeMs"
  );
}

/**
 * Resolve loiter movement-burst range.
 *
 * @param {object} preset - Active preset.
 * @returns {readonly number[]} Two-entry millisecond range.
 */
export function getLoiterMoveBurstRangeMs(
  preset
) {
  return normaliseNumericRange(
    preset?.loiterMoveBurstRangeMs,
    COCKROACH_CONFIG.loiterMoveBurstRangeMs,
    "loiterMoveBurstRangeMs"
  );
}

/**
 * Resolve the active preset.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @param {object} context - Behaviour context.
 * @returns {object} Active preset or configuration object.
 */
export function resolvePreset(
  critter,
  context
) {
  const preset =
    context.preset ??
    critter.preset;

  if (
    !preset ||
    typeof preset !==
      "object"
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | Cockroach behaviour requires an active preset.`
    );
  }

  return preset;
}

/**
 * Resolve movement configuration for the generic movement helper.
 *
 * Cockroach behaviour prefers a nested movement block when present, then falls
 * back to the preset itself. The behaviour later overlays mode-specific
 * steering and pause values before calling movement.js.
 *
 * @param {object} preset - Active preset.
 * @param {object} context - Behaviour context.
 * @returns {object} Movement configuration object.
 */
export function resolveMovementConfiguration(
  preset,
  context
) {
  const candidates = [
    context.movementConfiguration,
    context.movement,
    preset.movement,
    preset
  ];

  for (const candidate of candidates) {
    if (
      candidate &&
      typeof candidate ===
        "object"
    ) {
      return candidate;
    }
  }

  return preset;
}

/**
 * Resolve the Scene rectangle required by movement.js.
 *
 * @param {object} context - Behaviour context.
 * @returns {object} Scene rectangle.
 */
export function resolveSceneRectangle(
  context
) {
  const environment =
    resolveStandardMovementEnvironment(
      context
    );

  const sceneRect =
    context.frame?.sceneRect ??
    context.sceneRect ??
    context.bounds ??
    context.sceneBounds ??
    environment?.sceneRect ??
    environment?.bounds ??
    null;

  if (
    !sceneRect ||
    typeof sceneRect !==
      "object"
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | Cockroach behaviour requires a Scene rectangle.`
    );
  }

  return sceneRect;
}

/**
 * Resolve cached wall segments from supported context shapes.
 *
 * movement.js performs its own defensive wall normalisation. This helper simply
 * forwards the most likely plain cached segment collection.
 *
 * @param {object} context - Behaviour context.
 * @returns {unknown} Candidate wall segment collection.
 */
export function resolveWallSegments(
  context
) {
  return resolveStandardWallSegmentCandidates(
    context,
    {
      requireNonEmpty:
        false
    }
  );
}

/**
 * Resolve cached vision-blocking wall segments from supported context shapes.
 *
 * This deliberately does not fall back to movement wallSegments. Movement walls
 * answer whether a critter can cross a wall. Vision wall segments answer
 * whether a cockroach can perceive token movement through that wall. Keeping
 * those collections separate preserves the distinction between physical
 * blocking and threat occlusion.
 *
 * @param {object} context - Behaviour context.
 * @returns {readonly object[]} Vision-blocking wall segment collection.
 */
export function resolveVisionWallSegments(
  context
) {
  return resolveStandardVisionWallSegments(
    context
  );
}

/**
 * Normalise token movement context to a safe immutable plain shape.
 *
 * @param {unknown} tokenMovementContext - Candidate context.
 * @returns {Readonly<object>} Safe token movement context.
 */
export function normaliseTokenMovementContext(
  tokenMovementContext
) {
  if (
    !tokenMovementContext ||
    typeof tokenMovementContext !==
      "object"
  ) {
    return Object.freeze({
      movedAt:
        null,
      currentTime:
        Date.now(),
      segments:
        Object.freeze(
          []
        )
    });
  }

  return Object.freeze({
    movedAt:
      Number.isFinite(
        Number(
          tokenMovementContext.movedAt
        )
      )
        ? Number(
            tokenMovementContext.movedAt
          )
        : null,

    currentTime:
      Number.isFinite(
        Number(
          tokenMovementContext.currentTime
        )
      )
        ? Number(
            tokenMovementContext.currentTime
          )
        : Date.now(),

    segments:
      Object.freeze(
        Array.isArray(
          tokenMovementContext.segments
        )
          ? tokenMovementContext.segments
          : []
      )
  });
}

/**
 * Determine whether a value looks like a mutable cockroach state object.
 *
 * animation.js should already filter lifecycle and death state before calling
 * type-specific behaviour. This guard prevents malformed values from reaching
 * the movement helper.
 *
 * @param {unknown} critter - Candidate critter state.
 * @returns {boolean} True when usable.
 */
export function isMutableCockroachState(
  critter
) {
  return Boolean(
    critter &&
    typeof critter ===
      "object" &&
    Number.isFinite(
      Number(
        critter.x
      )
    ) &&
    Number.isFinite(
      Number(
        critter.y
      )
    ) &&
    Number.isFinite(
      Number(
        critter.rotation
      )
    )
  );
}

/**
 * Resolve the base movement speed before temporary skitter multiplication.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @param {object} preset - Active preset.
 * @returns {number} Positive speed.
 */
export function resolveBaseMovementSpeed(
  critter,
  preset
) {
  const candidates = [
    critter.baseSpeed,
    critter.speed,
    preset?.baseSpeedPxPerSecond,
    COCKROACH_CONFIG.baseSpeedPxPerSecond
  ];

  for (const candidate of candidates) {
    const numericValue =
      Number(
        candidate
      );

    if (
      Number.isFinite(
        numericValue
      ) &&
      numericValue >=
        0
    ) {
      return numericValue;
    }
  }

  throw new TypeError(
    `${MODULE_TITLE} | Cockroach behaviour requires a valid base speed.`
  );
}

/**
 * Resolve the base turn rate before temporary skitter multiplication.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @param {object} preset - Active preset.
 * @returns {number} Positive turn rate.
 */
export function resolveBaseTurnRate(
  critter,
  preset
) {
  const candidates = [
    critter.baseTurnRate,
    critter.turnRate,
    preset?.turnRateRadiansPerSecond,
    COCKROACH_CONFIG.turnRateRadiansPerSecond
  ];

  for (const candidate of candidates) {
    const numericValue =
      Number(
        candidate
      );

    if (
      Number.isFinite(
        numericValue
      ) &&
      numericValue >=
        0
    ) {
      return numericValue;
    }
  }

  throw new TypeError(
    `${MODULE_TITLE} | Cockroach behaviour requires a valid turn rate.`
  );
}

/**
 * Return a configuration boolean value.
 *
 * @param {object} preset - Active preset.
 * @param {string} propertyName - Configuration field.
 * @param {boolean} fallback - Fallback value.
 * @returns {boolean} Boolean value.
 */
export function getBooleanConfigurationValue(
  preset,
  propertyName,
  fallback
) {
  const value =
    preset?.[propertyName] ??
    fallback;

  return value ===
    true;
}

/**
 * Return a finite configuration number.
 *
 * @param {object} preset - Active preset.
 * @param {string} propertyName - Configuration field.
 * @param {number} fallback - Fallback value.
 * @returns {number} Finite number.
 */
export function getFiniteConfigurationNumber(
  preset,
  propertyName,
  fallback
) {
  const numericValue =
    Number(
      preset?.[propertyName] ??
      fallback
    );

  return Number.isFinite(
    numericValue
  )
    ? numericValue
    : Number(
        fallback
      );
}

/**
 * Return a positive configuration number.
 *
 * @param {object} preset - Active preset.
 * @param {string} propertyName - Configuration field.
 * @param {number} fallback - Fallback value.
 * @returns {number} Positive finite number.
 */
export function getPositiveConfigurationNumber(
  preset,
  propertyName,
  fallback
) {
  const numericValue =
    getFiniteConfigurationNumber(
      preset,
      propertyName,
      fallback
    );

  return numericValue >
    0
    ? numericValue
    : Number(
        fallback
      );
}

/**
 * Return a non-negative configuration number.
 *
 * @param {object} preset - Active preset.
 * @param {string} propertyName - Configuration field.
 * @param {number} fallback - Fallback value.
 * @returns {number} Non-negative finite number.
 */
export function getNonNegativeConfigurationNumber(
  preset,
  propertyName,
  fallback
) {
  const numericValue =
    getFiniteConfigurationNumber(
      preset,
      propertyName,
      fallback
    );

  return numericValue >=
    0
    ? numericValue
    : Number(
        fallback
      );
}

/**
 * Normalise elapsed time for one behaviour tick.
 *
 * @param {unknown} value - Candidate elapsed milliseconds.
 * @returns {number} Non-negative elapsed milliseconds.
 */
export function normaliseDeltaMS(
  value
) {
  return normaliseNonNegativeNumber(
    value,
    0
  );
}

/**
 * Normalise the current timestamp.
 *
 * @param {unknown} value - Candidate timestamp.
 * @returns {number} Timestamp in milliseconds.
 */
export function normaliseCurrentTime(
  value
) {
  const numericValue =
    Number(
      value
    );

  if (
    Number.isFinite(
      numericValue
    )
  ) {
    return numericValue;
  }

  return Date.now();
}

/**
 * Normalise one two-value numeric range.
 *
 * @param {unknown} value - Candidate range.
 * @param {readonly number[]} fallback - Fallback range.
 * @param {string} contextLabel - Error context.
 * @returns {readonly number[]} Normalised range.
 */
export function normaliseNumericRange(
  value,
  fallback,
  contextLabel
) {
  const source =
    Array.isArray(
      value
    ) &&
    value.length >=
      2
      ? value
      : fallback;

  const first =
    Number(
      source?.[0]
    );

  const second =
    Number(
      source?.[1]
    );

  if (
    !Number.isFinite(
      first
    ) ||
    !Number.isFinite(
      second
    ) ||
    first <
      0 ||
    second <
      0
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel} must be a two-entry non-negative numeric range.`
    );
  }

  return Object.freeze([
    Math.min(
      first,
      second
    ),
    Math.max(
      first,
      second
    )
  ]);
}

/**
 * Sample one numeric range using a critter random source.
 *
 * @param {readonly number[]} range - Two-entry numeric range.
 * @param {Function|null} random - Random source.
 * @returns {number} Sampled value.
 */
export function sampleRange(
  range,
  random
) {
  const safeRandom =
    getRandomFunction(
      random
    );

  return range[0] +
    (
      range[1] -
      range[0]
    ) *
      safeRandom();
}

/**
 * Resolve a usable random source.
 *
 * @param {unknown} random - Candidate random function.
 * @returns {Function} Random function.
 */
export function getRandomFunction(
  random
) {
  return typeof random ===
    "function"
    ? random
    : Math.random;
}

/**
 * Determine whether a loiter mode is valid.
 *
 * @param {unknown} value - Candidate mode.
 * @returns {boolean} True when valid.
 */
export function isValidLoiterMode(
  value
) {
  return value ===
    "pause" ||
    value ===
      "burst";
}

/**
 * Normalise a positive number.
 *
 * @param {unknown} value - Candidate number.
 * @param {number} fallback - Fallback value.
 * @returns {number} Positive finite number.
 */
export function normalisePositiveNumber(
  value,
  fallback
) {
  const numericValue =
    Number(
      value
    );

  if (
    Number.isFinite(
      numericValue
    ) &&
    numericValue >
      0
  ) {
    return numericValue;
  }

  return fallback;
}

/**
 * Return the shortest signed angular difference from one angle to another.
 *
 * @param {number} from - Source angle.
 * @param {number} to - Target angle.
 * @returns {number} Signed difference in radians.
 */
export function shortestAngleDifference(
  from,
  to
) {
  return normaliseRotation(
    to -
      from
  );
}

/**
 * Normalise a rotation to -Ï€ through Ï€.
 *
 * @param {unknown} rotation - Candidate rotation.
 * @returns {number} Normalised rotation.
 */
export function normaliseRotation(
  rotation
) {
  const numericValue =
    Number(
      rotation
    );

  if (
    !Number.isFinite(
      numericValue
    )
  ) {
    return 0;
  }

  return (
    (
      numericValue +
      Math.PI
    ) %
      (
        Math.PI *
        2
      ) +
    Math.PI *
      2
  ) %
    (
      Math.PI *
      2
    ) -
    Math.PI;
}

/**
 * Resolve a finite number or return a fallback.
 *
 * @param {unknown} value - Candidate value.
 * @param {number} fallback - Fallback value.
 * @returns {number} Finite number.
 */
export function resolveFiniteNumber(
  value,
  fallback
) {
  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  )
    ? numericValue
    : fallback;
}

/**
 * Determine whether the cockroach is currently avoiding a threat.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @returns {boolean} True when avoidance remains active.
 */
export function isCockroachAvoiding(
  critter
) {
  return normaliseNonNegativeNumber(
    critter.cockroachAvoidanceRemainingMs,
    0
  ) >
    0;
}

export {calculateApproachAlignment, closestPointOnSegment, isUsableTokenMovementSegment} from "../../../simulation/perception/tokenPerception.js";

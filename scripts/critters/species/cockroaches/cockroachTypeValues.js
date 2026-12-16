// Purpose: Normalize type inputs, frames, vectors, numeric ranges and random values.

import {
  MODULE_TITLE
} from "../../../module/moduleConstants.js";

import {
  COCKROACH_IDLE_FRAME_INDEX,
  COCKROACH_CONFIG
} from "./cockroachDefinition.js";

/**
 * Validate and return a usable frame array.
 *
 * @param {unknown} frames - Candidate frame array.
 * @param {object} preset - Active preset.
 * @returns {object[]} Valid frame array.
 */
export function validateFrames(
  frames,
  preset
) {
  if (
    !Array.isArray(
      frames
    )
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | Cockroach frames must be an array.`
    );
  }

  const frameCount =
    Number(
      preset?.frameCount
    );

  if (
    !Number.isInteger(
      frameCount
    ) ||
    frameCount <=
      0
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | Cockroach preset requires a positive integer frameCount.`
    );
  }

  if (
    frames.length <
    frameCount
  ) {
    throw new RangeError(
      `${MODULE_TITLE} | Cockroach preset expects ${frameCount} loaded frames but only ${frames.length} are available.`
    );
  }

  return frames;
}

/**
 * Resolve a safe frame index.
 *
 * @param {unknown} value - Candidate frame index.
 * @param {number} frameCount - Available frame count.
 * @returns {number} Safe frame index.
 */
export function resolveCockroachIdleFrameIndex(
  preset
) {
  return normaliseFrameIndex(
    preset?.idleFrameIndex ??
      COCKROACH_IDLE_FRAME_INDEX,
    preset?.frameCount ??
      COCKROACH_CONFIG.frameCount
  );
}

export function normaliseFrameIndex(
  value,
  frameCount
) {
  const numericValue =
    Number(
      value
    );

  if (
    Number.isInteger(
      numericValue
    ) &&
    numericValue >=
      0 &&
    numericValue <
      frameCount
  ) {
    return numericValue;
  }

  return 0;
}

/**
 * Normalise a Scene rectangle into explicit edge coordinates.
 *
 * @param {object} sceneRect - Candidate Scene rectangle.
 * @returns {object} Normalised rectangle.
 */
export function normaliseSceneRectangle(
  sceneRect
) {
  if (
    !sceneRect ||
    typeof sceneRect !==
      "object"
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | A Scene rectangle is required for cockroach placement.`
    );
  }

  const left =
    resolveFiniteNumber(
      sceneRect.left,
      sceneRect.x,
      0
    );

  const top =
    resolveFiniteNumber(
      sceneRect.top,
      sceneRect.y,
      0
    );

  const right =
    resolveFiniteNumber(
      sceneRect.right,
      Number.isFinite(
        Number(
          sceneRect.width
        )
      )
        ? left +
          Number(
            sceneRect.width
          )
        : null,
      null
    );

  const bottom =
    resolveFiniteNumber(
      sceneRect.bottom,
      Number.isFinite(
        Number(
          sceneRect.height
        )
      )
        ? top +
          Number(
            sceneRect.height
          )
        : null,
      null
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
    throw new RangeError(
      `${MODULE_TITLE} | Cockroach Scene rectangle has invalid bounds.`
    );
  }

  return Object.freeze({
    left,
    top,
    right,
    bottom,
    width:
      right -
      left,

    height:
      bottom -
      top
  });
}





/**
 * Normalise a required non-empty identifier.
 *
 * @param {unknown} value - Candidate identifier.
 * @param {string} contextLabel - Error-message context.
 * @returns {string} Trimmed identifier.
 */
export function normaliseRequiredIdentifier(
  value,
  contextLabel
) {
  const identifier =
    normaliseOptionalIdentifier(
      value
    );

  if (
    identifier ===
    null
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel} must be a non-empty string.`
    );
  }

  return identifier;
}

/**
 * Normalise an optional identifier.
 *
 * @param {unknown} value - Candidate identifier.
 * @returns {string|null} Trimmed identifier or null.
 */
export function normaliseOptionalIdentifier(
  value
) {
  if (
    value === null ||
    value === undefined
  ) {
    return null;
  }

  if (
    typeof value !==
      "string"
  ) {
    return null;
  }

  const identifier =
    value.trim();

  return identifier.length >
    0
    ? identifier
    : null;
}

/**
 * Normalise a non-negative integer.
 *
 * @param {unknown} value - Candidate integer.
 * @param {string} contextLabel - Error-message context.
 * @returns {number} Non-negative integer.
 */
export function normaliseNonNegativeInteger(
  value,
  contextLabel
) {
  const numericValue =
    Number(
      value
    );

  if (
    Number.isInteger(
      numericValue
    ) &&
    numericValue >=
      0
  ) {
    return numericValue;
  }

  throw new TypeError(
    `${MODULE_TITLE} | ${contextLabel} must be a non-negative integer.`
  );
}

/**
 * Normalise an optional non-negative integer without rejecting legacy callers.
 *
 * @param {unknown} value - Candidate integer.
 * @param {string} contextLabel - Error-message context.
 * @returns {number|null} Non-negative integer or null.
 */
export function normaliseOptionalNonNegativeInteger(
  value,
  contextLabel
) {
  if (
    value === null ||
    value === undefined
  ) {
    return null;
  }

  const numericValue =
    Number(
      value
    );

  if (
    Number.isInteger(
      numericValue
    ) &&
    numericValue >=
      0
  ) {
    return numericValue;
  }

  throw new TypeError(
    `${MODULE_TITLE} | ${contextLabel} must be a non-negative integer when provided.`
  );
}

/**
 * Normalise existing squish progress.
 *
 * @param {object} options - Progress values.
 * @returns {number} Clamped progress.
 */
export function normaliseSquishProgress({
  value,
  threshold,
  contextLabel
}) {
  const numericValue =
    Number(
      value
    );

  if (
    !Number.isFinite(
      numericValue
    )
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel} must be finite.`
    );
  }

  return clamp(
    numericValue,
    0,
    Math.max(
      0,
      Number(
        threshold
      ) ||
      0
    )
  );
}

/**
 * Normalise an optional render-only hit reaction duration.
 *
 * This value controls visual feedback after a confirmed squish interaction. It
 * does not affect durability, lifecycle, collision, movement, or authoritative
 * squashing state. Zero or invalid values disable the pulse.
 *
 * @param {unknown} value - Candidate duration in milliseconds.
 * @returns {number} Non-negative finite duration.
 */
export function normaliseHitReactionDurationMs(
  value
) {
  const numericValue =
    Number(
      value
    );

  if (
    !Number.isFinite(
      numericValue
    ) ||
    numericValue <=
      0
  ) {
    return 0;
  }

  return numericValue;
}

/**
 * Validate one positive finite number.
 *
 * @param {unknown} value - Candidate value.
 * @param {string} contextLabel - Error-message context.
 */
export function validatePositiveFiniteNumber(
  value,
  contextLabel
) {
  const numericValue =
    Number(
      value
    );

  if (
    !Number.isFinite(
      numericValue
    ) ||
    numericValue <=
      0
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel} must be a positive finite number.`
    );
  }
}

/**
 * Validate one non-negative finite number.
 *
 * @param {unknown} value - Candidate value.
 * @param {string} contextLabel - Error-message context.
 */
export function validateNonNegativeFiniteNumber(
  value,
  contextLabel
) {
  const numericValue =
    Number(
      value
    );

  if (
    !Number.isFinite(
      numericValue
    ) ||
    numericValue <
      0
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel} must be a non-negative finite number.`
    );
  }
}



/**
 * Validate a numeric range.
 *
 * @param {unknown} value - Candidate range.
 * @param {string} contextLabel - Error-message context.
 * @param {number} minimumAllowed - Inclusive minimum for both values.
 */
export function validateNumericRange(
  value,
  contextLabel,
  minimumAllowed
) {
  if (
    !Array.isArray(
      value
    ) ||
    value.length !==
      2
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel} must be a two-entry numeric array.`
    );
  }

  const firstValue =
    Number(
      value[0]
    );

  const secondValue =
    Number(
      value[1]
    );

  if (
    !Number.isFinite(
      firstValue
    ) ||
    !Number.isFinite(
      secondValue
    ) ||
    firstValue <
      minimumAllowed ||
    secondValue <
      minimumAllowed ||
    secondValue <
      firstValue
  ) {
    throw new RangeError(
      `${MODULE_TITLE} | ${contextLabel} must contain ordered finite values greater than or equal to ${minimumAllowed}.`
    );
  }
}

/**
 * Pick a random number from a two-entry numeric range.
 *
 * @param {Function} random - Seeded random function.
 * @param {readonly number[]} range - Ordered numeric range.
 * @returns {number} Random value.
 */
export function randomRangeFromTuple(
  random,
  range
) {
  validateNumericRange(
    range,
    "random range",
    0
  );

  return randomRange(
    random,
    Number(
      range[0]
    ),
    Number(
      range[1]
    )
  );
}

/**
 * Pick a random floating-point number in a range.
 *
 * @param {Function} random - Seeded random function.
 * @param {number} minimum - Inclusive lower bound.
 * @param {number} maximum - Practical exclusive upper bound.
 * @returns {number} Random value.
 */
export function randomRange(
  random,
  minimum,
  maximum
) {
  const unit =
    typeof random ===
      "function"
      ? Number(
          random()
        )
      : Math.random();

  const safeUnit =
    Number.isFinite(
      unit
    )
      ? clamp(
          unit,
          0,
          0.999999999
        )
      : 0;

  return minimum +
    (
      maximum -
      minimum
    ) *
      safeUnit;
}

/**
 * Pick a random integer in an inclusive range.
 *
 * @param {Function} random - Seeded random function.
 * @param {number} minimum - Inclusive lower bound.
 * @param {number} maximum - Inclusive upper bound.
 * @returns {number} Random integer.
 */
export function randomInteger(
  random,
  minimum,
  maximum
) {
  return Math.floor(
    randomRange(
      random,
      minimum,
      maximum +
        1
    )
  );
}

/**
 * Resolve the first finite number from the supplied candidates.
 *
 * @param {...unknown} values - Candidate numbers.
 * @returns {number|null} First finite number or null.
 */
export function resolveFiniteNumber(
  ...values
) {
  for (
    const value of
    values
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
  }

  return null;
}

/**
 * Clamp a number.
 *
 * @param {number} value - Candidate value.
 * @param {number} minimum - Inclusive minimum.
 * @param {number} maximum - Inclusive maximum.
 * @returns {number} Clamped value.
 */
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

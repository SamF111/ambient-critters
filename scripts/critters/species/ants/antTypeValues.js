// scripts/critters/species/ants/antTypeValues.js
// Purpose: Value normalisation and validation shared by ant construction and configuration.

import {
  MODULE_TITLE
} from "../../../module/moduleConstants.js";

/**
 * Resolve the stable population identifier used by ant runtime states.
 *
 * Population identity is generic runtime metadata. Ant presets do not
 * currently need custom population IDs, so the preset ID remains the
 * compatibility fallback.
 *
 * @param {object} options - Population identity values.
 * @returns {string} Stable population identifier.
 */
export function resolvePopulationId({
  populationId,
  preset
}) {
  return normaliseOptionalIdentifier(
    populationId
  ) ??
  normaliseRequiredIdentifier(
    preset?.id,
    "preset.id"
  );
}

/**
 * Normalise an optional non-negative integer.
 *
 * @param {unknown} value - Candidate integer.
 * @param {string} contextLabel - Human-readable error context.
 * @returns {number|null} Non-negative integer or null.
 */
export function normaliseOptionalNonNegativeInteger(
  value,
  contextLabel
) {
  if (
    value ===
      null ||
    value ===
      undefined ||
    value ===
      ""
  ) {
    return null;
  }

  return normaliseNonNegativeInteger(
    value,
    contextLabel
  );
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
    typeof value !==
      "string"
  ) {
    return null;
  }

  const trimmedValue =
    value.trim();

  return trimmedValue.length >
    0
    ? trimmedValue
    : null;
}

/**
 * Resolve a required positive finite number.
 *
 * @param {unknown} value - Candidate number.
 * @param {string} contextLabel - Human-readable context.
 * @returns {number} Positive finite number.
 */
export function resolvePositiveFiniteNumber(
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
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} must be a positive finite number.`
    );
  }

  return numericValue;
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
      `${MODULE_TITLE} | Ant creation requires a Scene rectangle.`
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
    right <= left ||
    bottom <= top
  ) {
    throw new Error(
      `${MODULE_TITLE} | The ant Scene rectangle is invalid.`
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
      right - left,

    height:
      bottom - top
  };
}

/**
 * Validate a two-entry finite numeric range.
 *
 * @param {object} options - Range validation values.
 */
export function validateNumericRange({
  value,
  contextLabel,
  minimumAllowed,
  allowMinimumZero
}) {
  if (
    !Array.isArray(
      value
    ) ||
    value.length !==
      2
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} must contain exactly two values.`
    );
  }

  const minimum =
    Number(
      value[0]
    );

  const maximum =
    Number(
      value[1]
    );

  if (
    !Number.isFinite(
      minimum
    ) ||
    !Number.isFinite(
      maximum
    ) ||
    minimum >
      maximum
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} must contain an ordered finite range.`
    );
  }

  if (
    minimum <
      minimumAllowed ||
    (
      allowMinimumZero !== true &&
      minimum === 0
    )
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} contains an invalid minimum value.`
    );
  }
}

/**
 * Validate a probability between zero and one.
 *
 * @param {unknown} value - Candidate probability.
 * @param {string} contextLabel - Human-readable error context.
 */
export function validateProbability(
  value,
  contextLabel
) {
  const numericValue =
    Number(value);

  if (
    !Number.isFinite(
      numericValue
    ) ||
    numericValue < 0 ||
    numericValue > 1
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} must be between 0 and 1.`
    );
  }
}

/**
 * Validate a positive integer.
 *
 * @param {unknown} value - Candidate integer.
 * @param {string} contextLabel - Human-readable error context.
 */
export function validatePositiveInteger(
  value,
  contextLabel
) {
  validateIntegerAtLeast({
    value,
    minimum: 1,
    contextLabel
  });
}

/**
 * Validate an integer with an inclusive minimum.
 *
 * @param {object} options - Integer validation values.
 */
export function validateIntegerAtLeast({
  value,
  minimum,
  contextLabel
}) {
  const numericValue =
    Number(value);

  if (
    !Number.isInteger(
      numericValue
    ) ||
    numericValue <
      minimum
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} must be an integer of at least ${minimum}.`
    );
  }
}

/**
 * Validate a positive finite number.
 *
 * @param {unknown} value - Candidate number.
 * @param {string} contextLabel - Human-readable error context.
 */
export function validatePositiveNumber(
  value,
  contextLabel
) {
  const numericValue =
    Number(value);

  if (
    !Number.isFinite(
      numericValue
    ) ||
    numericValue <= 0
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} must be greater than zero.`
    );
  }
}

/**
 * Validate a non-negative finite number.
 *
 * @param {unknown} value - Candidate number.
 * @param {string} contextLabel - Human-readable error context.
 */
export function validateNonNegativeNumber(
  value,
  contextLabel
) {
  const numericValue =
    Number(value);

  if (
    !Number.isFinite(
      numericValue
    ) ||
    numericValue < 0
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} cannot be negative.`
    );
  }
}

/**
 * Normalise a required non-empty identifier.
 *
 * @param {unknown} value - Candidate identifier.
 * @param {string} contextLabel - Human-readable error context.
 * @returns {string} Trimmed identifier.
 */
export function normaliseRequiredIdentifier(
  value,
  contextLabel
) {
  if (
    typeof value !==
      "string"
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel} must be a string.`
    );
  }

  const trimmedValue =
    value.trim();

  if (
    trimmedValue.length ===
      0
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} cannot be empty.`
    );
  }

  return trimmedValue;
}

/**
 * Normalise a non-negative integer.
 *
 * @param {unknown} value - Candidate integer.
 * @param {string} contextLabel - Human-readable error context.
 * @returns {number} Non-negative integer.
 */
export function normaliseNonNegativeInteger(
  value,
  contextLabel
) {
  const numericValue =
    Number(value);

  if (
    !Number.isInteger(
      numericValue
    ) ||
    numericValue < 0
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} must be a non-negative integer.`
    );
  }

  return numericValue;
}

/**
 * Normalise synchronised squish progress for one ant lifecycle.
 *
 * Progress is mutable per-critter runtime state. The shared AntCritterType
 * stores only threshold and damage rules through its immutable preset.
 *
 * The progress may equal the threshold because a fatal confirmation can be
 * represented briefly before the death lifecycle state is applied. It may
 * never exceed the active preset's threshold.
 *
 * @param {object} options - Progress validation values.
 * @param {unknown} options.value - Candidate progress.
 * @param {number} options.threshold - Active preset threshold.
 * @param {string} options.contextLabel - Human-readable error context.
 * @returns {number} Valid non-negative progress.
 */
export function normaliseSquishProgress({
  value,
  threshold,
  contextLabel
}) {
  const progress =
    normaliseNonNegativeInteger(
      value,
      contextLabel
    );

  if (
    !Number.isInteger(
      threshold
    ) ||
    threshold <= 0
  ) {
    throw new Error(
      `${MODULE_TITLE} | A positive squish threshold is required to validate ${contextLabel}.`
    );
  }

  if (
    progress >
    threshold
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} cannot exceed the active squish threshold ${threshold}.`
    );
  }

  return progress;
}

/**
 * Normalise an optional authoritative respawn seed.
 *
 * @param {unknown} value - Candidate seed.
 * @returns {string|null} String seed or null.
 */
export function normaliseOptionalSeed(value) {
  if (
    value === null ||
    value === undefined
  ) {
    return null;
  }

  if (
    typeof value !==
      "string" &&
    typeof value !==
      "number"
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | respawnSeed must be a string, number, or null.`
    );
  }

  const seed =
    String(value).trim();

  if (
    seed.length ===
      0
  ) {
    throw new Error(
      `${MODULE_TITLE} | respawnSeed cannot be empty.`
    );
  }

  return seed;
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
    Number(value);

  return Number.isFinite(
    numericValue
  )
    ? numericValue
    : fallback;
}

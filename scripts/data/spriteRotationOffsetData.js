// scripts/data/spriteRotationOffsetData.js

import {
  MODULE_TITLE
} from "../module/moduleConstants.js";

const DEGREES_TO_RADIANS =
  Math.PI /
  180;

/**
 * Normalise a sprite rotation offset authored either in degrees or legacy
 * radians.
 *
 * JSON data should use spriteRotationOffsetDegrees. The normalised runtime
 * contract remains spriteRotationOffset in radians because PIXI rotation uses
 * radians.
 *
 * @param {object} options - Offset values.
 * @param {unknown} [options.radiansValue] - Legacy runtime/radian value.
 * @param {unknown} [options.degreesValue] - Authored degree value.
 * @param {string} options.contextLabel - Human-readable config context.
 * @param {boolean} [options.allowMissing=false] - Return null when absent.
 * @returns {number|null} Radian offset, or null when allowed and absent.
 */
export function normaliseSpriteRotationOffsetValue({
  radiansValue,
  degreesValue,
  contextLabel,
  allowMissing = false
}) {
  const hasRadiansValue =
    hasPresentValue(
      radiansValue
    );

  const hasDegreesValue =
    hasPresentValue(
      degreesValue
    );

  if (
    hasRadiansValue &&
    hasDegreesValue
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} cannot define both spriteRotationOffset and spriteRotationOffsetDegrees.`
    );
  }

  if (hasDegreesValue) {
    return degreesToRadians(
      normaliseFiniteNumber(
        degreesValue,
        `${contextLabel}.spriteRotationOffsetDegrees`
      )
    );
  }

  if (hasRadiansValue) {
    return normaliseFiniteNumber(
      radiansValue,
      `${contextLabel}.spriteRotationOffset`
    );
  }

  if (allowMissing) {
    return null;
  }

  throw new Error(
    `${MODULE_TITLE} | ${contextLabel}.spriteRotationOffsetDegrees is required.`
  );
}

/**
 * Normalise one object's sprite rotation offset fields in place.
 *
 * @param {object} options - Offset field values.
 * @param {object} options.values - Mutable object containing offset fields.
 * @param {string} options.contextLabel - Human-readable config context.
 * @param {boolean} [options.allowMissing=false] - Allow no offset fields.
 * @returns {object} The same values object.
 */
export function normaliseSpriteRotationOffsetFields({
  values,
  contextLabel,
  allowMissing = false
}) {
  if (
    !values ||
    typeof values !==
      "object" ||
    Array.isArray(
      values
    )
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel} must be a plain object.`
    );
  }

  const spriteRotationOffset =
    normaliseSpriteRotationOffsetValue({
      radiansValue:
        values.spriteRotationOffset,
      degreesValue:
        values.spriteRotationOffsetDegrees,
      contextLabel,
      allowMissing
    });

  if (
    spriteRotationOffset !==
      null
  ) {
    values.spriteRotationOffset =
      spriteRotationOffset;
  }

  delete values.spriteRotationOffsetDegrees;

  return values;
}

function degreesToRadians(
  degrees
) {
  return degrees *
    DEGREES_TO_RADIANS;
}

function normaliseFiniteNumber(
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
    )
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel} must be a finite number.`
    );
  }

  return numericValue;
}

function hasPresentValue(
  value
) {
  return value !==
    undefined &&
    value !==
      null;
}

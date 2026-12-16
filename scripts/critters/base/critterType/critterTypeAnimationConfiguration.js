// scripts/critters/base/critterType/critterTypeAnimationConfiguration.js

import {
  MODULE_TITLE
} from "../../../module/moduleConstants.js";

import {
  DEFAULT_ANIMATION_FRAME_SET_ID
} from "./critterTypeDefaults.js";

import {
  isPlainObject,
  normaliseFiniteNumber,
  normaliseNonNegativeInteger,
  normaliseOptionalString,
  normalisePositiveFiniteNumber,
  normalisePositiveInteger,
  normaliseRequiredIdentifier
} from "./critterTypeValueUtils.js";

import {
  normaliseSpriteRotationOffsetValue
} from "../../../data/spriteRotationOffsetData.js";

/**
 * Normalise the generic animation frame-set contract on one type or preset.
 *
 * Animation data must provide named frame sets. Frame sets may inherit texture,
 * grid dimensions, and frame count from the surrounding type or preset, but FPS
 * belongs to the frame-set entry.
 *
 * @param {object} options - Normalisation values.
 * @param {object} options.values - Mutable type configuration or preset.
 * @param {string} options.contextLabel - Human-readable error context.
 * @param {boolean} [options.requireTexture=true] - Whether each resolved frame set must have a concrete texture.
 * @returns {object} The same values object with a normalised animation block.
 */
export function normaliseAnimationConfigurationContract({
  values,
  contextLabel,
  requireTexture = true
}) {
  if (!isPlainObject(values)) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel} must be a plain object.`
    );
  }

  const animation =
    isPlainObject(values.animation)
      ? values.animation
      : {};

  const rawFrameSets =
    isPlainObject(animation.frameSets)
      ? animation.frameSets
      : null;

  const normalisedFrameSets =
    {};

  if (rawFrameSets) {
    for (const [rawFrameSetId, rawFrameSet] of Object.entries(rawFrameSets)) {
      const frameSetId =
        normaliseRequiredIdentifier(
          rawFrameSetId,
          `${contextLabel}.animation.frameSets key`
        );

      normalisedFrameSets[frameSetId] =
        normaliseAnimationFrameSet({
          frameSetId,
          value:
            rawFrameSet,
          inheritedValues:
            values,
          contextLabel:
            `${contextLabel}.animation.frameSets.${frameSetId}`,
          requireTexture
        });
    }
  }

  if (Object.keys(normalisedFrameSets).length === 0) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel}.animation.frameSets must define at least one frame set.`
    );
  }

  const requestedDefaultFrameSetId =
    normaliseOptionalString(
      animation.defaultFrameSetId
    );

  const defaultFrameSetId =
    requestedDefaultFrameSetId ??
    (Object.prototype.hasOwnProperty.call(
      normalisedFrameSets,
      DEFAULT_ANIMATION_FRAME_SET_ID
    )
      ? DEFAULT_ANIMATION_FRAME_SET_ID
      : Object.keys(normalisedFrameSets)[0]);

  if (
    !Object.prototype.hasOwnProperty.call(
      normalisedFrameSets,
      defaultFrameSetId
    )
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel}.animation.defaultFrameSetId references unknown frame set "${defaultFrameSetId}".`
    );
  }

  for (const frameSet of Object.values(normalisedFrameSets)) {
    if (
      frameSet.onComplete &&
      !Object.prototype.hasOwnProperty.call(
        normalisedFrameSets,
        frameSet.onComplete
      )
    ) {
      throw new Error(
        `${MODULE_TITLE} | ${contextLabel}.animation.frameSets.${frameSet.id}.onComplete references unknown frame set "${frameSet.onComplete}".`
      );
    }
  }

  const defaultFrameSet =
    normalisedFrameSets[defaultFrameSetId];

  values.texture =
    defaultFrameSet.texture;

  values.columns =
    defaultFrameSet.columns;

  values.rows =
    defaultFrameSet.rows;

  values.frameCount =
    defaultFrameSet.frameCount;

  values.animation = {
    defaultFrameSetId,
    frameSets:
      normalisedFrameSets
  };

  return values;
}

/**
 * Validate the already-normalised animation frame-set contract.
 *
 * @param {object} options - Validation values.
 */
export function validateAnimationConfigurationContract({
  values,
  contextLabel,
  requireTexture = true
}) {
  const animation =
    values.animation;

  if (!isPlainObject(animation)) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel}.animation must be a plain object.`
    );
  }

  const defaultFrameSetId =
    normaliseRequiredIdentifier(
      animation.defaultFrameSetId,
      `${contextLabel}.animation.defaultFrameSetId`
    );

  if (!isPlainObject(animation.frameSets)) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel}.animation.frameSets must be a plain object.`
    );
  }

  if (
    !Object.prototype.hasOwnProperty.call(
      animation.frameSets,
      defaultFrameSetId
    )
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel}.animation.defaultFrameSetId references unknown frame set "${defaultFrameSetId}".`
    );
  }

  for (const [frameSetId, frameSet] of Object.entries(animation.frameSets)) {
    validateAnimationFrameSet({
      frameSetId,
      frameSet,
      contextLabel:
        `${contextLabel}.animation.frameSets.${frameSetId}`,
      requireTexture
    });
  }
}

/**
 * Normalise one named animation frame set.
 *
 * @param {object} options - Frame-set values.
 * @returns {object} Plain normalised frame-set data.
 */
function normaliseAnimationFrameSet({
  frameSetId,
  value,
  inheritedValues,
  contextLabel,
  requireTexture = true
}) {
  if (
    value !== undefined &&
    value !== null &&
    !isPlainObject(value)
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel} must be a plain object.`
    );
  }

  const frameSet =
    isPlainObject(value)
      ? value
      : {};

  const rawTexture =
    frameSet.texture ??
    inheritedValues.texture;

  const texture =
    requireTexture
      ? normaliseRequiredIdentifier(
          rawTexture,
          `${contextLabel}.texture`
        )
      : normaliseOptionalString(
          rawTexture
        );

  const columns =
    normalisePositiveInteger(
      frameSet.columns ??
      inheritedValues.columns,
      `${contextLabel}.columns`
    );

  const rows =
    normalisePositiveInteger(
      frameSet.rows ??
      inheritedValues.rows,
      `${contextLabel}.rows`
    );

  const sourceCellCount =
    columns *
    rows;

  const frames =
    normaliseAnimationFrameIndexArray({
      value:
        frameSet.frames,
      fallbackFrameCount:
        frameSet.frameCount ??
        inheritedValues.frameCount,
      sourceCellCount,
      contextLabel:
        `${contextLabel}.frames`
    });

  const fps =
    normalisePositiveFiniteNumber(
      frameSet.fps,
      `${contextLabel}.fps`
    );

  const loop =
    frameSet.loop ===
      undefined
      ? true
      : Boolean(frameSet.loop);

  const onComplete =
    normaliseOptionalString(
      frameSet.onComplete
    );

  const omitTransparentBorders =
    normaliseOptionalBoolean(
      frameSet.omitTransparentBorders ??
        inheritedValues.omitTransparentBorders,
      false,
      `${contextLabel}.omitTransparentBorders`
    );

  const trimTopPixels =
    normaliseOptionalNonNegativeInteger(
      frameSet.trimTopPixels ??
        inheritedValues.trimTopPixels,
      0,
      `${contextLabel}.trimTopPixels`
    );

  const spriteRotationOffset =
    normaliseSpriteRotationOffsetValue({
      radiansValue:
        frameSet.spriteRotationOffset,
      degreesValue:
        frameSet.spriteRotationOffsetDegrees,
      contextLabel,
      allowMissing:
        true
    });

  return {
    id:
      frameSetId,
    texture,
    columns,
    rows,
    frames,
    frameCount:
      frames.length,
    fps,
    loop,
    onComplete,
    ...(
      omitTransparentBorders
        ? {
            omitTransparentBorders
          }
        : {}
    ),
    ...(
      trimTopPixels > 0
        ? {
            trimTopPixels
          }
        : {}
    ),
    ...(
      spriteRotationOffset !==
        null
        ? {
            spriteRotationOffset
          }
        : {}
    )
  };
}

/**
 * Validate one normalised frame set.
 *
 * @param {object} options - Validation values.
 */
function validateAnimationFrameSet({
  frameSetId,
  frameSet,
  contextLabel,
  requireTexture = true
}) {
  normaliseRequiredIdentifier(
    frameSetId,
    `${contextLabel}.id`
  );

  if (!isPlainObject(frameSet)) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} must be a plain object.`
    );
  }

  normaliseRequiredIdentifier(
    frameSet.id,
    `${contextLabel}.id`
  );

  if (requireTexture) {
    normaliseRequiredIdentifier(
      frameSet.texture,
      `${contextLabel}.texture`
    );
  } else if (frameSet.texture !== null && frameSet.texture !== undefined) {
    normaliseRequiredIdentifier(
      frameSet.texture,
      `${contextLabel}.texture`
    );
  }

  const columns =
    normalisePositiveInteger(
      frameSet.columns,
      `${contextLabel}.columns`
    );

  const rows =
    normalisePositiveInteger(
      frameSet.rows,
      `${contextLabel}.rows`
    );

  const sourceCellCount =
    columns *
    rows;

  if (
    !Array.isArray(frameSet.frames) ||
    frameSet.frames.length === 0
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel}.frames must contain at least one frame index.`
    );
  }

  for (const frameIndex of frameSet.frames) {
    if (
      !Number.isInteger(frameIndex) ||
      frameIndex < 0 ||
      frameIndex >= sourceCellCount
    ) {
      throw new Error(
        `${MODULE_TITLE} | ${contextLabel}.frames contains invalid source cell ${String(frameIndex)} for a ${columns} × ${rows} spritesheet.`
      );
    }
  }

  normalisePositiveFiniteNumber(
    frameSet.fps,
    `${contextLabel}.fps`
  );

  if (
    frameSet.omitTransparentBorders !==
      undefined &&
    typeof frameSet.omitTransparentBorders !==
      "boolean"
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel}.omitTransparentBorders must be a boolean when provided.`
    );
  }

  if (
    frameSet.trimTopPixels !==
      undefined
  ) {
    normaliseNonNegativeInteger(
      frameSet.trimTopPixels,
      `${contextLabel}.trimTopPixels`
    );
  }

  if (
    frameSet.spriteRotationOffset !==
      undefined
  ) {
    normaliseFiniteNumber(
      frameSet.spriteRotationOffset,
      `${contextLabel}.spriteRotationOffset`
    );
  }
}

/**
 * Resolve one frame set's populated frame count.
 *
 * @param {object} options - Resolution values.
 * @returns {number} Positive frame count.
 */
export function resolveAnimationFrameSetFrameCount({
  animation,
  frameSetId,
  contextLabel
}) {
  if (
    !isPlainObject(animation) ||
    !isPlainObject(animation.frameSets)
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} cannot be resolved without animation.frameSets.`
    );
  }

  const frameSet =
    animation.frameSets[frameSetId];

  if (!isPlainObject(frameSet)) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} references unknown frame set "${frameSetId}".`
    );
  }

  return normalisePositiveInteger(
    frameSet.frameCount ??
    frameSet.frames?.length,
    `${contextLabel}.frameCount`
  );
}

/**
 * Normalise one animation frame-index array.
 *
 * @param {object} options - Frame-array values.
 * @returns {number[]} Normalised frame indices.
 */
function normaliseAnimationFrameIndexArray({
  value,
  fallbackFrameCount,
  sourceCellCount,
  contextLabel
}) {
  if (Array.isArray(value)) {
    if (value.length === 0) {
      throw new Error(
        `${MODULE_TITLE} | ${contextLabel} must not be empty.`
      );
    }

    return value.map((frameIndex, index) => {
      const numericFrameIndex =
        Number(frameIndex);

      if (
        !Number.isInteger(numericFrameIndex) ||
        numericFrameIndex < 0 ||
        numericFrameIndex >= sourceCellCount
      ) {
        throw new Error(
          `${MODULE_TITLE} | ${contextLabel}[${index}] must be an integer between 0 and ${sourceCellCount - 1}.`
        );
      }

      return numericFrameIndex;
    });
  }

  const frameCount =
    normalisePositiveInteger(
      fallbackFrameCount,
      `${contextLabel}.fallbackFrameCount`
    );

  if (frameCount > sourceCellCount) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} requests ${frameCount} frames from a spritesheet with only ${sourceCellCount} cells.`
    );
  }

  return Array.from(
    { length: frameCount },
    (_, index) => index
  );
}

function normaliseOptionalBoolean(
  value,
  fallbackValue,
  contextLabel
) {
  if (
    value ===
      undefined ||
    value ===
      null
  ) {
    return fallbackValue ===
      true;
  }

  if (
    typeof value !==
      "boolean"
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} must be a boolean when provided.`
    );
  }

  return value;
}

function normaliseOptionalNonNegativeInteger(
  value,
  fallbackValue,
  contextLabel
) {
  if (
    value ===
      undefined ||
    value ===
      null
  ) {
    return fallbackValue;
  }

  return normaliseNonNegativeInteger(
    value,
    contextLabel
  );
}

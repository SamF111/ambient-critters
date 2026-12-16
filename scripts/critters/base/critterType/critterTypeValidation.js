// scripts/critters/base/critterType/critterTypeValidation.js

import {
  MODULE_TITLE
} from "../../../module/moduleConstants.js";

import {
  DEATH_FRAME_MODES
} from "./critterTypeDefaults.js";

import {
  resolveAnimationFrameSetFrameCount,
  validateAnimationConfigurationContract
} from "./critterTypeAnimationConfiguration.js";

import {
  validateMovementConfigurationContract
} from "./critterTypeMovementConfiguration.js";

import {
  validateMotivationConfigurationContract
} from "./critterTypeMotivationConfiguration.js";

import {
  validatePopulationConfiguration
} from "./critterTypePopulationConfiguration.js";

import {
  validateRenderingConfigurationContract
} from "./critterTypeRenderingConfiguration.js";

import {
  validateWarmupConfigurationContract
} from "./critterTypeWarmupConfiguration.js";

import {
  isPlainObject,
  normaliseNonNegativeInteger,
  normaliseOptionalString,
  normalisePositiveInteger,
  normaliseRequiredIdentifier
} from "./critterTypeValueUtils.js";
/**
 * Validate the generic identity fields required on one runtime critter state.
 *
 * @param {object} options - Validation values.
 * @param {object} options.critter - Candidate mutable critter state.
 * @param {string} options.expectedTypeId - Expected CritterType ID.
 * @param {string} options.contextLabel - Human-readable error context.
 */
export function validateCritterRuntimeIdentity({
  critter,
  expectedTypeId,
  contextLabel
}) {
  if (
    !critter ||
    typeof critter !==
      "object" ||
    Array.isArray(
      critter
    )
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel} must be a mutable critter state object.`
    );
  }

  const typeId =
    normaliseRequiredIdentifier(
      critter.typeId,
      `${contextLabel}.typeId`
    );

  if (
    typeId !==
    expectedTypeId
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel}.typeId is "${typeId}", not "${expectedTypeId}".`
    );
  }

  normaliseRequiredIdentifier(
    critter.populationId,
    `${contextLabel}.populationId`
  );

  normaliseRequiredIdentifier(
    critter.id,
    `${contextLabel}.id`
  );

  normaliseNonNegativeInteger(
    critter.index,
    `${contextLabel}.index`
  );
}

/**
 * Validate common data required by every critter type and preset.
 *
 * @param {object} options - Validation values.
 * @param {object} options.values - Candidate configuration or preset.
 * @param {string} options.contextLabel - Human-readable error context.
 */
export function validateCommonCritterConfiguration({
  values,
  contextLabel,
  requireTexture = true
}) {
  if (!isPlainObject(values)) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel} must be a plain object.`
    );
  }

  normaliseRequiredIdentifier(
    values.typeId,
    `${contextLabel}.typeId`
  );

  const columns =
    normalisePositiveInteger(
      values.columns,
      `${contextLabel}.columns`
    );

  const rows =
    normalisePositiveInteger(
      values.rows,
      `${contextLabel}.rows`
    );

  const frameCount =
    normalisePositiveInteger(
      values.frameCount,
      `${contextLabel}.frameCount`
    );

  const sheetCellCount =
    columns *
    rows;

  if (
    frameCount >
      sheetCellCount &&
    !hasValidExplicitAnimationFrameSet(
      values,
      sheetCellCount
    )
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} declares ${frameCount} populated frames but its ${columns} × ${rows} spritesheet contains only ${sheetCellCount} cells.`
    );
  }

  validateNumericRange({
    value:
      values.scaleRange,

    contextLabel:
      `${contextLabel}.scaleRange`,

    minimumAllowed:
      Number.MIN_VALUE,

    maximumAllowed:
      Number.POSITIVE_INFINITY
  });

  validateNumericRange({
    value:
      values.opacityRange,

    contextLabel:
      `${contextLabel}.opacityRange`,

    minimumAllowed: 0,
    maximumAllowed: 1
  });

  validateRenderingConfigurationContract({
    values,
    contextLabel,
    propertyName:
      "defaultRendering",
    allowMissing:
      true
  });

  validateRenderingConfigurationContract({
    values,
    contextLabel,
    propertyName:
      "rendering",
    allowMissing:
      true
  });

  validateAnimationConfigurationContract({
    values,
    contextLabel,
    requireTexture
  });

  validateDeathConfiguration({
    death:
      values.death,

    frameCount,
    animation:
      values.animation,
    contextLabel
  });

  validateSquashingConfiguration({
    squashing:
      values.squashing,

    contextLabel
  });

  validateMovementConfigurationContract({
    values,
    contextLabel
  });

  validateWarmupConfigurationContract({
    values,
    contextLabel
  });

  validateMotivationConfigurationContract({
    values,
    contextLabel
  });

  validatePopulationConfiguration({
    values,
    contextLabel
  });

  if (
    typeof values.webCaptureEligible !==
      "boolean"
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel}.webCaptureEligible must be a boolean.`
    );
  }
}

function hasValidExplicitAnimationFrameSet(
  values,
  sheetCellCount
) {
  const frameSets =
    values.animation?.frameSets;

  if (
    !isPlainObject(
      frameSets
    )
  ) {
    return false;
  }

  const defaultFrameSetId =
    normaliseOptionalString(
      values.animation?.defaultFrameSetId
    );

  const frameSet =
    defaultFrameSetId
      ? frameSets[defaultFrameSetId]
      : Object.values(
          frameSets
        )[0];

  if (
    !isPlainObject(
      frameSet
    ) ||
    !Array.isArray(
      frameSet.frames
    ) ||
    frameSet.frames.length ===
      0
  ) {
    return false;
  }

  return frameSet.frames.every(
    (frameIndex) =>
      Number.isInteger(
        frameIndex
      ) &&
      frameIndex >=
        0 &&
      frameIndex <
        sheetCellCount
  );
}

/**
 * Resolve and validate one type or preset's squish configuration.
 *
 * @param {object} options - Resolution values.
 * @returns {{threshold: number, damagePerInteraction: number}}
 *   Normalised durability rules.
 */
export function resolveSquashingConfiguration({
  values,
  fallbackValues,
  contextLabel
}) {
  if (!isPlainObject(values)) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel} requires a plain configuration or preset object.`
    );
  }

  const squashing =
    isPlainObject(
      values.squashing
    )
      ? values.squashing
      : fallbackValues?.squashing;

  return validateSquashingConfiguration({
    squashing,
    contextLabel
  });
}

/**
 * Validate generic squish-durability rules.
 *
 * Threshold must be positive. Damage may be zero, explicitly representing
 * squish immunity while preserving interaction detection.
 *
 * @param {object} options - Validation values.
 * @returns {{threshold: number, damagePerInteraction: number}}
 *   Normalised durability rules.
 */
function validateSquashingConfiguration({
  squashing,
  contextLabel
}) {
  if (!isPlainObject(squashing)) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} requires a squashing configuration.`
    );
  }

  const threshold =
    normalisePositiveInteger(
      squashing.threshold,
      `${contextLabel}.squashing.threshold`
    );

  const damagePerInteraction =
    normaliseNonNegativeInteger(
      squashing.damagePerInteraction,
      `${contextLabel}.squashing.damagePerInteraction`
    );

  return {
    threshold,
    damagePerInteraction
  };
}

/**
 * Validate current durability progress for one lifecycle.
 *
 * @param {unknown} value - Candidate progress.
 * @param {number} threshold - Positive threshold.
 * @param {string} contextLabel - Human-readable context.
 * @returns {number} Valid progress.
 */
export function normaliseSquishProgress(
  value,
  threshold,
  contextLabel
) {
  const progress =
    normaliseNonNegativeInteger(
      value,
      contextLabel
    );

  if (
    progress >
    threshold
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} cannot exceed the squish threshold ${threshold}.`
    );
  }

  return progress;
}

/**
 * Validate one critter death-frame configuration.
 *
 * @param {object} options - Death validation values.
 */
export function validateDeathConfiguration({
  death,
  frameCount,
  animation = null,
  contextLabel
}) {
  if (!isPlainObject(death)) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} requires a death configuration.`
    );
  }

  const frameMode =
    death.frameMode;

  if (
    !Object.values(
      DEATH_FRAME_MODES
    ).includes(
      frameMode
    )
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} has an unsupported death-frame mode: ${String(frameMode)}`
    );
  }

  if (
    frameMode ===
    DEATH_FRAME_MODES.CURRENT
  ) {
    return;
  }

  const deathFrameSetId =
    normaliseOptionalString(
      death.frameSetId
    );

  const targetFrameCount =
    deathFrameSetId
      ? resolveAnimationFrameSetFrameCount({
          animation,
          frameSetId:
            deathFrameSetId,
          contextLabel:
            `${contextLabel}.death.frameSetId`
        })
      : frameCount;

  if (
    frameMode ===
    DEATH_FRAME_MODES.FRAME_SET &&
    !deathFrameSetId
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} uses frame-set death mode without a valid death.frameSetId.`
    );
  }

  const frameIndex =
    frameMode ===
      DEATH_FRAME_MODES.FRAME_SET &&
    death.frameIndex ===
      undefined
      ? 0
      : death.frameIndex;

  if (
    !Number.isInteger(
      frameIndex
    )
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} uses ${frameMode} death-frame mode without a valid integer frame index.`
    );
  }

  if (
    frameIndex < 0 ||
    frameIndex >=
      targetFrameCount
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} death frame ${frameIndex} is outside the ${deathFrameSetId ? `"${deathFrameSetId}" frame-set` : "populated frame"} range 0-${targetFrameCount - 1}.`
    );
  }
}

/**
 * Validate a two-value numeric range.
 *
 * @param {object} options - Range validation values.
 */
function validateNumericRange({
  value,
  contextLabel,
  minimumAllowed,
  maximumAllowed
}) {
  if (
    !Array.isArray(
      value
    ) ||
    value.length !== 2
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} must contain exactly two numeric values.`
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
    )
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} must contain finite numeric values.`
    );
  }

  if (
    minimum <
      minimumAllowed ||
    maximum >
      maximumAllowed
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} is outside the permitted range ${minimumAllowed}-${maximumAllowed}.`
    );
  }

  if (
    minimum >
    maximum
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} minimum exceeds its maximum.`
    );
  }
}

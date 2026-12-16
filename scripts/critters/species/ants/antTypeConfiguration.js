// scripts/critters/species/ants/antTypeConfiguration.js
// Purpose: Validate ant movement configuration and describe render variants.

import {
  MODULE_TITLE
} from "../../../module/moduleConstants.js";

import {
  DEATH_FRAME_MODES
} from "../../base/CritterType.js";

import {
  validateNumericRange,
  validateProbability,
  validatePositiveInteger,
  validateIntegerAtLeast,
  validatePositiveNumber,
  validateNonNegativeNumber,
  normaliseRequiredIdentifier
} from "./antTypeValues.js";

/**
 * Stable identifier shared by every ant preset.
 */
export const ANT_CRITTER_TYPE_ID =
  "ant";

/**
 * Shared ant behaviour profile used by every built-in ant render variant.
 */
export const ANT_BEHAVIOR_PROFILE_ID =
  "ant-forager";

/**
 * Validate all ant-specific movement and trail configuration.
 *
 * @param {object} values - Ant type configuration or completed preset.
 * @param {string} contextLabel - Human-readable error context.
 */
export function validateAntConfiguration(
  values,
  contextLabel
) {
  if (
    values.typeId !==
    ANT_CRITTER_TYPE_ID
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} must use typeId "${ANT_CRITTER_TYPE_ID}".`
    );
  }

  if (
    values.death?.frameMode !==
    DEATH_FRAME_MODES.CURRENT
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} must use current-frame death behaviour.`
    );
  }

  const behaviorProfile =
    normaliseRequiredIdentifier(
      values.behaviorProfile,
      `${contextLabel}.behaviorProfile`
    );

  if (
    behaviorProfile !==
      ANT_BEHAVIOR_PROFILE_ID
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel}.behaviorProfile must be "${ANT_BEHAVIOR_PROFILE_ID}".`
    );
  }

  validateAntBaseSpeedConfiguration(
    values,
    contextLabel
  );

  validateNumericRange({
    value:
      values.turnRateRange,

    contextLabel:
      `${contextLabel}.turnRateRange`,

    minimumAllowed: 0,
    allowMinimumZero: true
  });

  validateNumericRange({
    value:
      values.pauseRangeMs,

    contextLabel:
      `${contextLabel}.pauseRangeMs`,

    minimumAllowed: 0,
    allowMinimumZero: true
  });

  validateProbability(
    values.pauseChancePerSecond,
    `${contextLabel}.pauseChancePerSecond`
  );

  validateNumericRange({
    value:
      values.wanderDurationRangeMs,

    contextLabel:
      `${contextLabel}.wanderDurationRangeMs`,

    minimumAllowed: 0,
    allowMinimumZero: true
  });

  validateNumericRange({
    value:
      values.trailSeekDurationRangeMs,

    contextLabel:
      `${contextLabel}.trailSeekDurationRangeMs`,

    minimumAllowed: 0,
    allowMinimumZero: true
  });

  validateNumericRange({
    value:
      values.trailDurationRangeMs,

    contextLabel:
      `${contextLabel}.trailDurationRangeMs`,

    minimumAllowed: 0,
    allowMinimumZero: true
  });

  validateNumericRange({
    value:
      values.trailExitDurationRangeMs,

    contextLabel:
      `${contextLabel}.trailExitDurationRangeMs`,

    minimumAllowed: 0,
    allowMinimumZero: true
  });

  validateNumericRange({
    value:
      values.trailOffsetRangePx,

    contextLabel:
      `${contextLabel}.trailOffsetRangePx`,

    minimumAllowed:
      Number.NEGATIVE_INFINITY,

    allowMinimumZero: true
  });

  validatePositiveInteger(
    values.trailCount,
    `${contextLabel}.trailCount`
  );

  validateIntegerAtLeast({
    value:
      values.trailSampleCount,

    minimum: 2,

    contextLabel:
      `${contextLabel}.trailSampleCount`
  });

  validateNonNegativeNumber(
    values.trailSearchDistancePx,
    `${contextLabel}.trailSearchDistancePx`
  );

  validateNonNegativeNumber(
    values.trailJoinDistancePx,
    `${contextLabel}.trailJoinDistancePx`
  );

  validatePositiveNumber(
    values.trailSeekTurnRate,
    `${contextLabel}.trailSeekTurnRate`
  );

  validatePositiveNumber(
    values.trailFollowSpeedMultiplier,
    `${contextLabel}.trailFollowSpeedMultiplier`
  );

  validateNonNegativeNumber(
    values.trailExitAngleRange,
    `${contextLabel}.trailExitAngleRange`
  );

  if (
    values.trailExitAngleRange >
    Math.PI
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel}.trailExitAngleRange cannot exceed π radians.`
    );
  }

  if (
    values.movementModel !==
    "procedural-trails"
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} must use the "procedural-trails" movement model.`
    );
  }

  if (
    values.boundaryMode !==
    "wrap"
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} must use the "wrap" boundary mode.`
    );
  }

  if (
    values.spriteRotationOffset !==
      undefined &&
    !Number.isFinite(
      Number(
        values.spriteRotationOffset
      )
    )
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel}.spriteRotationOffset must be finite when provided.`
    );
  }

}

/**
 * Create one plain render-variant descriptor for an ant preset.
 *
 * @param {object} options - Render variant values.
 * @returns {object} Plain render variant descriptor.
 */
export function createAntRenderVariant({
  id,
  label,
  texture
}) {
  return {
    id,
    kind:
      "color",
    label,
    texture
  };
}

/**
 * @param {string} variantId - Stable variant identifier.
 * @returns {string} Readable variant label.
 */
export function humaniseAntVariantId(
  variantId
) {
  return variantId
    .split(
      /[-_\s]+/u
    )
    .filter(
      Boolean
    )
    .map(
      (
        part
      ) =>
        `${part.charAt(0).toUpperCase()}${part.slice(1)}`
    )
    .join(
      " "
    );
}

/**
 * Validate the render-variant descriptor attached to an ant preset.
 *
 * @param {object} options - Validation values.
 */
export function validateAntPresetRenderVariant({
  preset,
  contextLabel
}) {
  if (
    !preset.renderVariant ||
    typeof preset.renderVariant !==
      "object" ||
    Array.isArray(
      preset.renderVariant
    )
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel}.renderVariant must be an object.`
    );
  }

  const variantId =
    normaliseRequiredIdentifier(
      preset.variant,
      `${contextLabel}.variant`
    );

  const texture =
    normaliseRequiredIdentifier(
      preset.texture,
      `${contextLabel}.texture`
    );

  const renderVariantId =
    normaliseRequiredIdentifier(
      preset.renderVariant.id,
      `${contextLabel}.renderVariant.id`
    );

  if (
    renderVariantId !==
      variantId
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel}.renderVariant.id must match ${contextLabel}.variant.`
    );
  }

  const renderVariantKind =
    normaliseRequiredIdentifier(
      preset.renderVariant.kind,
      `${contextLabel}.renderVariant.kind`
    );

  if (
    renderVariantKind !==
      "color"
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel}.renderVariant.kind must be "color".`
    );
  }

  normaliseRequiredIdentifier(
    preset.renderVariant.label,
    `${contextLabel}.renderVariant.label`
  );

  const renderVariantTexture =
    normaliseRequiredIdentifier(
      preset.renderVariant.texture,
      `${contextLabel}.renderVariant.texture`
    );

  if (
    renderVariantTexture !==
      texture
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel}.renderVariant.texture must match ${contextLabel}.texture.`
    );
  }
}

/**
 * Validate the shared ant base speed configuration.
 *
 * @param {object} values - Ant type configuration or completed preset.
 * @param {string} contextLabel - Human-readable error context.
 */
function validateAntBaseSpeedConfiguration(
  values,
  contextLabel
) {
  if (
    Number.isFinite(
      Number(
        values.baseSpeedPxPerSecond
      )
    ) &&
    Number(
      values.baseSpeedPxPerSecond
    ) > 0
  ) {
    return;
  }

  throw new Error(
    `${MODULE_TITLE} | ${contextLabel}.baseSpeedPxPerSecond must be a positive finite number.`
  );
}

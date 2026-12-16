// scripts/data/critterDataContracts.js

import {
  CRITTER_RENDER_DEPTH_BANDS,
  CRITTER_RENDER_LAYER_MODES,
  MODULE_TITLE
} from "../module/moduleConstants.js";

import {
  normaliseSpriteRotationOffsetFields
} from "./spriteRotationOffsetData.js";

import {
  validateTimeActivityConfigurationContract
} from "../time/activitySchedule.js";

import {
  assertBoolean,
  assertFiniteNumber,
  assertJsonArray,
  assertJsonObject,
  assertNonNegativeInteger,
  assertNonNegativeNumber,
  assertNumberInRange,
  assertNumberRange,
  assertOptionalString,
  assertPositiveInteger,
  assertPositiveNumber,
  assertRequiredString
} from "./jsonData.js";

const MODULE_ASSET_PREFIX =
  "modules/ambient-critters/";

const POPULATION_INTENSITIES =
  Object.freeze([
    "sparse",
    "light",
    "moderate",
    "heavy",
    "swarming",
    "infested"
  ]);

/**
 * Validate ant type tuning loaded from JSON.
 *
 * @param {unknown} data - Candidate ant type configuration.
 * @returns {object} The validated configuration object.
 */
export function validateAntTypeConfiguration(
  data
) {
  const config =
    assertJsonObject(
      data,
      "ant type data"
    );

  validateSpriteSheetFields(
    config,
    "ant type data"
  );

  validateTypeRenderAndMovementDefaults(
    config,
    "ant type data"
  );

  validateWarmupFields(
    config,
    "ant type data"
  );

  validateMotivationFields(
    config,
    "ant type data"
  );

  assertRequiredString(
    config.behaviorProfile,
    "ant type data.behaviorProfile"
  );

  validateTimeActivityConfigurationContract({
    values:
      config,
    contextLabel:
      "ant type data"
  });

  validateSquashingFields(
    config,
    "ant type data"
  );

  validateSquishableField(
    config,
    "ant type data"
  );

  validateDensityPopulationFields(
    config,
    "ant type data"
  );

  assertNumberRange(
    config.scaleRange,
    "ant type data.scaleRange",
    {
      minimum:
        0
    }
  );

  assertNumberRange(
    config.opacityRange,
    "ant type data.opacityRange",
    {
      minimum:
        0,

      maximum:
        1
    }
  );

  normaliseSpriteRotationOffsetFields({
    values:
      config,
    contextLabel:
      "ant type data"
  });

  assertFiniteNumber(
    config.spriteRotationOffset,
    "ant type data.spriteRotationOffset"
  );

  assertJsonObject(
    config.death,
    "ant type data.death"
  );

  assertRequiredString(
    config.death.frameMode,
    "ant type data.death.frameMode"
  );

  validateTypeTrailDisturbanceFields(
    config,
    "ant type data"
  );

  validateAntMovementFields(
    config
  );

  return config;
}

/**
 * Validate cockroach type tuning loaded from JSON.
 *
 * @param {unknown} data - Candidate cockroach type configuration.
 * @returns {object} The validated configuration object.
 */
export function validateCockroachTypeConfiguration(
  data
) {
  const config =
    assertJsonObject(
      data,
      "cockroach type data"
    );

  validateModuleAssetPath(
    config.texture,
    "cockroach type data.texture"
  );

  validateSpriteSheetFields(
    config,
    "cockroach type data"
  );

  validateTypeRenderAndMovementDefaults(
    config,
    "cockroach type data"
  );

  validateWalkingFrames(
    config.walkingFrames,
    config.frameCount,
    "cockroach type data.walkingFrames"
  );

  validateStringMap(
    config.animationFrameModes,
    "cockroach type data.animationFrameModes"
  );

  validateStringMap(
    config.visualStates,
    "cockroach type data.visualStates"
  );

  assertNonNegativeInteger(
    config.idleFrameIndex,
    "cockroach type data.idleFrameIndex"
  );

  if (
    config.idleFrameIndex >=
      config.frameCount
  ) {
    throw new Error(
      `${MODULE_TITLE} | cockroach type data.idleFrameIndex must be less than cockroach type data.frameCount.`
    );
  }

  validateWarmupFields(
    config,
    "cockroach type data"
  );

  validateMotivationFields(
    config,
    "cockroach type data"
  );

  validateDensityPopulationFields(
    config,
    "cockroach type data"
  );

  validateTimeActivityConfigurationContract({
    values:
      config,
    contextLabel:
      "cockroach type data"
  });

  validateSquashingFields(
    config,
    "cockroach type data"
  );

  assertPositiveNumber(
    config.baseSpeedPxPerSecond,
    "cockroach type data.baseSpeedPxPerSecond"
  );

  assertNumberRange(
    config.scaleRange,
    "cockroach type data.scaleRange",
    {
      minimum:
        0
    }
  );

  assertNumberRange(
    config.opacityRange,
    "cockroach type data.opacityRange",
    {
      minimum:
        0,

      maximum:
        1
    }
  );

  assertPositiveNumber(
    config.turnRateRadiansPerSecond,
    "cockroach type data.turnRateRadiansPerSecond"
  );

  validateCockroachBehaviourFields(
    config
  );

  validateSquishableField(
    config,
    "cockroach type data"
  );

  return config;
}

/**
 * Validate butterfly type tuning loaded from JSON.
 *
 * @param {unknown} data - Candidate butterfly type configuration.
 * @returns {object} The validated configuration object.
 */
export function validateButterflyTypeConfiguration(
  data
) {
  return validateLightweightFlightTypeConfiguration(
    data,
    "butterfly type data"
  );
}

/**
 * Validate moth type tuning loaded from JSON.
 *
 * Moths use the shared lightweight flight contract plus light-orbit tuning.
 *
 * @param {unknown} data - Candidate moth type configuration.
 * @returns {object} The validated configuration object.
 */
export function validateMothTypeConfiguration(
  data
) {
  const config =
    validateLightweightFlightTypeConfiguration(
      data,
      "moth type data"
    );

  validateMothBehaviourFields(
    config
  );

  return config;
}

/**
 * Validate fly type tuning loaded from JSON.
 *
 * Flies use the shared lightweight flight contract plus independent actor
 * attraction, orbit, and darting tuning.
 *
 * @param {unknown} data - Candidate fly type configuration.
 * @returns {object} The validated configuration object.
 */
export function validateFlyTypeConfiguration(
  data
) {
  const config =
    validateLightweightFlightTypeConfiguration(
      data,
      "fly type data"
    );

  validateFlyBehaviourFields(
    config
  );

  return config;
}

/**
 * Validate firefly type tuning loaded from JSON.
 *
 * Fireflies use docile independent flight and never consume token disturbance
 * fields in their behaviour. The current MobileSpriteCritterType base still
 * validates the shared flee-field shape for every mobile sprite type, so the
 * firefly JSON retains harmless compatibility values for those fields.
 *
 * @param {unknown} data - Candidate firefly type configuration.
 * @returns {object} The validated configuration object.
 */
export function validateFireflyTypeConfiguration(
  data
) {
  return validateLightweightFlightTypeConfiguration(
    data,
    "firefly type data"
  );
}

/**
 * Validate fish type tuning loaded from JSON.
 *
 * Fish currently use the shared lightweight movement contract with
 * species-owned smooth-swim and schooling weights.
 *
 * @param {unknown} data - Candidate fish type configuration.
 * @returns {object} The validated configuration object.
 */
export function validateFishTypeConfiguration(
  data
) {
  const config =
    validateLightweightFlightTypeConfiguration(
      data,
      "fish type data"
    );

  validateFishBehaviourFields(
    config
  );

  return config;
}

/**
 * Validate small-bird type tuning loaded from JSON.
 *
 * Birds use the lightweight flight movement contract plus their own
 * fly/walk foraging fields. Larger birds can diverge behind a separate profile.
 *
 * @param {unknown} data - Candidate bird type configuration.
 * @returns {object} The validated configuration object.
 */
export function validateBirdTypeConfiguration(
  data
) {
  const config =
    validateLightweightFlightTypeConfiguration(
      data,
      "bird type data"
    );

  assertRequiredString(
    config.behaviorProfile,
    "bird type data.behaviorProfile"
  );

  if (
    config.behaviorProfile !==
      "small-bird-forager"
  ) {
    throw new Error(
      `${MODULE_TITLE} | bird type data.behaviorProfile must be "small-bird-forager".`
    );
  }

  validateBirdBehaviourFields(
    config
  );

  return config;
}

/**
 * Validate spider type tuning loaded from JSON.
 *
 * Spiders use the lightweight mobile-sprite contract plus wall/corner waiting
 * and ant-predation fields.
 *
 * @param {unknown} data - Candidate spider type configuration.
 * @returns {object} The validated configuration object.
 */
export function validateSpiderTypeConfiguration(
  data
) {
  const config =
    validateLightweightFlightTypeConfiguration(
      data,
      "spider type data"
    );

  assertRequiredString(
    config.behaviorProfile,
    "spider type data.behaviorProfile"
  );

  if (
    config.behaviorProfile !==
      "wall-stalking-spider"
  ) {
    throw new Error(
      `${MODULE_TITLE} | spider type data.behaviorProfile must be "wall-stalking-spider".`
    );
  }

  validateSpiderBehaviourFields(
    config
  );

  return config;
}

/**
 * Validate bat type tuning loaded from JSON.
 *
 * @param {unknown} data - Candidate bat type configuration.
 * @returns {object} The validated configuration object.
 */
export function validateBatTypeConfiguration(
  data
) {
  const config =
    assertJsonObject(
      data,
      "bat type data"
    );

  validateSpriteSheetFields(
    config,
    "bat type data"
  );

  validateTypeRenderAndMovementDefaults(
    config,
    "bat type data"
  );

  validateWarmupFields(
    config,
    "bat type data"
  );

  validateMotivationFields(
    config,
    "bat type data"
  );

  validateTimeActivityConfigurationContract({
    values:
      config,
    contextLabel:
      "bat type data"
  });

  validateSquashingFields(
    config,
    "bat type data"
  );

  validateSquishableField(
    config,
    "bat type data"
  );

  validateDensityPopulationFields(
    config,
    "bat type data"
  );

  assertNumberRange(
    config.scaleRange,
    "bat type data.scaleRange",
    {
      minimum:
        0
    }
  );

  assertNumberRange(
    config.opacityRange,
    "bat type data.opacityRange",
    {
      minimum:
        0,

      maximum:
        1
    }
  );

  normaliseSpriteRotationOffsetFields({
    values:
      config,
    contextLabel:
      "bat type data"
  });

  assertFiniteNumber(
    config.spriteRotationOffset,
    "bat type data.spriteRotationOffset"
  );

  assertJsonObject(
    config.death,
    "bat type data.death"
  );

  assertRequiredString(
    config.death.frameMode,
    "bat type data.death.frameMode"
  );

  validateBatBehaviourFields(
    config
  );

  return config;
}

/**
 * Validate built-in preset definitions loaded from JSON.
 *
 * @param {unknown} definitions - Candidate preset definitions.
 * @param {object} options - Validation options.
 * @param {string} options.speciesLabel - Human-readable species label.
 * @param {boolean} [options.requireTrailDisturbance=false]
 *   Whether every preset must include trail disturbance tuning.
 * @returns {object[]} The validated definitions.
 */
export function validateCritterPresetDefinitions(
  definitions,
  {
    speciesLabel,
    requireTrailDisturbance = false
  }
) {
  const validSpeciesLabel =
    assertRequiredString(
      speciesLabel,
      "speciesLabel"
    );

  const presetDefinitions =
    assertJsonArray(
      definitions,
      `built-in ${validSpeciesLabel} preset data`
    );

  if (
    presetDefinitions.length ===
      0
  ) {
    throw new Error(
      `${MODULE_TITLE} | Built-in ${validSpeciesLabel} preset data cannot be empty.`
    );
  }

  const seenPresetIds =
    new Set();

  const seenVariants =
    new Set();

  for (
    let index = 0;
    index < presetDefinitions.length;
    index += 1
  ) {
    const contextLabel =
      `built-in ${validSpeciesLabel} preset data[${index}]`;

    const definition =
      assertJsonObject(
        presetDefinitions[index],
        contextLabel
      );

    const presetId =
      assertRequiredString(
        definition.id,
        `${contextLabel}.id`
      );

    assertUniqueValue({
      seenValues:
        seenPresetIds,

      value:
        presetId,

      contextLabel:
        `Built-in ${validSpeciesLabel} preset ID`
    });

    assertRequiredString(
      definition.label,
      `${contextLabel}.label`
    );

    const variant =
      assertRequiredString(
        definition.variant,
        `${contextLabel}.variant`
      );

    assertUniqueValue({
      seenValues:
        seenVariants,

      value:
        variant,

      contextLabel:
        `Built-in ${validSpeciesLabel} preset variant`
    });

    validateModuleAssetPath(
      definition.texture,
      `${contextLabel}.texture`
    );

    assertOptionalString(
      definition.populationId,
      `${contextLabel}.populationId`
    );

    normaliseSpriteRotationOffsetFields({
      values:
        definition,
      contextLabel,
      allowMissing:
        true
    });

    normaliseAnimationFrameSetSpriteRotationOffsets({
      values:
        definition,
      contextLabel
    });

    if (
      definition.rendering !==
        undefined &&
      definition.rendering !==
        null
    ) {
      assertJsonObject(
        definition.rendering,
        `${contextLabel}.rendering`
      );
    }

    if (
      definition.trailDisturbance ===
        undefined ||
      definition.trailDisturbance ===
        null
    ) {
      if (
        requireTrailDisturbance
      ) {
        throw new Error(
          `${MODULE_TITLE} | ${contextLabel}.trailDisturbance is required.`
        );
      }

      continue;
    }

    validatePresetTrailDisturbance(
      definition.trailDisturbance,
      `${contextLabel}.trailDisturbance`
    );
  }

  return presetDefinitions;
}

function normaliseAnimationFrameSetSpriteRotationOffsets({
  values,
  contextLabel
}) {
  const frameSets =
    values?.animation?.frameSets;

  if (
    !frameSets ||
    typeof frameSets !==
      "object" ||
    Array.isArray(
      frameSets
    )
  ) {
    return;
  }

  for (const [
    frameSetId,
    frameSet
  ] of Object.entries(
    frameSets
  )) {
    if (
      !frameSet ||
      typeof frameSet !==
        "object" ||
      Array.isArray(
        frameSet
      )
    ) {
      continue;
    }

    normaliseSpriteRotationOffsetFields({
      values:
        frameSet,
      contextLabel:
        `${contextLabel}.animation.frameSets.${frameSetId}`,
      allowMissing:
        true
    });
  }
}

function validateLightweightFlightTypeConfiguration(
  data,
  contextLabel,
  {
    requireTokenDisturbanceFields =
      true
  } = {}
) {
  const config =
    assertJsonObject(
      data,
      contextLabel
    );

  validateSpriteSheetFields(
    config,
    contextLabel
  );

  validateTypeRenderAndMovementDefaults(
    config,
    contextLabel
  );

  validateWarmupFields(
    config,
    contextLabel
  );

  validateMotivationFields(
    config,
    contextLabel
  );

  validateTimeActivityConfigurationContract({
    values:
      config,
    contextLabel
  });

  validateSquashingFields(
    config,
    contextLabel
  );

  validateSquishableField(
    config,
    contextLabel
  );

  validateDensityPopulationFields(
    config,
    contextLabel
  );

  assertNumberRange(
    config.scaleRange,
    `${contextLabel}.scaleRange`,
    {
      minimum:
        0
    }
  );

  assertNumberRange(
    config.opacityRange,
    `${contextLabel}.opacityRange`,
    {
      minimum:
        0,

      maximum:
        1
    }
  );

  normaliseSpriteRotationOffsetFields({
    values:
      config,
    contextLabel
  });

  assertFiniteNumber(
    config.spriteRotationOffset,
    `${contextLabel}.spriteRotationOffset`
  );

  assertJsonObject(
    config.death,
    `${contextLabel}.death`
  );

  assertRequiredString(
    config.death.frameMode,
    `${contextLabel}.death.frameMode`
  );

  validateFlightBehaviourFields(
    config,
    contextLabel,
    {
      requireTokenDisturbanceFields
    }
  );

  return config;
}

function validateSpriteSheetFields(
  config,
  contextLabel
) {
  assertPositiveInteger(
    config.columns,
    `${contextLabel}.columns`
  );

  assertPositiveInteger(
    config.rows,
    `${contextLabel}.rows`
  );

  assertPositiveInteger(
    config.frameCount,
    `${contextLabel}.frameCount`
  );

  validateAnimationFrameSetFpsField(
    config,
    contextLabel
  );

  validateAnimationFrameSetOptions(
    config,
    contextLabel
  );
}

function validateTypeRenderAndMovementDefaults(
  config,
  contextLabel
) {
  validateCritterClassification(
    config.classification,
    `${contextLabel}.classification`
  );

  const defaultRendering =
    assertJsonObject(
      config.defaultRendering,
      `${contextLabel}.defaultRendering`
    );

  validateSupportedStringValue({
    value:
      defaultRendering.layerMode,

    supportedValues:
      Object.values(
        CRITTER_RENDER_LAYER_MODES
      ),

    contextLabel:
      `${contextLabel}.defaultRendering.layerMode`
  });

  validateSupportedStringValue({
    value:
      defaultRendering.depthBand,

    supportedValues:
      Object.values(
        CRITTER_RENDER_DEPTH_BANDS
      ),

    contextLabel:
      `${contextLabel}.defaultRendering.depthBand`
  });

  assertFiniteNumber(
    defaultRendering.zIndex,
    `${contextLabel}.defaultRendering.zIndex`
  );

  assertFiniteNumber(
    defaultRendering.depthOffset,
    `${contextLabel}.defaultRendering.depthOffset`
  );

  if (
    config.webCaptureEligible !==
      undefined &&
    config.webCaptureEligible !==
      null
  ) {
    assertBoolean(
      config.webCaptureEligible,
      `${contextLabel}.webCaptureEligible`
    );
  }

  const scaleSpeed =
    assertJsonObject(
      config.scaleSpeed,
      `${contextLabel}.scaleSpeed`
    );

  assertNonNegativeNumber(
    scaleSpeed.exponent,
    `${contextLabel}.scaleSpeed.exponent`
  );

  const minimumMultiplier =
    assertPositiveNumber(
      scaleSpeed.minimumMultiplier,
      `${contextLabel}.scaleSpeed.minimumMultiplier`
    );

  const maximumMultiplier =
    assertPositiveNumber(
      scaleSpeed.maximumMultiplier,
      `${contextLabel}.scaleSpeed.maximumMultiplier`
    );

  if (
    minimumMultiplier >
      maximumMultiplier
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel}.scaleSpeed.maximumMultiplier cannot be lower than ${contextLabel}.scaleSpeed.minimumMultiplier.`
    );
  }
}

function validateCritterClassification(
  value,
  contextLabel
) {
  const classification =
    assertJsonObject(
      value,
      contextLabel
    );

  assertRequiredString(
    classification.categoryId,
    `${contextLabel}.categoryId`
  );

  assertRequiredString(
    classification.categoryLabel,
    `${contextLabel}.categoryLabel`
  );

  assertBoolean(
    classification.grouped,
    `${contextLabel}.grouped`
  );

  assertNonNegativeInteger(
    classification.categoryOrder,
    `${contextLabel}.categoryOrder`
  );

  assertNonNegativeInteger(
    classification.typeOrder,
    `${contextLabel}.typeOrder`
  );
}

function validateSupportedStringValue({
  value,
  supportedValues,
  contextLabel
}) {
  const normalisedValue =
    assertRequiredString(
      value,
      contextLabel
    );

  if (
    !supportedValues.includes(
      normalisedValue
    )
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} must be one of: ${supportedValues.join(", ")}.`
    );
  }
}

function validateAnimationFrameSetFpsField(
  config,
  contextLabel
) {
  if (
    config.animationFps !==
      undefined &&
    config.animationFps !==
      null
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel}.animationFps is no longer supported; use animation.frameSets.<id>.fps.`
    );
  }

  const frameSets =
    config.animation?.frameSets;

  if (
    !frameSets ||
    typeof frameSets !==
      "object" ||
    Array.isArray(
      frameSets
    )
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel}.animation.frameSets is required.`
    );
  }

  const defaultFrameSetId =
    typeof config.animation?.defaultFrameSetId ===
      "string" &&
    config.animation.defaultFrameSetId.trim().length >
      0
      ? config.animation.defaultFrameSetId.trim()
      : Object.keys(
          frameSets
        )[0];

  if (
    !defaultFrameSetId ||
    !Object.prototype.hasOwnProperty.call(
      frameSets,
      defaultFrameSetId
    )
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel}.animation.defaultFrameSetId must reference an animation frame set.`
    );
  }

  assertPositiveNumber(
    frameSets[defaultFrameSetId]?.fps,
    `${contextLabel}.animation.frameSets.${defaultFrameSetId}.fps`
  );
}

function validateAnimationFrameSetOptions(
  config,
  contextLabel
) {
  if (
    config.omitTransparentBorders !==
      undefined &&
    config.omitTransparentBorders !==
      null
  ) {
    assertBoolean(
      config.omitTransparentBorders,
      `${contextLabel}.omitTransparentBorders`
    );
  }

  if (
    config.trimTopPixels !==
      undefined &&
    config.trimTopPixels !==
      null
  ) {
    assertNonNegativeInteger(
      config.trimTopPixels,
      `${contextLabel}.trimTopPixels`
    );
  }

  const frameSets =
    config.animation?.frameSets;

  if (
    !frameSets ||
    typeof frameSets !==
      "object" ||
    Array.isArray(
      frameSets
    )
  ) {
    return;
  }

  for (const [
    frameSetId,
    frameSet
  ] of Object.entries(
    frameSets
  )) {
    if (
      frameSet &&
      typeof frameSet ===
        "object" &&
      !Array.isArray(
        frameSet
      )
    ) {
      normaliseSpriteRotationOffsetFields({
        values:
          frameSet,
        contextLabel:
          `${contextLabel}.animation.frameSets.${frameSetId}`,
        allowMissing:
          true
      });
    }

    if (
      frameSet?.trimTopPixels !==
        undefined &&
      frameSet?.trimTopPixels !==
        null
    ) {
      assertNonNegativeInteger(
        frameSet.trimTopPixels,
        `${contextLabel}.animation.frameSets.${frameSetId}.trimTopPixels`
      );
    }

    if (
      frameSet?.omitTransparentBorders ===
        undefined ||
      frameSet?.omitTransparentBorders ===
        null
    ) {
      continue;
    }

    assertBoolean(
      frameSet.omitTransparentBorders,
      `${contextLabel}.animation.frameSets.${frameSetId}.omitTransparentBorders`
    );
  }
}

function validateWarmupFields(
  config,
  contextLabel
) {
  assertBoolean(
    config.warmupEnabled,
    `${contextLabel}.warmupEnabled`
  );

  assertNonNegativeNumber(
    config.warmupDurationSeconds,
    `${contextLabel}.warmupDurationSeconds`
  );

  assertPositiveNumber(
    config.warmupStepMs,
    `${contextLabel}.warmupStepMs`
  );

  assertPositiveInteger(
    config.warmupMaximumSteps,
    `${contextLabel}.warmupMaximumSteps`
  );

  if (
    config.warmupMaximumUpdates !==
      undefined &&
    config.warmupMaximumUpdates !==
      null
  ) {
    assertNonNegativeInteger(
      config.warmupMaximumUpdates,
      `${contextLabel}.warmupMaximumUpdates`
    );
  }
}

function validateMotivationFields(
  config,
  contextLabel
) {
  const motivation =
    assertJsonObject(
      config.motivation,
      `${contextLabel}.motivation`
    );

  assertRequiredString(
    motivation.profileId,
    `${contextLabel}.motivation.profileId`
  );
}

function validateSquashingFields(
  config,
  contextLabel
) {
  const squashing =
    assertJsonObject(
      config.squashing,
      `${contextLabel}.squashing`
    );

  assertPositiveNumber(
    squashing.threshold,
    `${contextLabel}.squashing.threshold`
  );

  assertNonNegativeNumber(
    squashing.damagePerInteraction,
    `${contextLabel}.squashing.damagePerInteraction`
  );
}

function validateSquishableField(
  config,
  contextLabel
) {
  assertBoolean(
    config.squishable,
    `${contextLabel}.squishable`
  );
}

function validatePopulationIntensityMap(
  value,
  contextLabel
) {
  const populationMap =
    assertJsonObject(
      value,
      contextLabel
    );

  for (
    const intensity of
    POPULATION_INTENSITIES
  ) {
    assertPositiveInteger(
      populationMap[intensity],
      `${contextLabel}.${intensity}`
    );
  }
}

function validateDensityPopulationFields(
  config,
  contextLabel
) {
  validatePopulationIntensityMap(
    config.populationDensityByIntensity,
    `${contextLabel}.populationDensityByIntensity`
  );

  if (
    config.populationByIntensity !==
      undefined &&
    config.populationByIntensity !==
      null
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel}.populationByIntensity is no longer supported; use ${contextLabel}.populationDensityByIntensity.`
    );
  }

  assertPositiveNumber(
    config.populationDensityReferenceAreaPx,
    `${contextLabel}.populationDensityReferenceAreaPx`
  );

  assertPositiveInteger(
    config.maximumStablePopulation,
    `${contextLabel}.maximumStablePopulation`
  );
}

function validateTypeTrailDisturbanceFields(
  config,
  contextLabel
) {
  assertPositiveNumber(
    config.squashTrailDisturbanceRadiusPx,
    `${contextLabel}.squashTrailDisturbanceRadiusPx`
  );

  assertNumberInRange(
    config.squashTrailDisturbanceStrengthLoss,
    `${contextLabel}.squashTrailDisturbanceStrengthLoss`,
    {
      minimum:
        0,

      maximum:
        1
    }
  );

  assertBoolean(
    config.squashTrailDisturbanceAddsInfluence,
    `${contextLabel}.squashTrailDisturbanceAddsInfluence`
  );

  assertPositiveNumber(
    config.squashTrailDisturbanceInfluenceRadiusPx,
    `${contextLabel}.squashTrailDisturbanceInfluenceRadiusPx`
  );

  assertNonNegativeNumber(
    config.squashTrailDisturbanceInfluenceMagnitude,
    `${contextLabel}.squashTrailDisturbanceInfluenceMagnitude`
  );

  assertNonNegativeNumber(
    config.squashTrailDisturbanceInfluenceDurationMs,
    `${contextLabel}.squashTrailDisturbanceInfluenceDurationMs`
  );
}

function validateAntMovementFields(
  config
) {
  assertPositiveNumber(
    config.baseSpeedPxPerSecond,
    "ant type data.baseSpeedPxPerSecond"
  );

  assertNumberRange(
    config.turnRateRange,
    "ant type data.turnRateRange",
    {
      minimum:
        0
    }
  );

  assertNumberInRange(
    config.pauseChancePerSecond,
    "ant type data.pauseChancePerSecond",
    {
      minimum:
        0,

      maximum:
        1
    }
  );

  assertNumberRange(
    config.pauseRangeMs,
    "ant type data.pauseRangeMs",
    {
      minimum:
        0
    }
  );

  assertRequiredString(
    config.movementModel,
    "ant type data.movementModel"
  );

  assertRequiredString(
    config.boundaryMode,
    "ant type data.boundaryMode"
  );

  validateNumberFields(
    config,
    "ant type data",
    [
      "trailCount",
      "trailPopulationPerTrail",
      "maximumTrailCount",
      "trailSampleCount",
      "trailSearchDistancePx",
      "trailJoinDistancePx",
      "trailSeekTurnRate",
      "trailFollowSpeedMultiplier",
      "trailExitAngleRange",
      "wallFollowOffsetPx",
      "wallFollowSpeedMultiplier",
      "wallReleaseAngleRange",
      "wallCollisionPaddingPx",
      "wallFollowTurnRate",
      "wallRecontactCooldownMs",
      "wallFollowDirectionLockMs",
      "wallFollowLostWallGraceMs",
      "wallJunctionDistancePx",
      "wallJunctionCollisionWindowMs",
      "wallJunctionContactDistancePx",
      "wallJunctionEscapeSpeedMultiplier",
      "wallJunctionEscapeAngleRange",
      "wallJunctionRecontactCooldownMs"
    ],
    assertPositiveNumber
  );

  validateNumberRanges(
    config,
    "ant type data",
    [
      "wanderDurationRangeMs",
      "trailSeekDurationRangeMs",
      "trailDurationRangeMs",
      "trailExitDurationRangeMs",
      "wallFollowDurationRangeMs",
      "wallJunctionEscapeDurationRangeMs"
    ],
    {
      minimum:
        0
    }
  );

  assertNumberRange(
    config.trailOffsetRangePx,
    "ant type data.trailOffsetRangePx"
  );
}

function validateCockroachBehaviourFields(
  config
) {
  validateNumberFields(
    config,
    "cockroach type data",
    [
      "idleMovementThresholdPx",
      "idleTwitchMinimumIntervalMs",
      "idleTwitchMaximumIntervalMs",
      "idleTwitchMinimumDurationMs",
      "idleTwitchMaximumDurationMs",
      "avoidanceRadiusPx",
      "avoidanceMinimumTokenMovementPx",
      "avoidanceMinimumTokenSpeedPxPerSecond",
      "avoidanceImpulseLifetimeMs",
      "avoidanceMemoryMs",
      "avoidanceSpeedMultiplier",
      "avoidanceDecelerationPerSecond",
      "avoidanceTurnRateMultiplier",
      "skitterWallFollowSpeedMultiplier",
      "crowdingRadiusPx",
      "crowdingThreshold",
      "crowdingWalkMultiplier",
      "crowdingTurnAwayStrength",
      "darknessSeekingRadiusPx",
      "darknessComfortRadiusPx",
      "darknessCheckIntervalMs",
      "darknessWalkMultiplier",
      "darknessTurnAwayStrength",
      "darknessTrapAcceptanceDelayMs",
      "darknessTrapAcceptanceDurationMs",
      "harbourageComfortRadiusPx",
      "harbourageReturnRadiusPx",
      "harbourageReturnTurnStrength",
      "harbourageHideContactDistancePx",
      "harbourageHideFadeOutDurationMs",
      "harbourageReemergeFadeInDurationMs",
      "harbouragePanicHideWallContactMemoryMs",
      "hitReactionDurationMs"
    ],
    assertPositiveNumber
  );

  validateNumberFields(
    config,
    "cockroach type data",
    [
      "avoidanceApproachAlignmentThreshold",
      "avoidanceSnapApproachAlignmentThreshold"
    ],
    assertFiniteNumber
  );

  validateNumberFields(
    config,
    "cockroach type data",
    [
      "loiterPauseChancePerSecond",
      "darknessSeekChancePerSecond",
      "harbourageReturnChancePerSecond",
      "harbourageHideChancePerSecond",
      "harbouragePanicHideChance"
    ],
    (value, contextLabel) =>
      assertNumberInRange(
        value,
        contextLabel,
        {
          minimum:
            0,

          maximum:
            1
        }
      )
  );

  validateBooleanFields(
    config,
    "cockroach type data",
    [
      "avoidMovingTokens",
      "skitterWallFollowEnabled",
      "crowdingEnabled",
      "darknessSeekingEnabled",
      "darknessSeekingDuringWarmup",
      "harbourageAttractionEnabled",
      "harbourageHideEnabled",
      "harbouragePanicHideEnabled"
    ]
  );

  validateNumberRanges(
    config,
    "cockroach type data",
    [
      "loiterPauseRangeMs",
      "loiterMoveBurstRangeMs",
      "crowdingBurstRangeMs",
      "darknessSeekBurstRangeMs",
      "harbourageReturnBurstRangeMs",
      "harbourageHiddenDurationRangeMs",
      "harbourageHideCooldownRangeMs"
    ],
    {
      minimum:
        0
    }
  );

  assertOrderedFields({
    lower:
      config.idleTwitchMinimumIntervalMs,

    upper:
      config.idleTwitchMaximumIntervalMs,

    lowerLabel:
      "cockroach type data.idleTwitchMinimumIntervalMs",

    upperLabel:
      "cockroach type data.idleTwitchMaximumIntervalMs"
  });

  assertOrderedFields({
    lower:
      config.idleTwitchMinimumDurationMs,

    upper:
      config.idleTwitchMaximumDurationMs,

    lowerLabel:
      "cockroach type data.idleTwitchMinimumDurationMs",

    upperLabel:
      "cockroach type data.idleTwitchMaximumDurationMs"
  });
}

function validateFlightBehaviourFields(
  config,
  contextLabel,
  {
    requireTokenDisturbanceFields =
      true
  } = {}
) {
  assertPositiveNumber(
    config.baseSpeedPxPerSecond,
    `${contextLabel}.baseSpeedPxPerSecond`
  );

  assertNumberRange(
    config.speedRange,
    `${contextLabel}.speedRange`,
    {
      minimum:
        0
    }
  );

  assertPositiveNumber(
    config.turnRateRadiansPerSecond,
    `${contextLabel}.turnRateRadiansPerSecond`
  );

  assertNumberInRange(
    config.pauseChancePerSecond,
    `${contextLabel}.pauseChancePerSecond`,
    {
      minimum:
        0,

      maximum:
        1
    }
  );

  assertNumberRange(
    config.pauseRangeMs,
    `${contextLabel}.pauseRangeMs`,
    {
      minimum:
        0
    }
  );

  assertRequiredString(
    config.boundaryMode,
    `${contextLabel}.boundaryMode`
  );

  assertNumberRange(
    config.steeringDurationRangeMs,
    `${contextLabel}.steeringDurationRangeMs`,
    {
      minimum:
        0
    }
  );

  assertNumberRange(
    config.steeringStrengthRange,
    `${contextLabel}.steeringStrengthRange`,
    {
      minimum:
        0
    }
  );

  assertNumberInRange(
    config.hoverChancePerSecond,
    `${contextLabel}.hoverChancePerSecond`,
    {
      minimum:
        0,

      maximum:
        1
    }
  );

  assertNumberRange(
    config.hoverDurationRangeMs,
    `${contextLabel}.hoverDurationRangeMs`,
    {
      minimum:
        0
    }
  );

  assertNonNegativeNumber(
    config.hoverSpeedMultiplier,
    `${contextLabel}.hoverSpeedMultiplier`
  );

  assertNumberRange(
    config.flutterFrequencyHzRange,
    `${contextLabel}.flutterFrequencyHzRange`,
    {
      minimum:
        0
    }
  );

  assertNumberRange(
    config.flutterRotationRadiansRange,
    `${contextLabel}.flutterRotationRadiansRange`,
    {
      minimum:
        0
    }
  );

  validateNumberFields(
    config,
    contextLabel,
    [
      "wallAvoidanceRadiusPx",
      "wallAvoidanceStrength"
    ],
    assertNonNegativeNumber
  );

  if (
    requireTokenDisturbanceFields !==
      true
  ) {
    return;
  }

  validateNumberFields(
    config,
    contextLabel,
    [
      "fleeRadiusPx",
      "fleeDurationMs",
      "fleeSpeedMultiplier",
      "fleeTurnRateMultiplier"
    ],
    assertPositiveNumber
  );

  validateNumberFields(
    config,
    contextLabel,
    [
      "fleeMinimumTokenMovementPx",
      "fleeMinimumTokenSpeedPxPerSecond"
    ],
    assertNonNegativeNumber
  );
}

function validateBirdBehaviourFields(
  config
) {
  if (
    config.columns !==
      3 ||
    config.rows !==
      8
  ) {
    throw new Error(
      `${MODULE_TITLE} | bird type data must describe the 3 by 8 LPC bird spritesheet.`
    );
  }

  validateExactFrameSetFrames({
    config,
    frameSetId:
      "flying",
    expectedFrames:
      [
        3,
        4,
        5
      ],
    contextLabel:
      "bird type data.animation.frameSets.flying.frames"
  });

  validateExactFrameSetFrames({
    config,
    frameSetId:
      "walking",
    expectedFrames:
      [
        18,
        19,
        20
      ],
    contextLabel:
      "bird type data.animation.frameSets.walking.frames"
  });

  assertNumberRange(
    config.flightDurationRangeMs,
    "bird type data.flightDurationRangeMs",
    {
      minimum:
        0
    }
  );

  assertNumberRange(
    config.groundDurationRangeMs,
    "bird type data.groundDurationRangeMs",
    {
      minimum:
        0
    }
  );

  assertNumberRange(
    config.groundIdleDurationRangeMs,
    "bird type data.groundIdleDurationRangeMs",
    {
      minimum:
        0
    }
  );

  assertNumberRange(
    config.groundGatherOffsetRangePx,
    "bird type data.groundGatherOffsetRangePx",
    {
      minimum:
        0
    }
  );

  assertNumberRange(
    config.groundGatherIdleDurationRangeMs,
    "bird type data.groundGatherIdleDurationRangeMs",
    {
      minimum:
        0
    }
  );

  assertNumberRange(
    config.orbitRadiusRangePx,
    "bird type data.orbitRadiusRangePx",
    {
      minimum:
        0
    }
  );

  assertNumberRange(
    config.orbitAngularSpeedRangeRadiansPerSecond,
    "bird type data.orbitAngularSpeedRangeRadiansPerSecond",
    {
      minimum:
        0
    }
  );

  validateNumberFields(
    config,
    "bird type data",
    [
      "landingChancePerSecond",
      "takeoffChancePerSecond",
      "groundIdleChancePerSecond",
      "groundGatherChancePerSecond"
    ],
    (value, contextLabel) =>
      assertNumberInRange(
        value,
        contextLabel,
        {
          minimum:
            0,

          maximum:
            1
        }
      )
  );

  validateNumberFields(
    config,
    "bird type data",
    [
      "groundSpeedMultiplier",
      "groundGatherSearchRadiusPx",
      "groundGatherArrivalRadiusPx",
      "groundGatherSpeedMultiplier",
      "flightSpeedMultiplier",
      "offscreenHardLimitPx",
      "orbitRadialCorrectionStrength",
      "groundPreyHuntRadiusPx",
      "groundPreyEatRadiusPx",
      "groundPreyHuntSpeedMultiplier",
      "groundPreyConsumedHiddenDurationMs",
      "flyingPreyHuntRadiusPx",
      "flyingPreyEatRadiusPx",
      "flyingPreyHuntSpeedMultiplier",
      "flyingPreyAvoidanceRadiusPx",
      "flyingPreyPeelAwayDurationMs",
      "flyingPreyConsumedHiddenDurationMs",
      "fedSatiatedDurationMs",
      "tokenApproachRadiusPx",
      "landingAvoidanceRadiusPx",
      "tokenApproachMinimumMovementPx",
      "tokenApproachMinimumSpeedPxPerSecond"
    ],
    assertNonNegativeNumber
  );

  validateStringArray(
    config.groundPreyTypeIds,
    "bird type data.groundPreyTypeIds"
  );

  validateStringArray(
    config.flyingPreyTypeIds,
    "bird type data.flyingPreyTypeIds"
  );
}

function validateSpiderBehaviourFields(
  config
) {
  if (
    config.columns !==
      10 ||
    config.rows !==
      5 ||
    config.frameCount !==
      10
  ) {
    throw new Error(
      `${MODULE_TITLE} | spider type data must describe the first row of the 10 by 5 LPC spider spritesheet.`
    );
  }

  validateExactFrameSetFrames({
    config,
    frameSetId:
      "walk",
    expectedFrames:
      [
        0,
        1,
        2,
        3,
        4,
        5,
        6,
        7,
        8,
        9
      ],
    contextLabel:
      "spider type data.animation.frameSets.walk.frames"
  });

  validateNumberFields(
    config,
    "spider type data",
    [
      "wallAttractionRadiusPx",
      "cornerAttractionRadiusPx",
      "webAttractionRadiusPx",
      "webWallMaximumDistancePx",
      "webBehaviourUpdateIntervalMs",
      "webDestructionFleeDurationMs",
      "webDestructionFleeSpeedMultiplier",
      "webDestructionFleeTurnRateMultiplier",
      "wallWaitDistancePx",
      "cornerWaitDistancePx",
      "preyHuntRadiusPx",
      "preyEatRadiusPx",
      "webCapturedPreyEatRadiusPx",
      "webCapturedPreyHuntRadiusPx",
      "preyHuntSpeedMultiplier"
    ],
    assertPositiveNumber
  );


  validateNumberFields(
    config,
    "spider type data",
    [
      "wallAttractionStrength",
      "cornerAttractionStrength",
      "webAttractionStrength",
      "webDepartureCooldownMs",
      "cornerDepartureCooldownMs",
      "preyConsumedHiddenDurationMs",
      "fedSatiatedDurationMs"
    ],
    assertNonNegativeNumber
  );

  validateNumberFields(
    config,
    "spider type data",
    [
      "wallWaitChancePerSecond",
      "cornerWaitChancePerSecond",
      "webLoiterContinuationChance"
    ],
    (value, contextLabel) =>
      assertNumberInRange(
        value,
        contextLabel,
        {
          minimum:
            0,

          maximum:
            1
        }
      )
  );

  assertNumberRange(
    config.wallWaitDurationRangeMs,
    "spider type data.wallWaitDurationRangeMs",
    {
      minimum:
        0
    }
  );

  assertNumberRange(
    config.webWaitDurationRangeMs,
    "spider type data.webWaitDurationRangeMs",
    {
      minimum:
        0
    }
  );

  assertNumberRange(
    config.cornerWaitDurationRangeMs,
    "spider type data.cornerWaitDurationRangeMs",
    {
      minimum:
        0
    }
  );

  validateBooleanFields(
    config,
    "spider type data",
    [
      "preferWebs"
    ]
  );

  validateStringArray(
    config.preyTypeIds,
    "spider type data.preyTypeIds"
  );

  if (config.wallDepartureCooldownMs !== undefined) {
    assertNonNegativeNumber(config.wallDepartureCooldownMs, "spider type data.wallDepartureCooldownMs");
  }
}

function validateMothBehaviourFields(
  config
) {
  validateNumberFields(
    config,
    "moth type data",
    [
      "lightAttractionRadiusPx",
      "lightOrbitRadiusPx",
      "lightOrbitReleaseRadiusPx",
      "lightOrbitSpeedMultiplier",
      "lightOrbitTurnRateMultiplier",
      "lightOrbitRadialCorrectionStrength"
    ],
    assertPositiveNumber
  );

  validateNumberFields(
    config,
    "moth type data",
    [
      "lightOrbitJitterChancePerSecond",
      "lightOrbitDirectionFlipChancePerSecond",
      "lightOrbitChaosRotationRadians",
      "lightOrbitEscapeChancePerSecond"
    ],
    assertNonNegativeNumber
  );

  assertNumberRange(
    config.lightOrbitJitterDurationRangeMs,
    "moth type data.lightOrbitJitterDurationRangeMs",
    {
      minimum:
        0
    }
  );

  assertNumberRange(
    config.lightOrbitJitterRadiansRange,
    "moth type data.lightOrbitJitterRadiansRange"
  );

  assertNumberRange(
    config.lightOrbitChaosFrequencyHzRange,
    "moth type data.lightOrbitChaosFrequencyHzRange",
    {
      minimum:
        0
    }
  );

  assertNumberRange(
    config.lightOrbitEscapeDurationRangeMs,
    "moth type data.lightOrbitEscapeDurationRangeMs",
    {
      minimum:
        0
    }
  );

  assertOrderedFields({
    lower:
      config.lightOrbitRadiusPx,

    upper:
      config.lightOrbitReleaseRadiusPx,

    lowerLabel:
      "moth type data.lightOrbitRadiusPx",

    upperLabel:
      "moth type data.lightOrbitReleaseRadiusPx"
  });
}

function validateFlyBehaviourFields(
  config
) {
  validateNumberFields(
    config,
    "fly type data",
    [
      "actorAttractionRadiusPx",
      "actorOrbitRadiusPx",
      "actorOrbitReleaseRadiusPx",
      "actorOrbitSpeedMultiplier",
      "actorOrbitTurnRateMultiplier",
      "actorOrbitRadialCorrectionStrength",
      "dartSpeedMultiplier",
      "dartTurnRateMultiplier"
    ],
    assertPositiveNumber
  );

  validateNumberFields(
    config,
    "fly type data",
    [
      "actorOrbitJitterChancePerSecond",
      "actorOrbitDirectionFlipChancePerSecond",
      "actorOrbitChaosRotationRadians",
      "actorOrbitEscapeChancePerSecond",
      "dartChancePerSecond"
    ],
    assertNonNegativeNumber
  );

  assertNumberRange(
    config.actorOrbitJitterDurationRangeMs,
    "fly type data.actorOrbitJitterDurationRangeMs",
    {
      minimum:
        0
    }
  );

  assertNumberRange(
    config.actorOrbitJitterRadiansRange,
    "fly type data.actorOrbitJitterRadiansRange"
  );

  assertNumberRange(
    config.actorOrbitChaosFrequencyHzRange,
    "fly type data.actorOrbitChaosFrequencyHzRange",
    {
      minimum:
        0
    }
  );

  assertNumberRange(
    config.actorOrbitEscapeDurationRangeMs,
    "fly type data.actorOrbitEscapeDurationRangeMs",
    {
      minimum:
        0
    }
  );

  assertNumberRange(
    config.actorTargetSearchDelayRangeMs,
    "fly type data.actorTargetSearchDelayRangeMs",
    {
      minimum:
        0
    }
  );

  assertNumberRange(
    config.dartDurationRangeMs,
    "fly type data.dartDurationRangeMs",
    {
      minimum:
        0
    }
  );

  assertNumberRange(
    config.dartRotationOffsetRangeRadians,
    "fly type data.dartRotationOffsetRangeRadians"
  );

  assertOrderedFields({
    lower:
      config.actorOrbitRadiusPx,

    upper:
      config.actorOrbitReleaseRadiusPx,

    lowerLabel:
      "fly type data.actorOrbitRadiusPx",

    upperLabel:
      "fly type data.actorOrbitReleaseRadiusPx"
  });
}

function validateFishBehaviourFields(
  config
) {
  validateNumberFields(
    config,
    "fish type data",
    [
      "schoolingRadiusPx",
      "schoolingSeparationRadiusPx",
      "disturbanceRadiusPx",
      "disturbanceScatterSpeedMultiplier",
      "disturbanceBallSpeedMultiplier",
      "disturbanceTurnRateMultiplier",
      "predatorChaseRadiusPx",
      "predatorChaseSpeedMultiplier",
      "predatorChaseTurnRateMultiplier"
    ],
    assertPositiveNumber
  );

  validateNumberFields(
    config,
    "fish type data",
    [
      "schoolingAlignmentStrength",
      "schoolingCohesionStrength",
      "schoolingSeparationStrength",
      "disturbanceScatterRandomnessRadians",
      "disturbanceBallCohesionStrength",
      "disturbanceBallThreatAvoidanceStrength"
    ],
    assertNonNegativeNumber
  );

  assertNumberInRange(
    config.disturbanceBallThreshold,
    "fish type data.disturbanceBallThreshold",
    {
      minimum:
        0,

      maximum:
        1
    }
  );

  validateBooleanFields(
    config,
    "fish type data",
    [
      "waterRegionRequired"
    ]
  );
}

function validateBatBehaviourFields(
  config
) {
  assertPositiveNumber(
    config.baseSpeedPxPerSecond,
    "bat type data.baseSpeedPxPerSecond"
  );

  assertNumberRange(
    config.speedRange,
    "bat type data.speedRange",
    {
      minimum:
        0
    }
  );

  assertPositiveNumber(
    config.turnRateRadiansPerSecond,
    "bat type data.turnRateRadiansPerSecond"
  );

  assertNumberInRange(
    config.pauseChancePerSecond,
    "bat type data.pauseChancePerSecond",
    {
      minimum:
        0,

      maximum:
        1
    }
  );

  assertNumberRange(
    config.pauseRangeMs,
    "bat type data.pauseRangeMs",
    {
      minimum:
        0
    }
  );

  assertRequiredString(
    config.boundaryMode,
    "bat type data.boundaryMode"
  );

  assertNumberRange(
    config.steeringDurationRangeMs,
    "bat type data.steeringDurationRangeMs",
    {
      minimum:
        0
    }
  );

  assertNumberRange(
    config.steeringStrengthRange,
    "bat type data.steeringStrengthRange",
    {
      minimum:
        0
    }
  );

  assertNumberRange(
    config.perchDurationRangeMs,
    "bat type data.perchDurationRangeMs",
    {
      minimum:
        0
    }
  );

  assertNumberInRange(
    config.roostPreferenceChance,
    "bat type data.roostPreferenceChance",
    {
      minimum:
        0,

      maximum:
        1
    }
  );

  validateNumberFields(
    config,
    "bat type data",
    [
      "perchWallOffsetPx",
      "perchWallEndpointPaddingPx",
      "glideArrivalRadiusPx",
      "glideFlutterAngleRadians",
      "glideFlutterSpeedVariation",
      "glideFlutterFadeDistancePx",
      "glideBankAngleRadians",
      "glideMomentumTurnRateMultiplier",
      "glideFlapChancePerSecond",
      "glideTurnFlapChancePerSecond",
      "glideTurnFlapThresholdRadians",
      "glideDartFlapChancePerSecond",
      "glideDartChancePerSecond",
      "navigationRouteLookaheadPx",
      "navigationRouteGridSizePx",
      "navigationRouteMaximumExpansions",
      "navigationRouteMaximumVisibilityPoints",
      "navigationRouteMaximumWaypoints",
      "navigationRoutePortalMaximumGapPx",
      "preyHuntRadiusPx",
      "preyForageRadiusPx",
      "preyEatRadiusPx",
      "preyConsumedHiddenDurationMs",
      "fedSatiatedDurationMs",
      "tokenApproachRadiusPx",
      "tokenApproachMinimumMovementPx",
      "tokenApproachMinimumSpeedPxPerSecond"
    ],
    assertNonNegativeNumber
  );

  validateNumberFields(
    config,
    "bat type data",
    [
      "glideTargetWallChance",
      "offscreenGlideChance"
    ],
    (value, contextLabel) =>
      assertNumberInRange(
        value,
        contextLabel,
        {
          minimum:
            0,

          maximum:
            1
        }
      )
  );

  assertBoolean(
    config.allowOffscreenGlide,
    "bat type data.allowOffscreenGlide"
  );

  validateStringArray(
    config.preyTypeIds,
    "bat type data.preyTypeIds"
  );

  assertNumberRange(
    config.offscreenGlideDistanceRangePx,
    "bat type data.offscreenGlideDistanceRangePx",
    {
      minimum:
        0
    }
  );

  assertNumberRange(
    config.glideFlutterFrequencyHzRange,
    "bat type data.glideFlutterFrequencyHzRange",
    {
      minimum:
        0
    }
  );

  assertNumberRange(
    config.glideDartDurationRangeMs,
    "bat type data.glideDartDurationRangeMs",
    {
      minimum:
        0
    }
  );

  assertNumberRange(
    config.glideDartSpeedMultiplierRange,
    "bat type data.glideDartSpeedMultiplierRange",
    {
      minimum:
        0
    }
  );

  assertNumberRange(
    config.glideDartHeadingJitterRadiansRange,
    "bat type data.glideDartHeadingJitterRadiansRange"
  );

  assertPositiveNumber(
    config.preyHuntSpeedMultiplier,
    "bat type data.preyHuntSpeedMultiplier"
  );
}

function validateWalkingFrames(
  value,
  frameCount,
  contextLabel
) {
  const walkingFrames =
    assertJsonArray(
      value,
      contextLabel
    );

  if (
    walkingFrames.length ===
      0
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} cannot be empty.`
    );
  }

  for (
    let index = 0;
    index < walkingFrames.length;
    index += 1
  ) {
    const frameIndex =
      assertNonNegativeInteger(
        walkingFrames[index],
        `${contextLabel}[${index}]`
      );

    if (
      frameIndex >=
        frameCount
    ) {
      throw new Error(
        `${MODULE_TITLE} | ${contextLabel}[${index}] must be less than cockroach type data.frameCount.`
      );
    }
  }
}

function validateExactFrameSetFrames({
  config,
  frameSetId,
  expectedFrames,
  contextLabel
}) {
  const frameSet =
    config.animation?.frameSets?.[frameSetId];

  if (
    !frameSet ||
    typeof frameSet !==
      "object"
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} is required.`
    );
  }

  const frames =
    assertJsonArray(
      frameSet.frames,
      contextLabel
    );

  if (
    frames.length !==
      expectedFrames.length
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} must contain exactly ${expectedFrames.length} frames.`
    );
  }

  for (
    let index = 0;
    index < expectedFrames.length;
    index += 1
  ) {
    if (
      frames[index] !==
      expectedFrames[index]
    ) {
      throw new Error(
        `${MODULE_TITLE} | ${contextLabel}[${index}] must be ${expectedFrames[index]}.`
      );
    }
  }
}

function validateStringMap(
  value,
  contextLabel
) {
  const stringMap =
    assertJsonObject(
      value,
      contextLabel
    );

  const entries =
    Object.entries(
      stringMap
    );

  if (
    entries.length ===
      0
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} cannot be empty.`
    );
  }

  for (
    const [
      key,
      entryValue
    ] of
    entries
  ) {
    assertRequiredString(
      entryValue,
      `${contextLabel}.${key}`
    );
  }
}

function validateStringArray(
  value,
  contextLabel
) {
  const stringArray =
    assertJsonArray(
      value,
      contextLabel
    );

  for (
    let index = 0;
    index < stringArray.length;
    index += 1
  ) {
    assertRequiredString(
      stringArray[index],
      `${contextLabel}[${index}]`
    );
  }
}

function validatePresetTrailDisturbance(
  value,
  contextLabel
) {
  const trailDisturbance =
    assertJsonObject(
      value,
      contextLabel
    );

  assertPositiveNumber(
    trailDisturbance.radiusPx,
    `${contextLabel}.radiusPx`
  );

  assertNumberInRange(
    trailDisturbance.strengthLoss,
    `${contextLabel}.strengthLoss`,
    {
      minimum:
        0,

      maximum:
        1
    }
  );

  assertBoolean(
    trailDisturbance.addsInfluence,
    `${contextLabel}.addsInfluence`
  );

  assertPositiveNumber(
    trailDisturbance.influenceRadiusPx,
    `${contextLabel}.influenceRadiusPx`
  );

  assertNonNegativeNumber(
    trailDisturbance.influenceMagnitude,
    `${contextLabel}.influenceMagnitude`
  );

  assertNonNegativeNumber(
    trailDisturbance.influenceDurationMs,
    `${contextLabel}.influenceDurationMs`
  );
}

function validateModuleAssetPath(
  value,
  contextLabel
) {
  const assetPath =
    assertRequiredString(
      value,
      contextLabel
    );

  if (
    !assetPath.startsWith(
      MODULE_ASSET_PREFIX
    )
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} must start with "${MODULE_ASSET_PREFIX}".`
    );
  }

  if (
    assetPath.includes(
      "\\"
    ) ||
    assetPath.split(
      "/"
    ).includes(
      ".."
    )
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} must be a safe module-relative path.`
    );
  }

  return assetPath;
}

function validateNumberFields(
  config,
  contextLabel,
  fieldNames,
  validateNumber
) {
  for (
    const fieldName of
    fieldNames
  ) {
    validateNumber(
      config[fieldName],
      `${contextLabel}.${fieldName}`
    );
  }
}

function validateBooleanFields(
  config,
  contextLabel,
  fieldNames
) {
  for (
    const fieldName of
    fieldNames
  ) {
    assertBoolean(
      config[fieldName],
      `${contextLabel}.${fieldName}`
    );
  }
}

function validateNumberRanges(
  config,
  contextLabel,
  fieldNames,
  options
) {
  for (
    const fieldName of
    fieldNames
  ) {
    assertNumberRange(
      config[fieldName],
      `${contextLabel}.${fieldName}`,
      options
    );
  }
}

function assertOrderedFields({
  lower,
  upper,
  lowerLabel,
  upperLabel
}) {
  if (
    lower >
      upper
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${lowerLabel} cannot be greater than ${upperLabel}.`
    );
  }
}

function assertUniqueValue({
  seenValues,
  value,
  contextLabel
}) {
  if (
    seenValues.has(
      value
    )
  ) {
    throw new Error(
      `${MODULE_TITLE} | Duplicate ${contextLabel} "${value}".`
    );
  }

  seenValues.add(
    value
  );
}




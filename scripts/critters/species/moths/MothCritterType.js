// scripts/critters/species/moths/MothCritterType.js

import {
  MODULE_TITLE
} from "../../../module/moduleConstants.js";

import {
  FlyingCritterType
} from "../../base/FlyingCritterType.js";

import {
  MOTH_CONFIG
} from "./mothDefinition.js";

import {
  initialiseMothBehaviourState,
  updateMothBehaviourState
} from "./mothBehaviour.js";

export const MOTH_CRITTER_TYPE_ID =
  "moth";

/**
 * Moth implementation of the generic CritterType contract.
 */
export class MothCritterType
  extends FlyingCritterType {
  constructor(
    configuration = MOTH_CONFIG
  ) {
    if (
      !configuration ||
      typeof configuration !==
        "object" ||
      Array.isArray(
        configuration
      )
    ) {
      throw new TypeError(
        `${MODULE_TITLE} | MothCritterType requires a moth configuration object.`
      );
    }

    super(
      {
        ...configuration,

        typeId:
          MOTH_CRITTER_TYPE_ID
      },
      {
        typeId:
          MOTH_CRITTER_TYPE_ID,

        contextLabel:
          "MothCritterType"
      }
    );

    this.validateConfiguration();

    Object.freeze(
      this
    );
  }

  initialiseBehaviourState(
    critter,
    preset
  ) {
    return initialiseMothBehaviourState(
      critter,
      preset
    );
  }

  updateBehaviourState(
    critter,
    context
  ) {
    return updateMothBehaviourState(
      critter,
      context
    );
  }

  createSharedPopulationState(
    context = {}
  ) {
    const preset =
      context.preset ??
      this.configuration;

    this.validatePreset(
      preset
    );

    return this.normaliseSharedPopulationState(
      {
        trails:
          [],

        movement: {
          model:
            "light-orbit"
        },

        metadata: {
          typeId:
            this.typeId,

          presetId:
            preset.id,

          populationId:
            normaliseRequiredIdentifier(
              context.populationId ??
                preset.populationId ??
                preset.id,
              "populationId"
            ),

          populationLevel:
            context.populationLevel ??
            context.level ??
            null,

          levelProvider:
            context.populationLevel?.provider ??
            context.populationLevel?.levelProvider ??
            context.levelProvider ??
            null,

          levelId:
            context.populationLevel?.levelId ??
            context.levelId ??
            null,

          levelLabel:
            context.populationLevel?.levelLabel ??
            context.levelLabel ??
            null,

          elevationBand:
            context.populationLevel?.elevationBand ??
            context.elevationBand ??
            null
        }
      },
      "Moth shared population state"
    );
  }

  validateConfiguration() {
    super.validateConfiguration();

    validateMothConfiguration(
      this.configuration,
      `Critter type "${this.typeId}"`
    );
  }

  validatePreset(
    preset
  ) {
    super.validatePreset(
      preset
    );

    validateMothConfiguration(
      preset,
      `Moth preset "${String(preset?.id)}"`
    );
  }
}

export const MOTH_CRITTER_TYPE =
  new MothCritterType();

function validateMothConfiguration(
  values,
  contextLabel
) {
  const lightOrbitRadiusPx =
    resolvePositiveNumber(
      values.lightOrbitRadiusPx,
      `${contextLabel}.lightOrbitRadiusPx`
    );

  const lightOrbitReleaseRadiusPx =
    resolvePositiveNumber(
      values.lightOrbitReleaseRadiusPx,
      `${contextLabel}.lightOrbitReleaseRadiusPx`
    );

  if (
    lightOrbitReleaseRadiusPx <
      lightOrbitRadiusPx
  ) {
    throw new RangeError(
      `${MODULE_TITLE} | ${contextLabel}.lightOrbitReleaseRadiusPx cannot be lower than ${contextLabel}.lightOrbitRadiusPx.`
    );
  }

  resolvePositiveNumber(
    values.lightAttractionRadiusPx,
    `${contextLabel}.lightAttractionRadiusPx`
  );

  resolvePositiveNumber(
    values.lightOrbitSpeedMultiplier,
    `${contextLabel}.lightOrbitSpeedMultiplier`
  );

  resolvePositiveNumber(
    values.lightOrbitTurnRateMultiplier,
    `${contextLabel}.lightOrbitTurnRateMultiplier`
  );

  resolvePositiveNumber(
    values.lightOrbitRadialCorrectionStrength,
    `${contextLabel}.lightOrbitRadialCorrectionStrength`
  );

  resolveNonNegativeFiniteNumber(
    values.lightOrbitJitterChancePerSecond,
    `${contextLabel}.lightOrbitJitterChancePerSecond`
  );

  resolveNonNegativeFiniteNumber(
    values.lightOrbitDirectionFlipChancePerSecond,
    `${contextLabel}.lightOrbitDirectionFlipChancePerSecond`
  );

  resolveNonNegativeFiniteNumber(
    values.lightOrbitChaosRotationRadians,
    `${contextLabel}.lightOrbitChaosRotationRadians`
  );

  resolveNonNegativeFiniteNumber(
    values.lightOrbitEscapeChancePerSecond,
    `${contextLabel}.lightOrbitEscapeChancePerSecond`
  );

  validateNumericRange(
    values.lightOrbitJitterDurationRangeMs,
    `${contextLabel}.lightOrbitJitterDurationRangeMs`,
    0
  );

  validateNumericRange(
    values.lightOrbitJitterRadiansRange,
    `${contextLabel}.lightOrbitJitterRadiansRange`,
    -Infinity
  );

  validateNumericRange(
    values.lightOrbitChaosFrequencyHzRange,
    `${contextLabel}.lightOrbitChaosFrequencyHzRange`,
    0
  );

  validateNumericRange(
    values.lightOrbitEscapeDurationRangeMs,
    `${contextLabel}.lightOrbitEscapeDurationRangeMs`,
    0
  );
}

function normaliseRequiredIdentifier(
  value,
  contextLabel
) {
  if (
    typeof value !==
      "string"
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel} must be a non-empty string.`
    );
  }

  const identifier =
    value.trim();

  if (
    identifier.length ===
      0
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel} must be a non-empty string.`
    );
  }

  return identifier;
}

function resolvePositiveNumber(
  value,
  contextLabel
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

  throw new TypeError(
    `${MODULE_TITLE} | ${contextLabel} must be a positive finite number.`
  );
}

function resolveNonNegativeFiniteNumber(
  value,
  contextLabel
) {
  const numericValue =
    Number(
      value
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

  throw new TypeError(
    `${MODULE_TITLE} | ${contextLabel} must be a non-negative finite number.`
  );
}

function validateNumericRange(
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

// scripts/critters/species/flies/FlyCritterType.js

import {
  MODULE_TITLE
} from "../../../module/moduleConstants.js";

import {
  FlyingCritterType
} from "../../base/FlyingCritterType.js";

import {
  FLY_CONFIG
} from "./flyDefinition.js";

import {
  initialiseFlyBehaviourState,
  updateFlyBehaviourState
} from "./flyBehaviour.js";

export const FLY_CRITTER_TYPE_ID =
  "fly";

/**
 * Independent fly implementation of the generic flying CritterType contract.
 *
 * This class shares the neutral FlyingCritterType base with other airborne
 * species. It does not inherit from or import any moth implementation.
 */
export class FlyCritterType
  extends FlyingCritterType {
  constructor(
    configuration = FLY_CONFIG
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
        `${MODULE_TITLE} | FlyCritterType requires a fly configuration object.`
      );
    }

    super(
      {
        ...configuration,

        typeId:
          FLY_CRITTER_TYPE_ID
      },
      {
        typeId:
          FLY_CRITTER_TYPE_ID,

        contextLabel:
          "FlyCritterType"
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
    return initialiseFlyBehaviourState(
      critter,
      preset
    );
  }

  updateBehaviourState(
    critter,
    context
  ) {
    return updateFlyBehaviourState(
      critter,
      context
    );
  }

  createGeneratedStateExtensions({
    index
  }) {
    return {
      flightSpawnIndex:
        index,

      flySpawnIndex:
        index
    };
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
            "actor-orbit"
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
      "Fly shared population state"
    );
  }

  validateConfiguration() {
    super.validateConfiguration();

    validateFlyConfiguration(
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

    validateFlyConfiguration(
      preset,
      `Fly preset "${String(preset?.id)}"`
    );
  }
}

export const FLY_CRITTER_TYPE =
  new FlyCritterType();

function validateFlyConfiguration(
  values,
  contextLabel
) {
  const actorOrbitRadiusPx =
    resolvePositiveNumber(
      values.actorOrbitRadiusPx,
      `${contextLabel}.actorOrbitRadiusPx`
    );

  const actorOrbitReleaseRadiusPx =
    resolvePositiveNumber(
      values.actorOrbitReleaseRadiusPx,
      `${contextLabel}.actorOrbitReleaseRadiusPx`
    );

  if (
    actorOrbitReleaseRadiusPx <
      actorOrbitRadiusPx
  ) {
    throw new RangeError(
      `${MODULE_TITLE} | ${contextLabel}.actorOrbitReleaseRadiusPx cannot be lower than ${contextLabel}.actorOrbitRadiusPx.`
    );
  }

  for (
    const fieldName of
    [
      "actorAttractionRadiusPx",
      "actorOrbitSpeedMultiplier",
      "actorOrbitTurnRateMultiplier",
      "actorOrbitRadialCorrectionStrength",
      "dartSpeedMultiplier",
      "dartTurnRateMultiplier"
    ]
  ) {
    resolvePositiveNumber(
      values[fieldName],
      `${contextLabel}.${fieldName}`
    );
  }

  for (
    const fieldName of
    [
      "actorOrbitJitterChancePerSecond",
      "actorOrbitDirectionFlipChancePerSecond",
      "actorOrbitChaosRotationRadians",
      "actorOrbitEscapeChancePerSecond",
      "dartChancePerSecond"
    ]
  ) {
    resolveNonNegativeFiniteNumber(
      values[fieldName],
      `${contextLabel}.${fieldName}`
    );
  }

  for (
    const [
      fieldName,
      minimumAllowed
    ] of
    [
      [
        "actorOrbitJitterDurationRangeMs",
        0
      ],
      [
        "actorOrbitJitterRadiansRange",
        -Infinity
      ],
      [
        "actorOrbitChaosFrequencyHzRange",
        0
      ],
      [
        "actorOrbitEscapeDurationRangeMs",
        0
      ],
      [
        "actorTargetSearchDelayRangeMs",
        0
      ],
      [
        "dartDurationRangeMs",
        0
      ],
      [
        "dartRotationOffsetRangeRadians",
        -Infinity
      ]
    ]
  ) {
    validateNumericRange(
      values[fieldName],
      `${contextLabel}.${fieldName}`,
      minimumAllowed
    );
  }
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

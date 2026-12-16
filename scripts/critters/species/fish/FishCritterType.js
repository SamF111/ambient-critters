import {
  MODULE_TITLE
} from "../../../module/moduleConstants.js";

import {
  MobileSpriteCritterType
} from "../../base/MobileSpriteCritterType.js";

import {
  FISH_CONFIG
} from "./fishDefinition.js";

import {
  initialiseFishBehaviourState,
  updateFishBehaviourState
} from "./fishBehaviour.js";

export const FISH_CRITTER_TYPE_ID =
  "fish";

const FISH_ECOLOGY_ROLES =
  Object.freeze([
    "prey",
    "predator"
  ]);

/**
 * Fish implementation of the generic CritterType contract.
 */
export class FishCritterType
  extends MobileSpriteCritterType {
  constructor(
    configuration = FISH_CONFIG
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
        `${MODULE_TITLE} | FishCritterType requires a fish configuration object.`
      );
    }

    super(
      {
        ...configuration,

        typeId:
          FISH_CRITTER_TYPE_ID
      },
      {
        typeId:
          FISH_CRITTER_TYPE_ID,

        contextLabel:
          "FishCritterType"
      }
    );

    this.validateConfiguration();

    Object.freeze(
      this
    );
  }

  getSharedMovementModel() {
    return "smooth-water-swim";
  }

  initialiseBehaviourState(
    critter,
    preset
  ) {
    return initialiseFishBehaviourState(
      critter,
      preset
    );
  }

  updateBehaviourState(
    critter,
    context
  ) {
    return updateFishBehaviourState(
      critter,
      context
    );
  }

  validateConfiguration() {
    super.validateConfiguration();

    validateFishConfiguration(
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

    validateFishConfiguration(
      preset,
      `Fish preset "${String(preset?.id)}"`
    );
  }
}

export const FISH_CRITTER_TYPE =
  new FishCritterType();

function validateFishConfiguration(
  values,
  contextLabel
) {
  resolvePositiveNumber(
    values.schoolingRadiusPx,
    `${contextLabel}.schoolingRadiusPx`
  );

  resolvePositiveNumber(
    values.schoolingSeparationRadiusPx,
    `${contextLabel}.schoolingSeparationRadiusPx`
  );

  resolveNonNegativeFiniteNumber(
    values.schoolingAlignmentStrength,
    `${contextLabel}.schoolingAlignmentStrength`
  );

  resolveNonNegativeFiniteNumber(
    values.schoolingCohesionStrength,
    `${contextLabel}.schoolingCohesionStrength`
  );

  resolveNonNegativeFiniteNumber(
    values.schoolingSeparationStrength,
    `${contextLabel}.schoolingSeparationStrength`
  );

  resolvePositiveNumber(
    values.disturbanceRadiusPx,
    `${contextLabel}.disturbanceRadiusPx`
  );

  resolveUnitIntervalNumber(
    values.disturbanceBallThreshold,
    `${contextLabel}.disturbanceBallThreshold`
  );

  resolvePositiveNumber(
    values.disturbanceScatterSpeedMultiplier,
    `${contextLabel}.disturbanceScatterSpeedMultiplier`
  );

  resolvePositiveNumber(
    values.disturbanceBallSpeedMultiplier,
    `${contextLabel}.disturbanceBallSpeedMultiplier`
  );

  resolvePositiveNumber(
    values.disturbanceTurnRateMultiplier,
    `${contextLabel}.disturbanceTurnRateMultiplier`
  );

  resolveNonNegativeFiniteNumber(
    values.disturbanceScatterRandomnessRadians,
    `${contextLabel}.disturbanceScatterRandomnessRadians`
  );

  resolveNonNegativeFiniteNumber(
    values.disturbanceBallCohesionStrength,
    `${contextLabel}.disturbanceBallCohesionStrength`
  );

  resolveNonNegativeFiniteNumber(
    values.disturbanceBallThreatAvoidanceStrength,
    `${contextLabel}.disturbanceBallThreatAvoidanceStrength`
  );

  resolvePositiveNumber(
    values.predatorChaseRadiusPx,
    `${contextLabel}.predatorChaseRadiusPx`
  );

  resolvePositiveNumber(
    values.predatorChaseSpeedMultiplier,
    `${contextLabel}.predatorChaseSpeedMultiplier`
  );

  resolvePositiveNumber(
    values.predatorChaseTurnRateMultiplier,
    `${contextLabel}.predatorChaseTurnRateMultiplier`
  );

  validateFishEcologyRole(
    values.fishEcologyRole,
    `${contextLabel}.fishEcologyRole`
  );

  if (
    values.waterRegionRequired !==
      undefined &&
    typeof values.waterRegionRequired !==
      "boolean"
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel}.waterRegionRequired must be boolean when provided.`
    );
  }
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

function resolveUnitIntervalNumber(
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
      0 &&
    numericValue <=
      1
  ) {
    return numericValue;
  }

  throw new TypeError(
    `${MODULE_TITLE} | ${contextLabel} must be between 0 and 1.`
  );
}

function validateFishEcologyRole(
  value,
  contextLabel
) {
  if (
    value ===
      undefined ||
    value ===
      null
  ) {
    return true;
  }

  if (
    typeof value ===
      "string" &&
    FISH_ECOLOGY_ROLES.includes(
      value
    )
  ) {
    return true;
  }

  throw new Error(
    `${MODULE_TITLE} | ${contextLabel} must be one of: ${FISH_ECOLOGY_ROLES.join(", ")}.`
  );
}

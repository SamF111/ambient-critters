// scripts/critters/species/birds/BirdCritterType.js

import {
  MODULE_TITLE
} from "../../../module/moduleConstants.js";

import {
  FlyingCritterType
} from "../../base/FlyingCritterType.js";

import {
  resolveRegionRestrictionAtPoint
} from "../../../spatial/regionRestrictionIndex.js";

import {
  BIRD_CONFIG
} from "./birdDefinition.js";

import {
  initialiseBirdBehaviourState,
  updateBirdBehaviourState
} from "./birdBehaviour.js";

export const BIRD_CRITTER_TYPE_ID =
  "bird";

export const BIRD_BEHAVIOR_PROFILE_ID =
  "small-bird-forager";

const PROTECTED_LAND_TAG =
  "land";

const PROTECTED_INTERNAL_LAND_TAG =
  "_land";

const PROTECTED_WATER_TAG =
  "water";

const PROTECTED_INTERNAL_WATER_TAG =
  "_water";

/**
 * Small-bird implementation.
 *
 * Blue Jays, Robins, Sparrows, Brown birds, and White Crest birds share the
 * same fly/walk foraging behaviour. Eagle is intentionally left out for a
 * later raptor profile.
 */
export class BirdCritterType
  extends FlyingCritterType {
  constructor(
    configuration = BIRD_CONFIG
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
        `${MODULE_TITLE} | BirdCritterType requires a bird configuration object.`
      );
    }

    super(
      {
        ...configuration
      },
      {
        typeId:
          BIRD_CRITTER_TYPE_ID,

        contextLabel:
          "BirdCritterType"
      }
    );

    this.validateConfiguration();

    Object.freeze(
      this
    );
  }

  getSharedMovementModel() {
    return BIRD_BEHAVIOR_PROFILE_ID;
  }

  initialiseBehaviourState(
    critter,
    preset
  ) {
    return initialiseBirdBehaviourState(
      critter,
      preset
    );
  }

  updateBehaviourState(
    critter,
    context
  ) {
    return updateBirdBehaviourState(
      critter,
      context
    );
  }

  resolvePlacementRestriction({
    environment,
    services
  }) {
    const baseRestriction =
      super.resolvePlacementRestriction({
        environment,
        services
      });

    return createBirdPlacementRestriction({
      baseRestriction,
      environment,
      services
    });
  }

  validateConfiguration() {
    super.validateConfiguration();

    validateBirdBehaviourConfiguration(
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

    validateBirdBehaviourConfiguration(
      preset,
      `Bird preset "${String(preset?.id)}"`
    );
  }
}

export const BIRD_CRITTER_TYPE =
  new BirdCritterType();

function createBirdPlacementRestriction({
  baseRestriction,
  environment,
  services
}) {
  const restriction =
    baseRestriction &&
    typeof baseRestriction ===
      "object"
      ? baseRestriction
      : {};

  return {
    ...restriction,
    active:
      restriction.active ===
        true ||
      hasBirdPlacementTerrainResolver({
        restriction,
        environment,
        services
      }),
    sampleSpawnRegionPoint:
      typeof restriction.sampleSpawnRegionPoint ===
        "function"
        ? (
            options = {}
          ) =>
            sampleBirdSpawnRegionPoint({
              restriction,
              environment,
              services,
              options
            })
        : restriction.sampleSpawnRegionPoint,
    isPointAllowed:
      (
        x,
        y
      ) =>
        isBirdPlacementPointAllowed({
          restriction,
          environment,
          services,
          x,
          y
        }),
    isSampledPointAllowed:
      (
        point
      ) =>
        isBirdPlacementTerrainAllowed({
          restriction,
          environment,
          services,
          x:
            point?.x,
          y:
            point?.y
        })
  };
}

function sampleBirdSpawnRegionPoint({
  restriction,
  environment,
  services,
  options
}) {
  const maximumAttempts =
    Number.isInteger(
      options?.maximumAttempts
    ) &&
    options.maximumAttempts > 0
      ? options.maximumAttempts
      : 96;

  for (
    let attempt = 0;
    attempt < maximumAttempts;
    attempt += 1
  ) {
    const point =
      restriction.sampleSpawnRegionPoint(
        options
      );

    if (
      point &&
      typeof point ===
        "object" &&
      isBirdPlacementTerrainAllowed({
        restriction,
        environment,
        services,
        x:
          point.x,
        y:
          point.y
      })
    ) {
      return point;
    }
  }

  return null;
}

function isBirdPlacementPointAllowed({
  restriction,
  environment,
  services,
  x,
  y
}) {
  if (
    !isBirdPlacementTerrainAllowed({
      restriction,
      environment,
      services,
      x,
      y
    })
  ) {
    return false;
  }

  if (
    typeof restriction?.isPointAllowed ===
      "function"
  ) {
    return restriction.isPointAllowed(
      x,
      y
    ) ===
      true;
  }

  return true;
}

function isBirdPlacementTerrainAllowed({
  restriction,
  environment,
  services,
  x,
  y
}) {
  const hierarchy =
    resolveBirdPlacementHierarchy({
      restriction,
      environment,
      services,
      x,
      y
    });

  if (!hierarchy) {
    return true;
  }

  if (
    hierarchy.conflict
  ) {
    return false;
  }

  const tags =
    Array.isArray(
      hierarchy.activeRegion?.tags
    )
      ? hierarchy.activeRegion.tags
      : [];

  const hasWaterTerrain =
    tags.includes(
      PROTECTED_WATER_TAG
    ) ||
    tags.includes(
      PROTECTED_INTERNAL_WATER_TAG
    );

  if (
    hasWaterTerrain
  ) {
    return false;
  }

  if (
    tags.includes(
      PROTECTED_LAND_TAG
    ) ||
    tags.includes(
      PROTECTED_INTERNAL_LAND_TAG
    )
  ) {
    return true;
  }

  return true;
}

function resolveBirdPlacementHierarchy({
  restriction,
  environment,
  services,
  x,
  y
}) {
  const pointX =
    Number(
      x
    );

  const pointY =
    Number(
      y
    );

  if (
    !Number.isFinite(
      pointX
    ) ||
    !Number.isFinite(
      pointY
    )
  ) {
    return null;
  }

  if (
    typeof environment?.resolveRegionHierarchyAtPoint ===
      "function"
  ) {
    return environment.resolveRegionHierarchyAtPoint(
      pointX,
      pointY
    );
  }

  const regionRestrictionService =
    resolveBirdPlacementRegionRestrictionService(
      services
    );

  if (
    typeof regionRestrictionService?.resolveRegionHierarchyAtPoint ===
      "function"
  ) {
    return regionRestrictionService.resolveRegionHierarchyAtPoint(
      pointX,
      pointY
    );
  }

  const index =
    restriction?.regionRestrictionIndex ??
    environment?.getRegionRestrictionIndex?.() ??
    environment?.regionRestrictionIndex ??
    regionRestrictionService?.getRegionRestrictionIndex?.() ??
    regionRestrictionService?.regionRestrictionIndex ??
    null;

  if (!index) {
    return null;
  }

  return resolveRegionRestrictionAtPoint(
    index,
    pointX,
    pointY
  );
}

function hasBirdPlacementTerrainResolver({
  restriction,
  environment,
  services
}) {
  const regionRestrictionService =
    resolveBirdPlacementRegionRestrictionService(
      services
    );

  return Boolean(
    typeof environment?.resolveRegionHierarchyAtPoint ===
      "function" ||
    typeof regionRestrictionService?.resolveRegionHierarchyAtPoint ===
      "function" ||
    restriction?.regionRestrictionIndex ||
    environment?.getRegionRestrictionIndex?.() ||
    environment?.regionRestrictionIndex ||
    regionRestrictionService?.getRegionRestrictionIndex?.() ||
    regionRestrictionService?.regionRestrictionIndex
  );
}

function resolveBirdPlacementRegionRestrictionService(
  services
) {
  const service =
    services?.regionRestrictions ??
    services;

  return service &&
    typeof service ===
      "object" &&
    !Array.isArray(
      service
    )
    ? service
    : null;
}

function validateBirdBehaviourConfiguration(
  values,
  contextLabel
) {
  if (
    values.behaviorProfile !==
    BIRD_BEHAVIOR_PROFILE_ID
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel}.behaviorProfile must be "${BIRD_BEHAVIOR_PROFILE_ID}".`
    );
  }

  validateAnimationFrameSet(
    values,
    contextLabel,
    "flying"
  );

  validateAnimationFrameSet(
    values,
    contextLabel,
    "walking"
  );

  validateNumberRange(
    values.flightDurationRangeMs,
    `${contextLabel}.flightDurationRangeMs`,
    0
  );

  validateNumberRange(
    values.groundDurationRangeMs,
    `${contextLabel}.groundDurationRangeMs`,
    0
  );

  validateNumberRange(
    values.groundGatherOffsetRangePx,
    `${contextLabel}.groundGatherOffsetRangePx`,
    0
  );

  validateNumberRange(
    values.groundGatherIdleDurationRangeMs,
    `${contextLabel}.groundGatherIdleDurationRangeMs`,
    0
  );

  validateNumberRange(
    values.orbitRadiusRangePx,
    `${contextLabel}.orbitRadiusRangePx`,
    0
  );

  validateNumberRange(
    values.orbitAngularSpeedRangeRadiansPerSecond,
    `${contextLabel}.orbitAngularSpeedRangeRadiansPerSecond`,
    0
  );

  for (const fieldName of [
    "landingChancePerSecond",
    "takeoffChancePerSecond",
    "groundGatherChancePerSecond"
  ]) {
    validateProbability(
      values[fieldName],
      `${contextLabel}.${fieldName}`
    );
  }

  for (const fieldName of [
    "groundSpeedMultiplier",
    "groundGatherSearchRadiusPx",
    "groundGatherArrivalRadiusPx",
    "groundGatherSpeedMultiplier",
    "flightSpeedMultiplier",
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
    "tokenApproachMinimumMovementPx",
    "tokenApproachMinimumSpeedPxPerSecond"
  ]) {
    validateNonNegativeNumber(
      values[fieldName],
      `${contextLabel}.${fieldName}`
    );
  }

  validateStringArray(
    values.groundPreyTypeIds,
    `${contextLabel}.groundPreyTypeIds`
  );

  validateStringArray(
    values.flyingPreyTypeIds,
    `${contextLabel}.flyingPreyTypeIds`
  );
}

function validateAnimationFrameSet(
  values,
  contextLabel,
  frameSetId
) {
  const frameSet =
    values.animation?.frameSets?.[frameSetId];

  if (
    !frameSet ||
    typeof frameSet !==
      "object"
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel}.animation.frameSets.${frameSetId} is required.`
    );
  }

  if (
    !Array.isArray(
      frameSet.frames
    ) ||
    frameSet.frames.length !==
      3
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel}.animation.frameSets.${frameSetId}.frames must contain exactly three frames.`
    );
  }
}

function validateNumberRange(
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
    firstValue < minimumAllowed ||
    secondValue < minimumAllowed ||
    secondValue < firstValue
  ) {
    throw new RangeError(
      `${MODULE_TITLE} | ${contextLabel} must contain ordered finite values greater than or equal to ${minimumAllowed}.`
    );
  }
}

function validateProbability(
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
    numericValue < 0 ||
    numericValue > 1
  ) {
    throw new RangeError(
      `${MODULE_TITLE} | ${contextLabel} must be a finite number from 0 to 1.`
    );
  }
}

function validateNonNegativeNumber(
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
    numericValue < 0
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel} must be a non-negative finite number.`
    );
  }
}

function validateStringArray(
  value,
  contextLabel
) {
  if (
    !Array.isArray(
      value
    )
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel} must be a string array.`
    );
  }

  for (
    let index = 0;
    index < value.length;
    index += 1
  ) {
    if (
      typeof value[index] !==
        "string" ||
      value[index].trim().length ===
        0
    ) {
      throw new TypeError(
        `${MODULE_TITLE} | ${contextLabel}[${index}] must be a non-empty string.`
      );
    }
  }
}

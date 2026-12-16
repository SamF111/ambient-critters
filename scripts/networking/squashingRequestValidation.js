// Purpose: Validate authoritative request ownership, Scene population, lifecycle and level compatibility.

import {
  isCritterSquashingEnabled
} from "../config/moduleSettings.js";

import {
  getSceneById,
  doesUserExist,
  getTokenDocument,
  normalisePositiveIntegerOrNull,
  normaliseNonNegativeIntegerOrNull,
  resolveTokenMetadata
} from "./socketShared.js";

import {
  isAuthoritativeTokenDocumentValid,
  resolveAuthoritativeTokenDimensions,
  calculateAuthoritativeFootprintDamage
} from "./squashingRequestDamage.js";

import {
  isTokenSquashingDisabled
} from "../config/tokenSquashingConfiguration.js";

import {
  reportSquashingInteractionDiagnostic,
  createRequestDiagnosticContext
} from "./squashingRequestDiagnostics.js";

import {
  normaliseSquashLevelMetadata
} from "./squashingRequestValues.js";

import {
  resolveTokenElevationBand,
  areTokenAndCritterLevelsCompatible
} from "../spatial/levelAwareness.js";

import {
  resolveSceneCritterSelection
} from "../config/sceneCritterConfiguration.js";

import {
  resolvePresetSafely,
  resolveAuthoritativePopulationForRequest,
  isCritterIdValidForScenePopulation
} from "./squashingRequestPopulations.js";

import {
  getAuthoritativeCritterLifecycle,
  isAuthoritativeCritterLifecycleDead,
  getAuthoritativeCritterDeathRecord,
  getAuthoritativeCritterSquishProgressRecord
} from "./squashingRequestState.js";

/**
 * Validate one normalised interaction request against authoritative state.
 *
 * @param {object} request - Normalised request.
 * @returns {object} Validation result.
 */
export function validateAuthoritativeSquishHitRequest(
  request
) {
  if (!isCritterSquashingEnabled()) {
    return rejectValidation(
      "squashing-disabled"
    );
  }

  const scene =
    getSceneById(
      request.sceneId
    );

  if (!scene) {
    return rejectValidation(
      "scene-unavailable"
    );
  }

  if (
    !doesUserExist(
      request.requestingUserId
    )
  ) {
    return rejectValidation(
      "requesting-user-unavailable"
    );
  }

  const tokenDocument =
    getTokenDocument(
      scene,
      request.tokenId
    );

  if (!tokenDocument) {
    return rejectValidation(
      "token-unavailable"
    );
  }

  if (
    !isAuthoritativeTokenDocumentValid({
      tokenDocument,
      scene,
      sceneId:
        request.sceneId,

      tokenId:
        request.tokenId
    })
  ) {
    return rejectValidation(
      "token-invalid"
    );
  }

  let tokenSquashingDisabled;

  try {
    tokenSquashingDisabled =
      isTokenSquashingDisabled(
        tokenDocument
      );
  } catch (error) {
    reportSquashingInteractionDiagnostic({
      code:
        "squashing.authority.token-configuration-invalid",
      message:
        "Token squashing configuration could not be resolved for authoritative interaction validation.",
      context:
        createRequestDiagnosticContext(
          request
        ),
      nextAction:
        "Open the Token configuration and save Ambient Critters squashing settings again.",
      error
    });

    return rejectValidation(
      "token-squashing-configuration-invalid"
    );
  }

  if (tokenSquashingDisabled) {
    return rejectValidation(
      "token-squashing-disabled"
    );
  }

  const tokenDimensions =
    resolveAuthoritativeTokenDimensions(
      tokenDocument
    );

  if (!tokenDimensions) {
    return rejectValidation(
      "token-dimensions-invalid"
    );
  }

  const authoritativeTokenLevel =
    normaliseSquashLevelMetadata({
      levelId:
        request.tokenLevelId,
      levelLabel:
        request.tokenLevelLabel,
      elevationBand:
        resolveTokenElevationBand(
          tokenDocument
        )
    });

  if (
    request.levelCompatibility !==
      true ||
    !areTokenAndCritterLevelsCompatible(
      tokenDocument,
      {
        visibleByLevel:
          true,
        levelId:
          request.critterLevelId,
        levelLabel:
          request.critterLevelLabel,
        elevationBand:
          request.critterElevationBand
      }
    )
  ) {
    return rejectValidation(
      "level-mismatch"
    );
  }

  let sceneSelection;

  try {
    sceneSelection =
      resolveSceneCritterSelection(
        scene
      );
  } catch (error) {
    reportSquashingInteractionDiagnostic({
      code:
        "squashing.authority.scene-configuration-invalid",
      message:
        "Scene critter configuration could not be resolved for interaction validation.",
      context:
        createRequestDiagnosticContext(
          request
        ),
      nextAction:
        "Open Scene Configuration and save Ambient Critters settings again before processing squashing requests.",
      error
    });

    return rejectValidation(
      "scene-configuration-invalid"
    );
  }

  if (
    sceneSelection
      .configuration
      .enabled !==
      true ||
    sceneSelection
      .totalRequestedPopulation <=
      0
  ) {
    return rejectValidation(
      "scene-critters-disabled"
    );
  }

  const requestedPreset =
    resolvePresetSafely({
      requestedPresetOrVariant:
        request.presetId ??
        request.variantId,

      critterId:
        request.critterId,

      localPreset:
        null
    });

  if (!requestedPreset) {
    return rejectValidation(
      "preset-unavailable"
    );
  }

  const populationResolution =
    resolveAuthoritativePopulationForRequest({
      scene,
      sceneSelection,
      request,
      requestedPreset
    });

  if (!populationResolution) {
    return rejectValidation(
      "scene-population-mismatch"
    );
  }

  const preset =
    populationResolution.preset;

  const critterType =
    populationResolution.critterType;

  const authoritativeCritterLevel =
    populationResolution.populationLevel;

  if (
    !areTokenAndCritterLevelsCompatible(
      tokenDocument,
      {
        visibleByLevel:
          true,
        levelId:
          authoritativeCritterLevel.levelId,
        levelLabel:
          authoritativeCritterLevel.levelLabel,
        elevationBand:
          authoritativeCritterLevel.elevationBand
      }
    )
  ) {
    return rejectValidation(
      "level-mismatch"
    );
  }

  if (
    request.typeId &&
    request.typeId !==
      preset.typeId
  ) {
    return rejectValidation(
      "critter-type-mismatch"
    );
  }

  if (
    !isCritterIdValidForScenePopulation(
      request.critterId,
      populationResolution.populationId,
      preset,
      populationResolution.requestedPopulation,
      critterType.maximumStablePopulation
    )
  ) {
    return rejectValidation(
      "invalid-critter-id"
    );
  }

  const authoritativeLifecycle =
    getAuthoritativeCritterLifecycle(
      request.sceneId,
      request.critterId
    );

  if (
    request.lifecycle !==
    authoritativeLifecycle
  ) {
    return rejectValidation(
      "lifecycle-mismatch"
    );
  }

  if (
    isAuthoritativeCritterLifecycleDead(
      request.sceneId,
      request.critterId
    ) ||
    getAuthoritativeCritterDeathRecord(
      request.sceneId,
      request.critterId
    )
  ) {
    return rejectValidation(
      "lifecycle-already-dead"
    );
  }

  if (
    request.displayedFrameIndex >=
    preset.frameCount
  ) {
    return rejectValidation(
      "displayed-frame-out-of-range"
    );
  }

  let deathFrameIndex;
  let threshold;
  let baseDamage;

  try {
    threshold =
      critterType.getSquishThreshold(
        preset
      );

    baseDamage =
      critterType.getSquishDamagePerInteraction(
        preset
      );

    deathFrameIndex =
      critterType.resolveDeathFrame(
        {
          id:
            request.critterId,

          typeId:
            preset.typeId,

          preset,

          lifecycle:
            request.lifecycle,

          displayedFrameIndex:
            request.displayedFrameIndex,

          animationFrame:
            request.displayedFrameIndex
        }
      );
  } catch (error) {
    reportSquashingInteractionDiagnostic({
      code:
        "squashing.authority.interaction-rule-resolution-failed",
      message:
        `Interaction-rule resolution failed for "${request.critterId}".`,
      context: {
        ...createRequestDiagnosticContext(
          request
        ),
        presetId:
          preset?.id ??
          request.presetId,
        typeId:
          preset?.typeId ??
          request.typeId
      },
      nextAction:
        "Check the critter preset/type squashing configuration and death-frame rules.",
      error
    });

    return rejectValidation(
      "interaction-rule-resolution-failed"
    );
  }

  const validThreshold =
    normalisePositiveIntegerOrNull(
      threshold
    );

  const validBaseDamage =
    normaliseNonNegativeIntegerOrNull(
      baseDamage
    );

  const validDeathFrameIndex =
    normaliseNonNegativeIntegerOrNull(
      deathFrameIndex
    );

  if (
    validThreshold ===
      null ||
    validBaseDamage ===
      null
  ) {
    return rejectValidation(
      "invalid-durability-configuration"
    );
  }

  const damageCalculation =
    calculateAuthoritativeFootprintDamage({
      baseDamage:
        validBaseDamage,

      tokenWidth:
        tokenDimensions.width,

      tokenHeight:
        tokenDimensions.height
    });

  if (!damageCalculation) {
    return rejectValidation(
      "token-footprint-damage-invalid"
    );
  }

  if (
    validDeathFrameIndex ===
      null ||
    validDeathFrameIndex >=
      preset.frameCount
  ) {
    return rejectValidation(
      "death-frame-out-of-range"
    );
  }

  const currentProgressRecord =
    getAuthoritativeCritterSquishProgressRecord(
      request.sceneId,
      request.critterId
    );

  if (
    currentProgressRecord &&
    currentProgressRecord.progress >=
      validThreshold
  ) {
    return rejectValidation(
      "threshold-already-reached"
    );
  }

  return {
    accepted: true,
    reason: null,
    scene,
    tokenDocument,
    tokenMetadata:
      resolveTokenMetadata(
        scene,
        request.tokenId
      ),
    critterLevelId:
      authoritativeCritterLevel.levelId,
    critterLevelLabel:
      authoritativeCritterLevel.levelLabel,
    critterElevationBand:
      authoritativeCritterLevel.elevationBand,
    tokenLevelId:
      authoritativeTokenLevel.levelId,
    tokenLevelLabel:
      authoritativeTokenLevel.levelLabel,
    tokenElevationBand:
      authoritativeTokenLevel.elevationBand,
    preset,
    critterType,
    threshold:
      validThreshold,

    tokenWidth:
      damageCalculation.tokenWidth,

    tokenHeight:
      damageCalculation.tokenHeight,

    baseDamage:
      damageCalculation.baseDamage,

    damageMultiplier:
      damageCalculation.damageMultiplier,

    appliedDamage:
      damageCalculation.appliedDamage,

    deathFrameIndex:
      validDeathFrameIndex
  };
}

function rejectValidation(reason) {
  return {
    accepted: false,
    reason,
    scene: null,
    tokenDocument: null,
    tokenMetadata: null,
    preset: null,
    critterType: null,
    threshold: null,
    tokenWidth: null,
    tokenHeight: null,
    baseDamage: null,
    damageMultiplier: null,
    appliedDamage: null,
    deathFrameIndex: null
  };
}

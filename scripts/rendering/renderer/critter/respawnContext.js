// scripts/rendering/renderer/critter/respawnContext.js

/**
 * Purpose
 *
 * This renderer helper builds the capability context needed to reset one
 * existing rendered critter slot for a confirmed respawn. It owns preset,
 * frame, Scene rectangle, population, environment, service, shared-state,
 * trail, and scale resolution so respawn application does not pass those
 * values through unrelated reset and finalisation steps.
 */

import {
  MODULE_TITLE
} from "../../../module/moduleConstants.js";

import {
  getSceneRect
} from "../../../foundry/foundryCompatibility.js";

import {
  createPresetFrameSetCacheKey,
  resolvePresetAnimationFrameSetDefinition
} from "../../assets/textureAssets.js";

import {
  resolvePopulationEnvironmentReference,
  resolvePopulationServicesReference
} from "../../../runtime/runtimeReferences.js";

import {
  getCritterType
} from "../../../critters/registry/critterTypeRegistry.js";

import {
  createEmptySharedPopulationState
} from "../population/sharedPopulationStateNormalisation.js";

import {
  resolveRuntimeGridSizeScale,
  resolveRuntimeSceneScale
} from "../support/runtimeScaleResolution.js";

import {
  resolvePresetPopulationId,
  validateFrames
} from "../support/rendererValidation.js";

/**
 * Create all runtime-adjacent values needed by a respawn reset.
 *
 * @param {object} options - Respawn context values.
 * @returns {Readonly<object>} Respawn capability context.
 */
export function createRenderedCritterRespawnContext({
  runtime,
  critter,
  respawnRecord
}) {
  const preset =
    resolveRespawnPreset(
      runtime,
      critter,
      respawnRecord
    );

  const critterType =
    getCritterType(
      respawnRecord.typeId
    );

  critterType.validatePreset(
    preset
  );

  const frames =
    resolveFramesForCritter(
      runtime,
      critter,
      preset
    );

  validateFrames(
    frames,
    preset
  );

  const sceneRect =
    getSceneRect();

  if (!sceneRect) {
    throw new Error(
      `${MODULE_TITLE} | The active Scene rectangle is unavailable during critter respawn.`
    );
  }

  const population =
    resolveRespawnPopulation(
      runtime,
      critter
    );

  const sharedPopulationState =
    runtime.sharedPopulationState ??
    createEmptySharedPopulationState(
      preset
    );

  const renderPolicy =
    critter.renderPolicy ??
    runtime.renderPolicy ??
    runtime.populationRenderPolicy ??
    null;

  const populationLevel =
    normaliseRespawnPopulationLevel(
      critter.populationLevel ??
      critter.level ??
      runtime.populationLevel ??
      runtime.levelAwareness?.populationLevel ??
      null
    );

  return Object.freeze({
    runtime,
    critter,
    respawnRecord,
    preset,
    critterType,
    frames,
    sceneRect,
    population,
    renderPolicy,
    populationLevel,

    renderedPopulation:
      resolveRespawnRenderedPopulation({
        runtime,
        critter,
        sharedPopulationState,
        population
      }),

    environment:
      resolvePopulationEnvironmentReference(
        population
      ),

    services:
      resolvePopulationServicesReference(
        population
      ),

    sharedPopulationState,

    trails:
      Array.isArray(
        runtime.trails
      )
        ? runtime.trails
        : [],

    sceneScale:
      resolveRuntimeSceneScale(
        runtime
      ),

    gridSizeScale:
      resolveRuntimeGridSizeScale(
        runtime
      ),

    populationId:
      critter.populationId ??
      sharedPopulationState
        ?.metadata
        ?.populationId ??
      resolvePresetPopulationId(
        preset
      )
  });
}

/**
 * Resolve the current local rendered population count for slot-aware respawns.
 *
 * @param {object} options - Runtime and population references.
 * @returns {number|null} Positive rendered population count, or null.
 */
function resolveRespawnRenderedPopulation({
  runtime,
  critter,
  sharedPopulationState,
  population
}) {
  const candidates =
    [
      runtime?.renderedPopulation,
      population?.renderedPopulation,
      population?.diagnostics?.renderedPopulation,
      population?.populationDiagnostics?.renderedPopulation,
      sharedPopulationState?.metadata?.renderedPopulation,
      critter?.renderedPopulation
    ];

  for (
    const candidate of
    candidates
  ) {
    const numericValue =
      Number(
        candidate
      );

    if (
      Number.isInteger(
        numericValue
      ) &&
      numericValue >
        0
    ) {
      return numericValue;
    }
  }

  return null;
}

/**
 * Resolve the population owner for one respawned critter from current keyed
 * runtime population state.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {object} critter - Existing local critter state.
 * @returns {object|null} Population owner or null.
 */
function resolveRespawnPopulation(
  runtime,
  critter
) {
  if (
    critter?.population &&
    typeof critter.population ===
      "object" &&
    !Array.isArray(
      critter.population
    )
  ) {
    return critter.population;
  }

  const populations =
    collectRuntimeRespawnPopulations(
      runtime
    );

  for (const population of populations) {
    if (
      Array.isArray(
        population?.critters
      ) &&
      population.critters.includes(
        critter
      )
    ) {
      return population;
    }
  }

  const populationIds =
    new Set(
      [
        normaliseOptionalRespawnIdentifier(
          critter?.populationId
        ),
        normaliseOptionalRespawnIdentifier(
          critter?.populationEntryId
        )
      ].filter(
        Boolean
      )
    );

  if (
    populationIds.size ===
      0
  ) {
    return null;
  }

  return populations.find(
    (populationCandidate) =>
      [
        populationCandidate?.id,
        populationCandidate?.populationId,
        populationCandidate?.populationEntryId,
        populationCandidate?.configuration?.id,
        populationCandidate?.configuration?.populationId,
        populationCandidate?.populationEntry?.id,
        populationCandidate?.populationEntry?.populationId
      ].some(
        (candidateId) =>
          populationIds.has(
            normaliseOptionalRespawnIdentifier(
              candidateId
            )
          )
      )
  ) ?? null;
}

/**
 * Collect keyed runtime populations for respawn ownership lookup.
 *
 * @param {object|null} runtime - Runtime owner.
 * @returns {object[]} Population objects.
 */
function collectRuntimeRespawnPopulations(
  runtime
) {
  const collection =
    runtime?.populations ??
    null;

  if (collection instanceof Map) {
    return Array.from(
      collection.values()
    ).filter(
      isRespawnPopulationObject
    );
  }

  if (
    Array.isArray(
      collection
    )
  ) {
    return collection.filter(
      isRespawnPopulationObject
    );
  }

  if (
    collection &&
    typeof collection.values ===
      "function"
  ) {
    try {
      return Array.from(
        collection.values()
      ).filter(
        isRespawnPopulationObject
      );
    } catch (_error) {
      // Fall through to object-value handling.
    }
  }

  if (
    collection &&
    typeof collection ===
      "object"
  ) {
    return Object.values(
      collection
    ).filter(
      isRespawnPopulationObject
    );
  }

  return [];
}

/** @returns {boolean} True when a candidate is a population object. */
function isRespawnPopulationObject(
  value
) {
  return Boolean(
    value &&
    typeof value ===
      "object" &&
    !Array.isArray(
      value
    )
  );
}

/**
 * Resolve the preset used by a confirmed respawn.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {object} critter - Existing local critter state.
 * @param {object} respawnRecord - Valid respawn record.
 * @returns {object} Matching preset.
 */
function resolveRespawnPreset(
  runtime,
  critter,
  respawnRecord
) {
  const preset =
    critter.preset ??
    runtime.activePreset;

  if (
    !preset ||
    typeof preset !==
      "object" ||
    preset.id !==
      respawnRecord.presetId ||
    preset.typeId !==
      respawnRecord.typeId
  ) {
    throw new Error(
      `${MODULE_TITLE} | Respawn preset "${respawnRecord.presetId}" does not match rendered critter "${respawnRecord.critterId}".`
    );
  }

  return preset;
}

/**
 * Resolve the frame array associated with one rendered critter.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {object} critter - Local critter state.
 * @param {object} preset - Active preset.
 * @returns {object[]} Loaded frame textures.
 */
function resolveFramesForCritter(
  runtime,
  critter,
  preset
) {
  const frames =
    Array.isArray(
      critter.frames
    )
      ? critter.frames
      : resolveDefaultPresetFrames(
          runtime,
          preset
        );

  if (
    !Array.isArray(
      frames
    )
  ) {
    throw new Error(
      `${MODULE_TITLE} | Loaded frames are unavailable for critter "${String(critter.id)}".`
    );
  }

  return frames;
}

function resolveDefaultPresetFrames(
  runtime,
  preset
) {
  const defaultFrameSet =
    resolvePresetAnimationFrameSetDefinition(
      preset
    );

  return runtime.frames.get(
    createPresetFrameSetCacheKey(
      preset,
      defaultFrameSet.id
    )
  );
}


/**
 * Normalise a respawn population level without borrowing the viewed level.
 *
 * Missing or invalid values resolve to Base elevation 0. Respawned critters
 * inherit the population level they were created with and must not become
 * cross-level interactable during reset.
 *
 * @param {unknown} value - Candidate level descriptor.
 * @returns {Readonly<object>} Normalised level descriptor.
 */
function normaliseRespawnPopulationLevel(
  value
) {
  const candidate =
    value &&
    typeof value === "object" &&
    !Array.isArray(
      value
    )
      ? value
      : {};

  const provider =
    normaliseOptionalRespawnIdentifier(
      candidate.provider ??
      candidate.levelProvider
    ) ??
    "base";

  return Object.freeze({
    provider,
    levelProvider:
      provider,
    levelId:
      normaliseOptionalRespawnIdentifier(
        candidate.levelId ??
        candidate.id
      ) ??
      "base",
    levelLabel:
      normaliseOptionalRespawnIdentifier(
        candidate.levelLabel ??
        candidate.label ??
        candidate.name
      ) ??
      "Base Level",
    elevationBand:
      normaliseRespawnElevationBand(
        candidate.elevationBand
      )
  });
}

/**
 * @param {unknown} value - Candidate elevation band.
 * @returns {Readonly<{bottom:number,top:number}>} Finite band.
 */
function normaliseRespawnElevationBand(
  value
) {
  const candidate =
    value &&
    typeof value === "object" &&
    !Array.isArray(
      value
    )
      ? value
      : {};

  const bottom =
    normaliseRespawnElevationBoundary(
      candidate.bottom,
      0
    );

  const top =
    normaliseRespawnElevationBoundary(
      candidate.top,
      bottom
    );

  return Object.freeze({
    bottom:
      Math.min(
        bottom,
        top
      ),
    top:
      Math.max(
        bottom,
        top
      )
  });
}

/**
 * @param {unknown} value - Candidate boundary.
 * @param {number} fallback - Fallback boundary.
 * @returns {number} Finite boundary.
 */
function normaliseRespawnElevationBoundary(
  value,
  fallback
) {
  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  )
    ? numericValue
    : fallback;
}

/**
 * @param {unknown} value - Candidate identifier.
 * @returns {string|null} Trimmed identifier or null.
 */
function normaliseOptionalRespawnIdentifier(
  value
) {
  if (
    value === null ||
    value === undefined
  ) {
    return null;
  }

  const text =
    String(
      value
    ).trim();

  return text.length >
    0
    ? text
    : null;
}

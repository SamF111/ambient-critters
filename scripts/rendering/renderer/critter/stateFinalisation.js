// scripts/rendering/renderer/critter/stateFinalisation.js

/**
 * Purpose
 *
 * This renderer helper completes the generic runtime fields on a mutable
 * CritterType-created critter state. It exists so species modules own
 * type-specific state, while the renderer enforces the shared lifecycle,
 * scaling, sprite, and diagnostics contract.
 */

import {
  DEFAULT_CRITTER_RENDER_DEPTH_BAND,
  DEFAULT_CRITTER_RENDER_LAYER_MODE,
  DEFAULT_CRITTER_RENDER_Z_INDEX,
  MODULE_TITLE
} from "../../../module/moduleConstants.js";

import {
  CRITTER_LIFECYCLE_STATES,
  validateLifecycleNumber
} from "../../../critterState/critterLifecycle.js";

import {
  createCritterSeed,
  createSeededRandom,
  normaliseInitialLifecycleEntropySeed
} from "../../../util/seededRandom.js";

import {
  initialiseCritterMotivationState
} from "../../../critterState/critterMotivation.js";

import {
  configureNonInteractiveDisplayObject
} from "../layers/critterContainerLifecycle.js";

import {
  applyMovementVariationToCritterState
} from "./movementVariation.js";

import {
  applySceneScaleToCritterState
} from "./scaleComposition.js";

import {
  resolveBaseCritterAlpha
} from "./alphaState.js";

import {
  normaliseFrameIndex,
  resolveCritterFrameCount,
  resolveInitialDisplayedFrameIndex
} from "./frameState.js";

import {
  resolveCritterFrameSetId,
  resolvePresetDefaultFrameSetId
} from "./presetFrames.js";

import {
  normaliseNonNegativeInteger,
  normaliseNonNegativeNumber,
  normaliseOptionalPositiveFiniteNumber,
  normaliseOptionalIdentifier,
  normaliseOptionalSeed
} from "../support/rendererNumberUtils.js";

import {
  normaliseSquishProgress
} from "./squishProgress.js";

import {
  clearCritterWebCaptureRuntimeState
} from "../../../integrations/dynamicWebs/CritterWebCaptureService.js";

import {
  normaliseRendererBoolean,
  normaliseRendererLevelId,
  normaliseRendererLevelLabel,
  normaliseRendererLevelMetadata,
  normaliseRendererLevelProvider,
  normaliseRendererRenderDepthBand,
  normaliseRendererRenderLayerMode,
  normaliseRendererZIndex,
  resolvePresetPopulationId
} from "../support/rendererValidation.js";

/**
 * Complete and validate the generic fields required on every rendered state.
 *
 * CritterType.createState() remains responsible for species-specific fields.
 * The type-generated unscaled size is retained as critter.speciesScale. The
 * Scene multiplier is retained as critter.sceneScale and the grid-size
 * multiplier is retained as critter.gridSizeScaleMultiplier, while
 * critter.scale is the final rendered scale used by animation and collision
 * systems.
 *
 * This helper ensures future renderer, animation, squashing, and respawn code
 * can rely on one shared runtime contract.
 *
 * @param {object} options - Created-state values.
 */
export function finaliseCreatedCritterState({
  critter,
  critterId,
  index,
  critterType,
  preset,
  frames,
  lifecycle,
  respawnSeed,
  squishProgress,
  sceneScale,
  gridSizeScale,
  populationId = null,
  renderPolicy = null,
  populationLevel = null,
  initialEntropySeed = null,
  currentTime = null,
  resetMotivation = false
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
      `${MODULE_TITLE} | CritterType.createState() must return a mutable object.`
    );
  }

  if (
    !critter.sprite ||
    critter.sprite.destroyed ===
      true
  ) {
    throw new Error(
      `${MODULE_TITLE} | Critter "${critterId}" has no usable PIXI sprite.`
    );
  }

  critter.id =
    critterId;

  critter.index =
    normaliseNonNegativeInteger(
      index,
      "critter.index"
    );

  critter.typeId =
    critterType.typeId;

  critter.populationId =
    normaliseOptionalIdentifier(
      populationId ??
      critter.populationId
    ) ??
    resolvePresetPopulationId(
      preset
    );

  initialiseCritterRenderPolicyState({
    critter,
    renderPolicy
  });

  initialiseCritterLevelState({
    critter,
    populationLevel
  });

  critter.critterType =
    critterType;

  critter.preset =
    preset;

  critter.lifecycle =
    validateLifecycleNumber(
      lifecycle,
      "critter.lifecycle"
    );

  critter.respawnSeed =
    normaliseOptionalSeed(
      respawnSeed
    );

  critter.squishProgress =
    normaliseSquishProgress({
      value:
        squishProgress ??
        critter.squishProgress ??
        0,

      threshold:
        critterType.getSquishThreshold(
          preset
        ),

      contextLabel:
        `Critter "${critterId}" squish progress`
    });

  critter.frames =
    frames;

  initialiseCritterAnimationFrameSetState({
    critter,
    preset
  });

  applySceneScaleToCritterState({
    critter,
    sceneScale,
    gridSizeScale,

    contextLabel:
      `Critter "${critterId}"`
  });

  applyMovementVariationToCritterState({
    critter,
    critterId,
    index,
    preset,
    lifecycle:
      critter.lifecycle,
    respawnSeed,
    initialEntropySeed
  });

  if (
    critter.deathRecord ===
      undefined
  ) {
    critter.deathRecord =
      null;
  }

  if (
    !Object.values(
      CRITTER_LIFECYCLE_STATES
    ).includes(
      critter.lifecycleState
    )
  ) {
    critter.lifecycleState =
      CRITTER_LIFECYCLE_STATES.ALIVE;
  }

  initialiseCritterMotivationState({
    critter,

    configuration:
      preset?.motivation ??
      critterType?.configuration?.motivation,

    currentTime,

    random:
      critter.random,

    randomInitialHunger:
      true,

    reset:
      resetMotivation
  });

  initialiseCritterInitialRevealState({
    critter,
    critterId,
    index,
    preset,
    respawnSeed,
    lifecycle:
      critter.lifecycle,
    initialEntropySeed,
    currentTime
  });

  const displayedFrameIndex =
    resolveInitialDisplayedFrameIndex(
      critter,
      preset
    );

  critter.displayedFrameIndex =
    displayedFrameIndex;

  critter.animationFrame =
    normaliseFrameIndex(
      critter.animationFrame ??
      displayedFrameIndex,
      resolveCritterFrameCount(
        critter,
        preset
      )
    );

  critter.baseAlpha =
    resolveBaseCritterAlpha(
      critter
    );

  critter.alpha =
    critter.baseAlpha;

  critter.renderAlpha =
    critter.alpha;

  critter.visualAlpha =
    critter.alpha;

  critter.timeSensitivityActive =
    critter.timeSensitivityActive !==
      false;

  critter.timeSensitivitySuppressed =
    critter.timeSensitivitySuppressed ===
      true;

  critter.timeSensitivityActivityMultiplier =
    1;

  critter.timeSensitivityActiveCap =
    null;

  critter.timeSensitivityInactiveBehavior =
    critter.timeSensitivityInactiveBehavior ??
    "suppress";

  critter.timeSensitivityFadeStartedAt =
    null;

  critter.timeSensitivityFadeDurationMs =
    0;

  critter.timeSensitivityAlphaMultiplier =
    1;

  critter.viewportVisible =
    critter.viewportVisible !==
      false;

  critter.offscreenElapsedMs =
    normaliseNonNegativeNumber(
      critter.offscreenElapsedMs,
      0
    );

  critter.squashPending =
    critter.squashPending ===
      true;

  critter.squashable =
    critter.squashable !==
      false;

  clearCritterWebCaptureRuntimeState(
    critter
  );

  configureNonInteractiveDisplayObject(
    critter.sprite
  );
}


/**
 * Initialise an optional render-only reveal delay for newly created lifecycles.
 *
 * @param {object} options - Reveal state values.
 */
function initialiseCritterInitialRevealState({
  critter,
  critterId,
  index,
  preset,
  respawnSeed,
  lifecycle,
  initialEntropySeed,
  currentTime
}) {
  const revealConfiguration =
    resolveInitialRevealConfiguration(
      preset
    );

  if (!revealConfiguration) {
    critter.initialRevealStartedAt =
      null;
    critter.initialRevealDelayMs =
      0;
    critter.initialRevealDurationMs =
      0;

    return;
  }

  const resolvedInitialEntropySeed =
    normaliseInitialLifecycleEntropySeed({
      lifecycle,
      respawnSeed,
      initialEntropySeed
    });

  const random =
    createSeededRandom(
      createCritterSeed(
        preset?.id ?? "preset",
        [
          String(critterId),
          "initial-reveal",
          `lifecycle=${String(lifecycle ?? 0)}`,
          `respawn=${String(respawnSeed ?? "initial")}`,
          `entropy=${String(resolvedInitialEntropySeed ?? "none")}`
        ].join("-"),
        index
      )
    );

  critter.initialRevealStartedAt =
    normaliseNonNegativeNumber(
      currentTime,
      Date.now()
    );

  critter.initialRevealDelayMs =
    randomRange(
      random,
      revealConfiguration.minimumDelayMs,
      revealConfiguration.maximumDelayMs
    );

  critter.initialRevealDurationMs =
    revealConfiguration.fadeDurationMs;
}

/**
 * @param {object|null} preset - Active preset.
 * @returns {Readonly<object>|null} Reveal configuration.
 */
function resolveInitialRevealConfiguration(
  preset
) {
  const range =
    Array.isArray(
      preset?.initialRevealDelayRangeMs
    ) &&
    preset.initialRevealDelayRangeMs.length ===
      2
      ? preset.initialRevealDelayRangeMs
      : null;

  if (!range) {
    return null;
  }

  const firstDelay =
    normaliseNonNegativeNumber(
      range[0],
      0
    );

  const secondDelay =
    normaliseNonNegativeNumber(
      range[1],
      firstDelay
    );

  const minimumDelayMs =
    Math.min(
      firstDelay,
      secondDelay
    );

  const maximumDelayMs =
    Math.max(
      firstDelay,
      secondDelay
    );

  const fadeDurationMs =
    normaliseOptionalPositiveFiniteNumber(
      preset?.initialRevealFadeDurationMs
    ) ?? 0;

  if (
    maximumDelayMs <=
      0 &&
    fadeDurationMs <=
      0
  ) {
    return null;
  }

  return Object.freeze({
    minimumDelayMs,
    maximumDelayMs,
    fadeDurationMs
  });
}


/**
 * Initialise generic animation frame-set runtime fields.
 *
 * @param {object} options - Animation state values.
 */
function initialiseCritterAnimationFrameSetState({
  critter,
  preset
}) {
  const frameSetId =
    resolveCritterFrameSetId(
      critter,
      preset
    );

  critter.activeFrameSetId =
    frameSetId;

  critter.animationFrameSetId =
    frameSetId;

  critter.previousFrameSetId =
    critter.previousFrameSetId ??
    null;

  const defaultFrameSetId =
    resolvePresetDefaultFrameSetId(
      preset
    );

  critter.resolvedFrameSetId =
    frameSetId ===
      defaultFrameSetId
      ? frameSetId
      : null;

  if (
    frameSetId !==
    defaultFrameSetId
  ) {
    critter.frames =
      null;
  }

  critter.animationElapsedMs =
    normaliseNonNegativeNumber(
      critter.animationElapsedMs,
      0
    );

  critter.animationFinished =
    critter.animationFinished ===
      true;

  critter.animationLoopCount =
    normaliseNonNegativeInteger(
      critter.animationLoopCount ??
      0,
      "critter.animationLoopCount"
    );

  if (
    critter.deathFrameSetId ===
      undefined
  ) {
    critter.deathFrameSetId =
      null;
  }
}

/**
 * @param {Function} random - Random source.
 * @param {number} minimum - Minimum value.
 * @param {number} maximum - Maximum value.
 * @returns {number} Random value.
 */
function randomRange(
  random,
  minimum,
  maximum
) {
  const unit =
    typeof random ===
      "function"
      ? random()
      : Math.random();

  return minimum +
    (
      maximum -
      minimum
    ) *
      Math.min(
        Math.max(
          unit,
          0
        ),
        0.999999999
      );
}

/**
 * Initialise render policy fields on one critter.
 *
 * @param {object} options - Render policy values.
 */
function initialiseCritterRenderPolicyState({
  critter,
  renderPolicy = null
}) {
  const policy =
    renderPolicy &&
    typeof renderPolicy ===
      "object" &&
    !Array.isArray(
      renderPolicy
    )
      ? renderPolicy
      : critter.renderPolicy;

  const layerMode =
    normaliseRendererRenderLayerMode(
      critter.renderLayerMode ??
      critter.layerMode ??
      policy?.layerMode ??
      policy?.renderLayerMode ??
      DEFAULT_CRITTER_RENDER_LAYER_MODE
    );

  const depthBand =
    normaliseRendererRenderDepthBand(
      critter.renderDepthBand ??
      critter.depthBand ??
      policy?.depthBand ??
      policy?.renderDepthBand ??
      DEFAULT_CRITTER_RENDER_DEPTH_BAND
    );

  const baseZIndex =
    normaliseRendererZIndex(
      policy?.baseZIndex ??
      policy?.zIndex ??
      DEFAULT_CRITTER_RENDER_Z_INDEX
    );

  const depthOffset =
    normaliseRendererZIndex(
      critter.renderDepthOffset ??
      critter.depthOffset ??
      policy?.depthOffset ??
      0,
      0
    );

  const zIndex =
    normaliseRendererZIndex(
      critter.zIndex ??
      critter.renderDepth ??
      baseZIndex +
        depthOffset
    );

  critter.renderPolicy =
    Object.freeze({
      layerMode,
      renderLayerMode:
        layerMode,
      depthBand,
      renderDepthBand:
        depthBand,
      zIndex,
      baseZIndex,
      depthOffset,
      source:
        policy?.source ??
        null
    });

  critter.renderLayerMode =
    layerMode;

  critter.renderDepthBand =
    depthBand;

  critter.zIndex =
    zIndex;

  critter.renderDepth =
    zIndex;

  critter.renderDepthOffset =
    depthOffset;
}

/**
 * Initialise level/elevation fields on one critter.
 *
 * @param {object} options - Level values.
 */
function initialiseCritterLevelState({
  critter,
  populationLevel = null
}) {
  const rawLevel =
    normaliseRendererLevelMetadata(
      populationLevel ??
      critter.populationLevel ??
      critter.level ??
      {
        provider:
          critter.provider ??
          critter.levelProvider,
        levelProvider:
          critter.levelProvider ??
          critter.provider,
        levelId:
          critter.levelId,
        levelLabel:
          critter.levelLabel,
        elevationBand:
          critter.elevationBand
      }
    );

  const level =
    Object.freeze({
      ...rawLevel,
      elevationBand:
        normaliseFiniteCritterElevationBand(
          rawLevel.elevationBand
        )
    });

  critter.populationLevel =
    level;

  critter.level =
    level;

  critter.provider =
    normaliseRendererLevelProvider(
      level.provider
    );

  critter.levelProvider =
    critter.provider;

  critter.levelId =
    normaliseRendererLevelId(
      level.levelId
    );

  critter.levelLabel =
    normaliseRendererLevelLabel(
      level.levelLabel
    );

  critter.elevationBand =
    level.elevationBand;

  critter.visibleByLevel =
    normaliseRendererBoolean(
      critter.visibleByLevel,
      true
    );

  applyCritterSpriteElevation(
    critter.sprite,
    critter.elevationBand
  );
}

/**
 * Normalise a critter elevation band.
 *
 * Missing, stale, or non-finite values resolve to the Base point elevation 0.
 * Critter state must never carry an all-levels band into fleeing or squashing.
 *
 * @param {unknown} value - Candidate elevation band.
 * @returns {Readonly<{bottom:number,top:number}>} Finite elevation band.
 */
function normaliseFiniteCritterElevationBand(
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
    normaliseFiniteCritterElevationBoundary(
      candidate.bottom,
      0
    );

  const top =
    normaliseFiniteCritterElevationBoundary(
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
function normaliseFiniteCritterElevationBoundary(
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
 * Apply population elevation to the PIXI sprite for Foundry/Levels-aware
 * display sorting and visibility integrations.
 *
 * @param {object|null} sprite - PIXI display object.
 * @param {object|null} elevationBand - Critter elevation band.
 */
function applyCritterSpriteElevation(
  sprite,
  elevationBand
) {
  if (
    !sprite ||
    typeof sprite !== "object"
  ) {
    return;
  }

  sprite.elevation =
    normaliseFiniteCritterElevationBoundary(
      elevationBand?.bottom,
      0
    );
}

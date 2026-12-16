// scripts/rendering/animation/spritesheetState.js

/**
 * Purpose
 *
 * This module owns cadenced animation frame-set clock advancement and
 * throttled texture refreshes for visible living critters. It does not resolve
 * behaviour, lifecycle authority, render depth, or population construction.
 */

import {
  getCritterRefreshRate
} from "../../config/moduleSettings.js";

import {
  normaliseElapsedTime,
  normaliseFrameIndex,
  positiveModulo
} from "./numberUtils.js";

import {
  isCritterAliveForSimulation
} from "./lifecycleState.js";

import {
  resolveCritterFrames,
  resolveCritterFrameSetDefinition,
  resolveCritterFrameSetId,
  resolveCritterPreset,
  setCritterFrameSet
} from "../renderer/critter/presetFrames.js";

import {
  assignCritterTexture
} from "../renderer/critter/frameState.js";

import {
  isUsableCritter
} from "./validation.js";

const DEFAULT_TEXTURE_REFRESH_FPS = 30;


/**
 * Accumulate logical source time and refresh visible animations on cadence.
 *
 * The ticker adds elapsed time without traversing critters. When the configured
 * texture cadence is due, one traversal advances each visible critter by the
 * accumulated time and applies its current texture. Dead critters,
 * level-hidden populations, and critters hidden by Foundry vision are excluded,
 * so visual-only animation remains suspended while they are hidden.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {object} preset - Active critter preset.
 * @param {object} timingState - Timing accumulators.
 * @param {number} deltaMS - Safe elapsed time.
 */
export function updateSpritesheetAnimation(
  runtime,
  preset,
  timingState,
  deltaMS,
  options = {}
) {
  void preset;

  const refreshState =
    prepareSpritesheetAnimationRefresh(
      runtime,
      timingState,
      deltaMS,
      options
    );

  if (!refreshState) {
    return null;
  }

  refreshVisibleCritterAnimations(
    runtime,
    refreshState
  );

  return refreshState;
}


/**
 * Advance the shared animation cadence without traversing critters.
 *
 * The returned mutable refresh state is intentionally lightweight. The normal
 * animation loop passes it into the render traversal so visibility is resolved
 * once before any frame work. Direct callers can continue using
 * updateSpritesheetAnimation(), which consumes the same state through the
 * compatibility traversal below.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {object} timingState - Timing accumulators.
 * @param {number} deltaMS - Safe elapsed time.
 * @returns {object|null} Due refresh state, or null before cadence is due.
 */
export function prepareSpritesheetAnimationRefresh(
  runtime,
  timingState,
  deltaMS,
  options = {}
) {
  const elapsedMS =
    normaliseElapsedTime(
      deltaMS
    );

  timingState.logicalAnimationElapsedMs =
    normaliseElapsedTime(
      timingState.logicalAnimationElapsedMs
    ) +
    elapsedMS;

  timingState.textureRefreshAccumulatorMs =
    normaliseElapsedTime(
      timingState.textureRefreshAccumulatorMs
    ) +
    elapsedMS;

  const textureRefreshDurationMs =
    1000 / getSafeTextureRefreshRate();

  const forceTextureRefresh =
    runtime.textureRefreshRequested === true;

  if (
    !forceTextureRefresh &&
    timingState.textureRefreshAccumulatorMs <
      textureRefreshDurationMs
  ) {
    return null;
  }

  const accumulatedAnimationElapsedMs =
    timingState.logicalAnimationElapsedMs;

  timingState.logicalAnimationElapsedMs =
    0;

  timingState.textureRefreshAccumulatorMs =
    forceTextureRefresh
      ? 0
      : positiveModulo(
          timingState.textureRefreshAccumulatorMs,
          textureRefreshDurationMs
        );

  runtime.textureRefreshRequested =
    false;

  return {
    elapsedMS:
      accumulatedAnimationElapsedMs,
    forceTextureRefresh,
    processedCritterCount:
      0,
    textureWriteCount:
      0,
    unchangedTextureCount:
      0,
    heldTextureCount:
      0,
    holdTextureWrites:
      options?.holdTextureWrites ===
        true
  };
}


/**
 * Advance and, when necessary, refresh one already-visible living critter.
 *
 * Visibility, level, LOD, and basic usability are deliberately owned by the
 * caller. This keeps the normal render path to one population traversal. The
 * compatibility traversal used by updateSpritesheetAnimation() performs those
 * guards before calling this helper.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {object} critter - Mutable critter state.
 * @param {object|null} refreshState - Due cadence state.
 * @returns {boolean} True when the PIXI texture reference changed.
 */
export function applyCritterSpritesheetAnimation(
  runtime,
  critter,
  refreshState
) {
  if (
    !refreshState ||
    !isCritterAliveForSimulation(
      critter
    )
  ) {
    return false;
  }

  return applyCritterSpritesheetAnimationState(
    runtime,
    critter,
    refreshState
  );
}


function applyCritterSpritesheetAnimationState(
  runtime,
  critter,
  refreshState
) {
  refreshState.processedCritterCount +=
    1;

  const safeElapsedMS =
    normaliseElapsedTime(
      refreshState.elapsedMS
    );

  const critterPreset =
    resolveCritterPreset(
      critter
    );

  normaliseCritterActiveFrameSetState(
    critter,
    critterPreset
  );

  let frameSet =
    resolveCritterFrameSetDefinition(
      critter,
      critterPreset
    );

  if (critter.animationPaused !== true) {
    advanceCritterAnimationClock({
      critter,
      frameSet,
      elapsedMS:
        safeElapsedMS
    });

    /*
     * A completed one-shot may have switched to its onComplete frame set.
     * Re-normalise before resolving textures so the replacement frame set is
     * displayed during this same refresh.
     */
    normaliseCritterActiveFrameSetState(
      critter,
      critterPreset
    );

    if (
      critter.animationFrameSetId !==
        frameSet.id
    ) {
      frameSet =
        resolveCritterFrameSetDefinition(
          critter,
          critterPreset
        );
    }
  }

  const targetFrameIndex =
    critter.animationPaused ===
      true
      ? resolvePausedCritterFrameIndex(
          critter,
          frameSet
        )
      : resolveCurrentCritterFrameIndex(
          critter,
          frameSet
        );

  const cachedFrames =
    Array.isArray(
      critter.frames
    )
      ? critter.frames
      : null;

  const cachedTexture =
    cachedFrames?.[
      targetFrameIndex
    ] ??
    null;

  const retainableDisplayedTexture =
    resolveRetainableDisplayedTexture(
      critter
    );

  if (
    refreshState.holdTextureWrites ===
      true &&
    retainableDisplayedTexture &&
    cachedTexture
  ) {
    recordHeldTextureResult({
      refreshState,
      currentTexture:
        retainableDisplayedTexture,
      nextTexture:
        cachedTexture
    });

    return false;
  }

  if (
    refreshState.forceTextureRefresh !==
      true &&
    cachedTexture &&
    critter.sprite?.texture ===
      cachedTexture
  ) {
    critter.animationFrame =
      targetFrameIndex;

    critter.displayedFrameIndex =
      targetFrameIndex;

    refreshState.unchangedTextureCount +=
      1;

    return false;
  }

  const critterFrames =
    resolveCritterFrames(
      runtime,
      critter,
      critterPreset
    );

  if (!critterFrames) {
    return false;
  }

  const nextTexture =
    critterFrames[
      targetFrameIndex
    ];

  if (!nextTexture) {
    return false;
  }

  if (
    refreshState.holdTextureWrites ===
      true &&
    retainableDisplayedTexture
  ) {
    recordHeldTextureResult({
      refreshState,
      currentTexture:
        retainableDisplayedTexture,
      nextTexture
    });

    return false;
  }

  const textureChanged =
    assignCritterTexture(
      critter,
      nextTexture,
      targetFrameIndex
    ) ===
      true;

  if (textureChanged) {
    refreshState.textureWriteCount +=
      1;
  } else {
    refreshState.unchangedTextureCount +=
      1;
  }

  return textureChanged;
}


/**
 * Return an existing usable displayed texture that may be retained safely.
 *
 * Missing or destroyed textures are not eligible: those must still be
 * populated during a diagnostic capture so newly created or rebuilt critters
 * do not disappear.
 *
 * @param {object|null} critter - Mutable critter state.
 * @returns {object|null} Retainable texture or null.
 */
function resolveRetainableDisplayedTexture(
  critter
) {
  const currentTexture =
    critter?.sprite?.texture ??
    null;

  return currentTexture &&
    currentTexture.destroyed !==
      true
    ? currentTexture
    : null;
}

/**
 * Record whether a held refresh would have changed the displayed texture.
 *
 * Displayed-frame fields remain untouched. The animation clock and frame-set
 * lifecycle have already advanced, while the visible texture remains exactly
 * as it was at the start of the capture.
 *
 * @param {object} options - Texture comparison values.
 */
function recordHeldTextureResult({
  refreshState,
  currentTexture,
  nextTexture
}) {
  const counterName =
    currentTexture ===
      nextTexture
      ? "unchangedTextureCount"
      : "heldTextureCount";

  refreshState[counterName] =
    normaliseNonNegativeInteger(
      refreshState[counterName]
    ) +
    1;
}

/**
 * Resolve the viewport-maintained render-only collection.
 *
 * Legacy and direct-test runtimes without the collection retain the original
 * full-population fallback.
 *
 * @param {object|null} runtime - Runtime owner.
 * @returns {object[]} Critters eligible for render-only animation work.
 */
function resolveRuntimeRenderCritters(
  runtime
) {
  if (
    Array.isArray(
      runtime?.renderActiveCritters
    )
  ) {
    return runtime.renderActiveCritters;
  }

  return Array.isArray(
    runtime?.critters
  )
    ? runtime.critters
    : [];
}

/**
 * Advance each viewport-, level-, and vision-visible living critter's
 * animation frame-set clock.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {number} deltaMS - Safe elapsed time in milliseconds.
 */
function refreshVisibleCritterAnimations(
  runtime,
  refreshState
) {
  for (const critter of resolveRuntimeRenderCritters(
    runtime
  )) {
    if (
      !isUsableCritter(critter) ||
      critter.viewportVisible !== true ||
      critter.renderLodVisible === false ||
      critter.visibleByLevel === false ||
      critter.visibleByVision === false ||
      !isCritterAliveForSimulation(critter)
    ) {
      continue;
    }

    applyCritterSpritesheetAnimation(
      runtime,
      critter,
      refreshState
    );
  }
}

/**
 * Advance one visible critter by the elapsed time accumulated since the last
 * texture refresh.
 *
 * @param {object} options - Animation values.
 */
function advanceCritterAnimationClock({
  critter,
  frameSet,
  elapsedMS
}) {
  if (elapsedMS <= 0) {
    return;
  }

  const animationCycleDurationMs =
    resolveAnimationCycleDurationMs(
      frameSet
    );

  if (animationCycleDurationMs <= 0) {
    return;
  }

  const frameRateMultiplier =
    resolveScaleAnimationFrameRateMultiplier(
      critter
    );

  const advancedElapsedMs =
    normaliseElapsedTime(
      critter.animationElapsedMs
    ) +
    elapsedMS *
      frameRateMultiplier;

  if (frameSet.loop === false) {
    advanceOneShotFrameSet({
      critter,
      frameSet,
      animationCycleDurationMs,
      advancedElapsedMs
    });

    return;
  }

  if (
    advancedElapsedMs >=
      animationCycleDurationMs
  ) {
    critter.animationLoopCount =
      normaliseNonNegativeInteger(
        critter.animationLoopCount
      ) +
      Math.floor(
        advancedElapsedMs /
        animationCycleDurationMs
      );
  }

  critter.animationElapsedMs =
    positiveModulo(
      advancedElapsedMs,
      animationCycleDurationMs
    );

  critter.animationFinished =
    false;
}


/**
 * Advance a non-looping animation frame set.
 *
 * @param {object} options - One-shot values.
 */
function advanceOneShotFrameSet({
  critter,
  frameSet,
  animationCycleDurationMs,
  advancedElapsedMs
}) {
  if (advancedElapsedMs < animationCycleDurationMs) {
    critter.animationElapsedMs =
      advancedElapsedMs;

    critter.animationFinished =
      false;

    return;
  }

  critter.animationElapsedMs =
    animationCycleDurationMs;

  critter.animationFinished =
    true;

  critter.animationLoopCount =
    normaliseNonNegativeInteger(
      critter.animationLoopCount
    ) +
    1;

  if (frameSet.onComplete) {
    setCritterFrameSet(
      critter,
      frameSet.onComplete
    );
  }
}

/**
 * Detect direct behaviour-side frame-set changes and reset clip-local state.
 *
 * @param {object} critter - Mutable critter state.
 * @param {object} preset - Resolved preset.
 */
function normaliseCritterActiveFrameSetState(
  critter,
  preset
) {
  const frameSetId =
    resolveCritterFrameSetId(
      critter,
      preset
    );

  if (critter.activeFrameSetId !== frameSetId) {
    critter.activeFrameSetId =
      frameSetId;
  }

  if (
    critter.animationFrameSetId ===
    frameSetId
  ) {
    return;
  }

  critter.previousFrameSetId =
    critter.animationFrameSetId ??
    critter.previousFrameSetId ??
    null;

  critter.animationFrameSetId =
    frameSetId;

  critter.resolvedFrameSetId =
    null;

  critter.frames =
    null;

  critter.animationElapsedMs =
    0;

  critter.animationFrame =
    0;

  critter.displayedFrameIndex =
    0;

  critter.animationFinished =
    false;

  critter.animationLoopCount =
    0;
}

/**
 * Resolve the animation frame-rate multiplier from the Scene-wide scale only.
 *
 * @param {object} critter - Mutable critter state.
 * @returns {number} Positive frame-rate multiplier.
 */
function resolveScaleAnimationFrameRateMultiplier(
  critter
) {
  const sceneScale =
    resolveCritterSceneScale(
      critter
    );

  return 1 /
    sceneScale;
}

/**
 * Resolve the Scene-wide scale stored on one critter state.
 *
 * @param {object|null} critter - Mutable critter state.
 * @returns {number} Positive finite Scene scale.
 */
function resolveCritterSceneScale(
  critter
) {
  const sceneScale =
    Number(
      critter?.sceneScale
    );

  if (
    Number.isFinite(sceneScale) &&
    sceneScale > 0
  ) {
    return sceneScale;
  }

  const sceneCritterScale =
    Number(
      critter?.sceneCritterScale
    );

  if (
    Number.isFinite(sceneCritterScale) &&
    sceneCritterScale > 0
  ) {
    return sceneCritterScale;
  }

  const globalScale =
    Number(
      critter?.globalScale
    );

  if (
    Number.isFinite(globalScale) &&
    globalScale > 0
  ) {
    return globalScale;
  }

  const globalCritterScale =
    Number(
      critter?.globalCritterScale
    );

  if (
    Number.isFinite(globalCritterScale) &&
    globalCritterScale > 0
  ) {
    return globalCritterScale;
  }

  return 1;
}

/**
 * Resolve the currently selected logical frame for one critter.
 *
 * @param {object} critter - Mutable local critter state.
 * @param {object} frameSet - Active frame-set definition.
 * @returns {number} Logical frame index before loop offset is applied.
 */
function resolveCritterLogicalAnimationFrame(
  critter,
  frameSet
) {
  const animationFps =
    Number(frameSet?.fps);

  const frameCount =
    Number(
      frameSet?.frameCount ??
      frameSet?.frames?.length
    );

  if (
    !Number.isFinite(animationFps) ||
    animationFps <= 0 ||
    !Number.isInteger(frameCount) ||
    frameCount <= 0
  ) {
    return 0;
  }

  const rawFrame =
    Math.floor(
      normaliseElapsedTime(
        critter.animationElapsedMs
      ) *
      animationFps /
      1000
    );

  if (frameSet.loop === false) {
    return Math.max(
      0,
      Math.min(
        frameCount - 1,
        rawFrame
      )
    );
  }

  return rawFrame % frameCount;
}

/**
 * Resolve the duration of one full animation frame-set cycle.
 *
 * @param {object|null} frameSet - Active frame-set definition.
 * @returns {number} Cycle duration in milliseconds, or zero when invalid.
 */
function resolveAnimationCycleDurationMs(
  frameSet
) {
  const animationFps =
    Number(frameSet?.fps);

  const frameCount =
    Number(
      frameSet?.frameCount ??
      frameSet?.frames?.length
    );

  if (
    !Number.isFinite(animationFps) ||
    animationFps <= 0 ||
    !Number.isInteger(frameCount) ||
    frameCount <= 0
  ) {
    return 0;
  }

  return (frameCount / animationFps) * 1000;
}

/**
 * Resolve the source-frame index for one active animation clip.
 *
 * @param {object} critter - Mutable local critter state.
 * @param {object} frameSet - Active frame-set definition.
 * @returns {number} Frame index within the active frame set.
 */
function resolveCurrentCritterFrameIndex(
  critter,
  frameSet
) {
  const frameCount =
    Number(
      frameSet?.frameCount ??
      frameSet?.frames?.length
    );

  const animationOffset =
    frameSet?.loop === false
      ? 0
      : Number.isInteger(
          critter.animationOffset
        )
        ? critter.animationOffset
        : normaliseFrameIndex(
            critter.animationFrame,
            frameCount
          );

  return positiveModulo(
    animationOffset +
      resolveCritterLogicalAnimationFrame(
        critter,
        frameSet
      ),
    frameCount
  );
}


/**
 * Resolve the displayed frame for one paused clip.
 *
 * @param {object} critter - Mutable local critter state.
 * @param {object} frameSet - Active frame-set definition.
 * @returns {number} Frame index within the active frame set.
 */
function resolvePausedCritterFrameIndex(
  critter,
  frameSet
) {
  return normaliseFrameIndex(
    critter.displayedFrameIndex,
    Number(
      frameSet?.frameCount ??
      frameSet?.frames?.length
    )
  );
}


/**
 * Return the current client's safe texture refresh rate.
 *
 * @returns {number} Positive refresh rate.
 */
function getSafeTextureRefreshRate() {
  const configuredValue = Number(getCritterRefreshRate());

  if (!Number.isFinite(configuredValue) || configuredValue <= 0) {
    return DEFAULT_TEXTURE_REFRESH_FPS;
  }

  return configuredValue;
}

/**
 * Normalise a non-negative integer.
 *
 * @param {unknown} value - Candidate value.
 * @returns {number} Non-negative integer.
 */
function normaliseNonNegativeInteger(
  value
) {
  const numericValue =
    Number(value);

  return Number.isInteger(numericValue) &&
    numericValue >= 0
    ? numericValue
    : 0;
}


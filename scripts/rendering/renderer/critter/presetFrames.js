// scripts/rendering/renderer/critter/presetFrames.js

/**
 * Purpose
 *
 * This renderer helper owns preset, animation frame-set, and texture-frame
 * resolution for mutable critter state. CritterType normalises each preset
 * into animation frame sets, allowing critters to switch between named sets
 * such as "walk", "flying", "landing", "idle", or "death".
 */

import {
  createPresetFrameSetCacheKey,
  resolvePresetAnimationFrameSetDefinition
} from "../../assets/textureAssets.js";

import {
  DEFAULT_ANIMATION_FRAME_SET_ID
} from "../../../critters/base/CritterType.js";

/**
 * Immutable frame-set definitions are shared by every critter using the same
 * registered preset. The source frame-set object is retained as the cache
 * revision so preset replacement or frame-set replacement invalidates the
 * entry without hashing the configuration in the render hot path.
 */
const frameSetDefinitionCacheByPreset =
  new WeakMap();

/**
 * Resolve the preset associated with one local critter.
 *
 * @param {object} critter - Mutable local critter state.
 * @returns {object|null} Resolved preset.
 */
export function resolveCritterPreset(
  critter
) {
  if (
    critter?.preset &&
    typeof critter.preset ===
      "object"
  ) {
    return critter.preset;
  }

  return null;
}

/**
 * Resolve the active animation frame-set ID for one critter.
 *
 * Missing or invalid IDs fall back to the preset default.
 *
 * @param {object|null} critter - Mutable local critter state.
 * @param {object|null} preset - Resolved preset.
 * @returns {string} Frame-set ID.
 */
export function resolveCritterFrameSetId(
  critter,
  preset
) {
  const requestedFrameSetId =
    normaliseOptionalIdentifier(
      critter?.activeFrameSetId
    );

  if (
    requestedFrameSetId &&
    hasPresetFrameSet(
      preset,
      requestedFrameSetId
    )
  ) {
    return requestedFrameSetId;
  }

  return resolvePresetDefaultFrameSetId(
    preset
  );
}

/**
 * Resolve the default animation frame-set ID for one preset.
 *
 * @param {object|null} preset - Resolved preset.
 * @returns {string} Frame-set ID.
 */
export function resolvePresetDefaultFrameSetId(
  preset
) {
  const defaultFrameSetId =
    normaliseOptionalIdentifier(
      preset?.animation?.defaultFrameSetId
    );

  if (
    defaultFrameSetId &&
    hasPresetFrameSet(
      preset,
      defaultFrameSetId
    )
  ) {
    return defaultFrameSetId;
  }

  if (
    hasPresetFrameSet(
      preset,
      DEFAULT_ANIMATION_FRAME_SET_ID
    )
  ) {
    return DEFAULT_ANIMATION_FRAME_SET_ID;
  }

  const firstFrameSetId =
    preset?.animation?.frameSets &&
    typeof preset.animation.frameSets ===
      "object"
      ? Object.keys(preset.animation.frameSets)[0]
      : null;

  return normaliseOptionalIdentifier(
    firstFrameSetId
  ) ??
    DEFAULT_ANIMATION_FRAME_SET_ID;
}

/**
 * Resolve the active animation frame-set definition for one critter.
 *
 * @param {object|null} critter - Mutable local critter state.
 * @param {object|null} preset - Resolved preset.
 * @returns {object} Normalised frame-set definition.
 */
export function resolveCritterFrameSetDefinition(
  critter,
  preset
) {
  const frameSetId =
    resolveCritterFrameSetId(
      critter,
      preset
    );

  const sourceFrameSet =
    resolvePresetFrameSetSource(
      preset,
      frameSetId
    );

  if (
    preset &&
    typeof preset ===
      "object"
  ) {
    const cachedDefinition =
      frameSetDefinitionCacheByPreset
        .get(preset)
        ?.get(frameSetId);

    if (
      cachedDefinition?.sourceFrameSet ===
        sourceFrameSet
    ) {
      return cachedDefinition.definition;
    }
  }

  const definition =
    resolvePresetAnimationFrameSetDefinition(
      preset,
      frameSetId
    );

  if (
    preset &&
    typeof preset ===
      "object"
  ) {
    let definitionsByFrameSet =
      frameSetDefinitionCacheByPreset.get(
        preset
      );

    if (!definitionsByFrameSet) {
      definitionsByFrameSet =
        new Map();

      frameSetDefinitionCacheByPreset.set(
        preset,
        definitionsByFrameSet
      );
    }

    definitionsByFrameSet.set(
      frameSetId,
      Object.freeze({
        sourceFrameSet,
        definition
      })
    );
  }

  return definition;
}

/**
 * Resolve the source configuration object used as the lightweight cache
 * revision for one frame set.
 *
 * @param {object|null} preset - Resolved preset.
 * @param {string} frameSetId - Resolved frame-set ID.
 * @returns {object|null} Source frame-set object or null.
 */
function resolvePresetFrameSetSource(
  preset,
  frameSetId
) {
  const sourceFrameSet =
    preset?.animation?.frameSets?.[
      frameSetId
    ];

  return sourceFrameSet &&
    typeof sourceFrameSet ===
      "object"
    ? sourceFrameSet
    : null;
}

/**
 * Resolve and retain the loaded frame array used by one critter.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {object} critter - Mutable local critter state.
 * @param {object|null} preset - Resolved critter preset.
 * @returns {object[]|null} Frame array or null.
 */
export function resolveCritterFrames(
  runtime,
  critter,
  preset
) {
  const frameSetId =
    resolveCritterFrameSetId(
      critter,
      preset
    );

  if (
    critter?.resolvedFrameSetId ===
      frameSetId &&
    Array.isArray(critter.frames) &&
    critter.frames.length > 0
  ) {
    return critter.frames;
  }

  const presetId =
    normaliseOptionalIdentifier(
      preset?.id
    );

  const cachedFrameSet =
    presetId &&
    frameSetId
      ? runtime.frames?.get?.(
          createPresetFrameSetCacheKey(
            presetId,
            frameSetId
          )
        )
      : null;

  if (
    Array.isArray(cachedFrameSet) &&
    cachedFrameSet.length > 0
  ) {
    critter.frames =
      cachedFrameSet;

    critter.resolvedFrameSetId =
      frameSetId;

    return cachedFrameSet;
  }

  return null;
}

/**
 * Switch one critter to a named frame set and reset clip-local playback state.
 *
 * Behaviour code may also assign critter.activeFrameSetId directly. This helper
 * gives future species modules a safer explicit API for one-shot clips.
 *
 * @param {object} critter - Mutable critter state.
 * @param {string} frameSetId - Target frame-set ID.
 * @param {object} [options={}] - Optional playback overrides.
 * @returns {boolean} True when a switch occurred.
 */
export function setCritterFrameSet(
  critter,
  frameSetId,
  options = {}
) {
  const validFrameSetId =
    normaliseOptionalIdentifier(
      frameSetId
    );

  if (
    !critter ||
    !validFrameSetId ||
    critter.activeFrameSetId ===
      validFrameSetId
  ) {
    return false;
  }

  critter.previousFrameSetId =
    critter.activeFrameSetId ??
    null;

  critter.activeFrameSetId =
    validFrameSetId;

  critter.resolvedFrameSetId =
    null;

  critter.frames =
    null;

  critter.animationElapsedMs =
    0;

  critter.animationFrame =
    Number.isInteger(options.startFrame)
      ? options.startFrame
      : 0;

  critter.displayedFrameIndex =
    critter.animationFrame;

  critter.animationFinished =
    false;

  critter.animationLoopCount =
    0;

  return true;
}

/**
 * Determine whether a preset contains a named frame set.
 *
 * @param {object|null} preset - Preset.
 * @param {string} frameSetId - Frame-set ID.
 * @returns {boolean} True when present.
 */
function hasPresetFrameSet(
  preset,
  frameSetId
) {
  return Boolean(
    preset?.animation?.frameSets &&
    Object.prototype.hasOwnProperty.call(
      preset.animation.frameSets,
      frameSetId
    )
  );
}

/**
 * Normalise an optional identifier.
 *
 * @param {unknown} value - Candidate value.
 * @returns {string|null} Identifier or null.
 */
function normaliseOptionalIdentifier(
  value
) {
  if (typeof value !== "string") {
    return null;
  }

  const trimmedValue =
    value.trim();

  return trimmedValue.length > 0
    ? trimmedValue
    : null;
}

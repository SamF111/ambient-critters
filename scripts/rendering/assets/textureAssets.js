// scripts/rendering/assets/textureAssets.js
// Purpose: Load shared source textures and own their aligned, cached animation frame views.

import {logDebug} from '../../diagnostics/loggingPolicy.js';

import {
  MODULE_ID,
  MODULE_TITLE
} from "../../module/moduleConstants.js";

import {
  reportDiagnostic
} from "../../diagnostics/diagnosticReporter.js";

import {
  createFrameTexture,
  destroyFrameTexture
} from "../../foundry/foundryCompatibility.js";

import {
  DEATH_FRAME_MODES,
  DEFAULT_ANIMATION_FRAME_SET_ID
} from "../../critters/base/CritterType.js";

import {
  getCritterTypeForPreset
} from "../../critters/registry/critterPresetRegistry.js";

import {
  getAmbientCrittersRuntime,
  requireAmbientCrittersRuntime
} from "../../runtime/runtimeRegistry.js";

/**
 * Spritesheet frame-set loads currently in progress.
 *
 * Entries are keyed by preset and frame-set ID. A frame set represents the
 * ordered animation clip actually consumed by runtime animation code.
 */
const pendingFrameLoads =
  new Map();

/**
 * Slicing metadata associated with every completed frame-set cache.
 */
const frameSetMetadata =
  new Map();

/**
 * Asset-cache generation used to invalidate asynchronous loads during final
 * module cleanup.
 */
let assetCacheGeneration = 0;

// Keep only crop geometry, never full decoded pixel buffers, between clip loads.
let frameRectanglesBySource = new WeakMap();

/**
 * Load and slice every animation frame set required by one registered preset.
 *
 * CritterType normalises preset animation into named frame sets such as
 * "walk", "flying", "landing", "idle", or "death". The default frame set is
 * returned for the current renderer tick path.
 *
 * @param {object} preset - Registered CritterType preset.
 * @returns {Promise<object[]>} Immutable default frame-set texture array.
 */
export async function loadPresetFrames(
  preset
) {
  const assetConfiguration =
    validatePresetAssetConfiguration(
      preset
    );

  const runtime =
    requireRuntime();

  const loadedFrameSets =
    new Map();

  for (const descriptor of assetConfiguration.frameSets.values()) {
    const frames =
      await loadPresetFrameSet({
        runtime,
        preset,
        descriptor
      });

    loadedFrameSets.set(
      descriptor.frameSetId,
      frames
    );
  }

  const defaultFrames =
    loadedFrameSets.get(
      assetConfiguration.defaultFrameSetId
    );

  if (!defaultFrames) {
    throw new Error(
      `${MODULE_TITLE} | Preset "${assetConfiguration.presetId}" did not load its default frame set "${assetConfiguration.defaultFrameSetId}".`
    );
  }

  return defaultFrames;
}

/**
 * Return one safe populated frame texture for a critter preset.
 *
 * This function does not initiate asset loading. The preset must already have
 * been loaded through loadPresetFrames(). The optional frameSetId is future-
 * ready for dedicated death sprites and other non-default animation clips.
 *
 * @param {object} preset - Registered CritterType preset.
 * @param {number} frameIndex - Zero-based frame index within the selected frame set.
 * @param {string|null} [frameSetId=null] - Optional animation frame-set ID.
 * @returns {object} Usable PIXI frame texture.
 */
export function getCritterFrameTexture(
  preset,
  frameIndex,
  frameSetId = null
) {
  const assetConfiguration =
    validatePresetAssetConfiguration(
      preset
    );

  const descriptor =
    resolveAssetDescriptor({
      assetConfiguration,
      frameSetId
    });

  const validFrameIndex =
    normaliseFrameIndex(
      frameIndex,
      descriptor.frameCount
    );

  const runtime =
    requireRuntime();

  const frames =
    getRuntimeFrameSet({
      runtime,
      descriptor
    });

  if (!Array.isArray(frames)) {
    throw new Error(
      `${MODULE_TITLE} | Frames for preset "${descriptor.presetId}" frame set "${descriptor.frameSetId}" have not been loaded.`
    );
  }

  validateCachedFrameSet({
    preset,
    descriptor,
    frames
  });

  const frameTexture =
    frames[validFrameIndex];

  validateFrameTexture(
    frameTexture,
    descriptor,
    validFrameIndex
  );

  return frameTexture;
}

/**
 * Create the stable runtime.frames cache key for one preset frame set.
 *
 * @param {object|string} presetOrPresetId - Preset object or preset ID.
 * @param {string} frameSetId - Frame-set ID.
 * @returns {string} Runtime frame-set cache key.
 */
export function createPresetFrameSetCacheKey(
  presetOrPresetId,
  frameSetId
) {
  const presetId =
    typeof presetOrPresetId ===
      "string"
      ? presetOrPresetId
      : presetOrPresetId?.id;

  return `preset-frame-set:${normaliseRequiredIdentifier(presetId, "preset.id")}:${normaliseRequiredIdentifier(frameSetId, "frameSetId")}`;
}

/**
 * Return the normalised animation frame-set definition for one preset.
 *
 * @param {object} preset - Critter preset.
 * @param {string|null} [frameSetId=null] - Requested frame-set ID.
 * @returns {object} Normalised frame-set definition.
 */
export function resolvePresetAnimationFrameSetDefinition(
  preset,
  frameSetId = null
) {
  const assetConfiguration =
    validatePresetAssetConfiguration(
      preset
    );

  const descriptor =
    resolveAssetDescriptor({
      assetConfiguration,
      frameSetId
    });

  return Object.freeze({
    id:
      descriptor.frameSetId,
    texture:
      descriptor.texturePath,
    columns:
      descriptor.columns,
    rows:
      descriptor.rows,
    frames:
      Object.freeze(
        descriptor.sourceFrames.slice()
      ),
    frameCount:
      descriptor.frameCount,
    fps:
      descriptor.fps,
    loop:
      descriptor.loop,
    onComplete:
      descriptor.onComplete,
    omitTransparentBorders:
      descriptor.omitTransparentBorders,
    trimTopPixels:
      descriptor.trimTopPixels
  });
}

/**
 * Destroy all frame textures owned by Ambient Critters.
 *
 * A Set prevents duplicate destruction during cleanup when separate frame-set
 * caches share texture objects.
 *
 * @param {object|null} [runtime=getAmbientCrittersRuntime()] - Ambient Critters runtime.
 */
export function releaseOwnedFrameTextures(
  runtime = getAmbientCrittersRuntime()
) {
  assetCacheGeneration +=
    1;

  pendingFrameLoads.clear();
  frameSetMetadata.clear();
  frameRectanglesBySource = new WeakMap();

  if (!runtime) {
    return;
  }

  const destroyedFrameTextures =
    new Set();

  for (const frames of runtime.frames.values()) {
    if (!Array.isArray(frames)) {
      continue;
    }

    for (const frameTexture of frames) {
      if (
        !frameTexture ||
        destroyedFrameTextures.has(frameTexture)
      ) {
        continue;
      }

      destroyedFrameTextures.add(frameTexture);
      destroyFrameTexture(frameTexture);
    }
  }

  runtime.frames.clear();
  runtime.textures.clear();
}

/**
 * Load one preset frame set, returning a cached array when available.
 *
 * @param {object} options - Loading values.
 * @returns {Promise<object[]>} Immutable frame textures.
 */
async function loadPresetFrameSet({
  runtime,
  preset,
  descriptor
}) {
  const cachedFrames =
    getRuntimeFrameSet({
      runtime,
      descriptor
    });

  if (Array.isArray(cachedFrames)) {
    try {
      validateCachedFrameSet({
        preset,
        descriptor,
        frames:
          cachedFrames
      });

      return cachedFrames;
    } catch (error) {
      if (
        !doesCachedFrameSetRequireReload({
          runtime,
          descriptor,
          frames:
            cachedFrames
        })
      ) {
        throw error;
      }

      invalidateCachedTexturePath({
        runtime,
        descriptor,
        error
      });
    }
  }

  const pendingEntry =
    pendingFrameLoads.get(
      descriptor.cacheKey
    );

  if (pendingEntry) {
    if (
      pendingEntry.configurationKey !==
      descriptor.configurationKey
    ) {
      throw new Error(
        `${MODULE_TITLE} | Frame set "${descriptor.frameSetId}" for preset "${descriptor.presetId}" is already loading with a different spritesheet configuration.`
      );
    }

    return pendingEntry.promise;
  }

  const loadGeneration =
    assetCacheGeneration;

  const loadPromise =
    loadAndSliceFrameSet({
      runtime,
      descriptor,
      loadGeneration
    });

  pendingFrameLoads.set(
    descriptor.cacheKey,
    {
      configurationKey:
        descriptor.configurationKey,
      promise:
        loadPromise
    }
  );

  try {
    const frames =
      await loadPromise;

    validateFixedDeathFrameTexture(
      preset,
      descriptor,
      frames
    );

    return frames;
  } finally {
    const currentPendingEntry =
      pendingFrameLoads.get(
        descriptor.cacheKey
      );

    if (currentPendingEntry?.promise === loadPromise) {
      pendingFrameLoads.delete(
        descriptor.cacheKey
      );
    }
  }
}

/**
 * Load a source texture and construct one ordered animation frame set.
 *
 * @param {object} options - Loading values.
 * @returns {Promise<object[]>} Immutable populated frame array.
 */
async function loadAndSliceFrameSet({
  runtime,
  descriptor,
  loadGeneration
}) {
  let sourceTexture =
    runtime.textures.get(
      descriptor.texturePath
    );

  if (
    sourceTexture &&
    !isSourceTextureUsable(
      sourceTexture
    )
  ) {
    frameRectanglesBySource.delete(sourceTexture);
    runtime.textures.delete(
      descriptor.texturePath
    );

    sourceTexture =
      null;
  }

  if (!sourceTexture) {
    sourceTexture =
      await loadSourceTexture(
        descriptor
      );

    if (!sourceTexture) {
      throw new Error(
        `${MODULE_TITLE} | Failed to load spritesheet: ${descriptor.texturePath}`
      );
    }

    if (loadGeneration !== assetCacheGeneration) {
      throw new Error(
        `${MODULE_TITLE} | Discarded an obsolete spritesheet load for "${descriptor.texturePath}".`
      );
    }

    runtime.textures.set(
      descriptor.texturePath,
      sourceTexture
    );
  }

  let dimensions =
    null;
  const frames =
    [];
  try {
    dimensions =
      getTextureDimensions(
        sourceTexture
      );

    validateSheetDimensions({
      texturePath:
        descriptor.texturePath,
      width:
        dimensions.width,
      height:
        dimensions.height,
      columns:
        descriptor.columns,
      rows:
        descriptor.rows,
      sourceFrames:
        descriptor.sourceFrames
    });

    const rectangles = resolveFrameSourceRectangles({sourceTexture, dimensions, descriptor});

    for (let frameIndex = 0; frameIndex < rectangles.length; frameIndex += 1) {
      const rectangle = rectangles[frameIndex];

      const frameTexture =
        createFrameTexture(
          sourceTexture,
          rectangle
        );

      validateFrameTexture(
        frameTexture,
        descriptor,
        frameIndex
      );

      frames.push(
        frameTexture
      );
    }

    if (loadGeneration !== assetCacheGeneration) {
      throw new Error(
        `${MODULE_TITLE} | Discarded obsolete frame textures for "${descriptor.texturePath}".`
      );
    }

    const immutableFrames =
      Object.freeze(
        frames.slice()
      );

    frameSetMetadata.set(
      descriptor.cacheKey,
      Object.freeze({
        presetId:
          descriptor.presetId,
        typeId:
          descriptor.typeId,
        frameSetId:
          descriptor.frameSetId,
        texturePath:
          descriptor.texturePath,
        columns:
          descriptor.columns,
        rows:
          descriptor.rows,
        sourceFrames:
          Object.freeze(
            descriptor.sourceFrames.slice()
          ),
        frameCount:
          descriptor.frameCount,
        configurationKey:
          descriptor.configurationKey,
        omitTransparentBorders:
          descriptor.omitTransparentBorders,
        trimTopPixels:
          descriptor.trimTopPixels
      })
    );

    runtime.frames.set(
      descriptor.cacheKey,
      immutableFrames
    );

    logDebug(
      `${MODULE_ID} | Loaded ${immutableFrames.length} frames for preset "${descriptor.presetId}" frame set "${descriptor.frameSetId}" from ${descriptor.texturePath} (${dimensions.width} × ${dimensions.height}, ${descriptor.columns} × ${descriptor.rows} grid).`
    );

    return immutableFrames;
  } catch (error) {
    reportFrameSetLoadFailure({
      descriptor,
      dimensions:
        dimensions,
      error
    });

    for (const frameTexture of frames) {
      destroyFrameTexture(
        frameTexture
      );
    }

    throw error;
  }
}

function reportFrameSetLoadFailure({
  descriptor,
  dimensions,
  error
}) {
  reportDiagnostic({
    code:
      "asset.frame-set-build-failed",
    severity:
      "error",
    message:
      `Failed to build frame set "${descriptor.frameSetId}" for preset "${descriptor.presetId}" from ${descriptor.texturePath}.`,
    nextAction:
      "Check that the spritesheet file exists, its grid matches the preset/type JSON, and every requested source frame is inside the grid.",
    context:
      {
      presetId:
        descriptor.presetId,
      typeId:
        descriptor.typeId,
      frameSetId:
        descriptor.frameSetId,
      texturePath:
        descriptor.texturePath,
      columns:
        descriptor.columns,
      rows:
        descriptor.rows,
      sourceFrames:
        descriptor.sourceFrames,
      frameCount:
        descriptor.frameCount,
      textureWidth:
        dimensions?.width ?? null,
      textureHeight:
        dimensions?.height ?? null,
      omitTransparentBorders:
        descriptor.omitTransparentBorders ===
          true,
      trimTopPixels:
        descriptor.trimTopPixels
      },
    error
  });
}

/**
 * Determine whether a cached frame set failed because PIXI or Foundry has
 * invalidated one of its textures.
 *
 * Configuration conflicts and incorrect frame counts remain hard failures.
 * Only destroyed or otherwise unusable cached texture objects are eligible for
 * automatic reload.
 *
 * @param {object} options - Cache inspection values.
 * @returns {boolean} True when the cached asset should be discarded and reloaded.
 */
function doesCachedFrameSetRequireReload({
  runtime,
  descriptor,
  frames
}) {
  if (
    frames.some(
      (frameTexture) =>
        !isFrameTextureUsable(
          frameTexture
        )
    )
  ) {
    return true;
  }

  const sourceTexture =
    runtime.textures.get(
      descriptor.texturePath
    );

  return Boolean(
    sourceTexture &&
    !isSourceTextureUsable(
      sourceTexture
    )
  );
}

/**
 * Remove every cached frame set backed by one stale source texture.
 *
 * Separate animation frame sets may share the same spritesheet. Invalidating
 * all matching cache entries prevents one surviving frame-set array from
 * retaining another destroyed source reference.
 *
 * @param {object} options - Cache invalidation values.
 */
function invalidateCachedTexturePath({
  runtime,
  descriptor,
  error
}) {
  const cacheKeys =
    new Set([
      descriptor.cacheKey
    ]);

  for (
    const [
      cacheKey,
      metadata
    ] of frameSetMetadata.entries()
  ) {
    if (
      metadata?.texturePath ===
        descriptor.texturePath
    ) {
      cacheKeys.add(
        cacheKey
      );
    }
  }

  const discardedFrames =
    new Set();

  for (const cacheKey of cacheKeys) {
    const frames =
      runtime.frames.get(
        cacheKey
      );

    if (Array.isArray(frames)) {
      for (const frameTexture of frames) {
        if (
          !frameTexture ||
          discardedFrames.has(
            frameTexture
          )
        ) {
          continue;
        }

        discardedFrames.add(
          frameTexture
        );

        if (
          frameTexture.destroyed !==
            true
        ) {
          destroyFrameTexture(
            frameTexture
          );
        }
      }
    }

    runtime.frames.delete(
      cacheKey
    );

    frameSetMetadata.delete(
      cacheKey
    );

    pendingFrameLoads.delete(
      cacheKey
    );
  }

  frameRectanglesBySource.delete(runtime.textures.get(descriptor.texturePath));
  runtime.textures.delete(
    descriptor.texturePath
  );

  reportDiagnostic({
    code:
      "asset.stale-frame-cache-reloaded",
    severity:
      "warn",
    message:
      `Discarded stale cached frames for ${descriptor.texturePath}; the spritesheet will be loaded again.`,
    context: {
      presetId:
        descriptor.presetId,
      typeId:
        descriptor.typeId,
      frameSetId:
        descriptor.frameSetId,
      texturePath:
        descriptor.texturePath,
      clearedFrameSetCount:
        cacheKeys.size,
      discardedFrameCount:
        discardedFrames.size
    },
    nextAction:
      "No action is normally required. If this warning repeats continuously without Scene or canvas changes, inspect renderer cleanup for shared-texture destruction.",
    error
  });
}

/**
 * Determine whether a loaded source texture is still safe to slice.
 *
 * @param {unknown} texture - Candidate source texture.
 * @returns {boolean} True when usable.
 */
function isSourceTextureUsable(
  texture
) {
  return Boolean(
    texture &&
    typeof texture ===
      "object" &&
    texture.destroyed !==
      true &&
    texture.valid !==
      false &&
    texture.source?.destroyed !==
      true &&
    texture.baseTexture?.destroyed !==
      true
  );
}

/**
 * Determine whether one cached frame texture is still safe to render.
 *
 * @param {unknown} frameTexture - Candidate frame texture.
 * @returns {boolean} True when usable.
 */
function isFrameTextureUsable(
  frameTexture
) {
  return Boolean(
    frameTexture &&
    typeof frameTexture ===
      "object" &&
    frameTexture.destroyed !==
      true &&
    frameTexture.valid !==
      false &&
    frameTexture.source?.destroyed !==
      true &&
    frameTexture.baseTexture?.destroyed !==
      true
  );
}

/**
 * Validate an already cached frame set against one preset descriptor.
 *
 * @param {object} options - Cache validation values.
 */
function validateCachedFrameSet({
  preset,
  descriptor,
  frames
}) {
  if (
    frames.length !==
    descriptor.frameCount
  ) {
    throw new Error(
      `${MODULE_TITLE} | Cached frame set "${descriptor.frameSetId}" for preset "${descriptor.presetId}" contains ${frames.length} frames but requires ${descriptor.frameCount}.`
    );
  }

  const metadata =
    frameSetMetadata.get(
      descriptor.cacheKey
    );

  if (metadata) {
    if (
      metadata.configurationKey !==
      descriptor.configurationKey
    ) {
      throw new Error(
        `${MODULE_TITLE} | Preset "${descriptor.presetId}" frame set "${descriptor.frameSetId}" conflicts with the cached asset configuration.`
      );
    }
  } else {
    frameSetMetadata.set(
      descriptor.cacheKey,
      Object.freeze({
        presetId:
          descriptor.presetId,
        typeId:
          descriptor.typeId,
        frameSetId:
          descriptor.frameSetId,
        texturePath:
          descriptor.texturePath,
        columns:
          descriptor.columns,
        rows:
          descriptor.rows,
        sourceFrames:
          Object.freeze(
            descriptor.sourceFrames.slice()
          ),
        frameCount:
          descriptor.frameCount,
        configurationKey:
          descriptor.configurationKey,
        omitTransparentBorders:
          descriptor.omitTransparentBorders,
        trimTopPixels:
          descriptor.trimTopPixels
      })
    );
  }

  for (let frameIndex = 0; frameIndex < descriptor.frameCount; frameIndex += 1) {
    validateFrameTexture(
      frames[frameIndex],
      descriptor,
      frameIndex
    );
  }

  validateFixedDeathFrameTexture(
    preset,
    descriptor,
    frames
  );
}

/**
 * Validate and normalise all generic asset fields for a preset.
 *
 * @param {object} preset - Candidate critter preset.
 * @returns {object} Normalised immutable asset configuration.
 */
function validatePresetAssetConfiguration(
  preset
) {
  if (
    !preset ||
    typeof preset !==
      "object" ||
    Array.isArray(preset)
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | A critter preset object is required.`
    );
  }

  const critterType =
    getCritterTypeForPreset(
      preset
    );

  if (
    !critterType ||
    typeof critterType.validatePreset !==
      "function"
  ) {
    throw new Error(
      `${MODULE_TITLE} | Preset "${String(preset.id)}" has no registered CritterType validator.`
    );
  }

  critterType.validatePreset(
    preset
  );

  const presetId =
    normaliseRequiredIdentifier(
      preset.id,
      "preset.id"
    );

  const typeId =
    normaliseRequiredIdentifier(
      preset.typeId,
      `preset "${presetId}" typeId`
    );

  const animation =
    normalisePresetAnimationContract(
      preset,
      presetId
    );

  const frameSets =
    new Map();

  for (const [frameSetId, frameSet] of Object.entries(animation.frameSets)) {
    const descriptor =
      createFrameSetDescriptor({
        presetId,
        typeId,
        frameSetId,
        frameSet,
        isDefaultFrameSet:
          frameSetId ===
          animation.defaultFrameSetId
      });

    frameSets.set(
      frameSetId,
      descriptor
    );
  }

  validateFixedDeathFrameDefinition({
    preset,
    frameSets,
    defaultFrameSetId:
      animation.defaultFrameSetId
  });

  return Object.freeze({
    presetId,
    typeId,
    defaultFrameSetId:
      animation.defaultFrameSetId,
    frameSets:
      Object.freeze(frameSets),
    defaultDescriptor:
      frameSets.get(animation.defaultFrameSetId)
  });
}

/**
 * Resolve a descriptor from a frame-set ID or the preset default.
 *
 * @param {object} options - Resolution values.
 * @returns {object} Frame-set descriptor.
 */
function resolveAssetDescriptor({
  assetConfiguration,
  frameSetId
}) {
  const resolvedFrameSetId =
    normaliseOptionalIdentifier(frameSetId) ??
    assetConfiguration.defaultFrameSetId;

  const descriptor =
    assetConfiguration.frameSets.get(
      resolvedFrameSetId
    );

  if (!descriptor) {
    throw new Error(
      `${MODULE_TITLE} | Preset "${assetConfiguration.presetId}" has no animation frame set "${resolvedFrameSetId}".`
    );
  }

  return descriptor;
}

/**
 * Return a runtime cached frame-set array.
 *
 * @param {object} options - Cache values.
 * @returns {object[]|null} Frames or null.
 */
function getRuntimeFrameSet({
  runtime,
  descriptor
}) {
  const keyedFrames =
    runtime.frames.get(
      descriptor.cacheKey
    );

  if (Array.isArray(keyedFrames)) {
    return keyedFrames;
  }

  return null;
}

/**
 * Normalise the animation block on a preset.
 *
 * @param {object} preset - Preset.
 * @param {string} presetId - Preset ID.
 * @returns {object} Normalised animation data.
 */
function normalisePresetAnimationContract(
  preset,
  presetId
) {
  const animation =
    preset.animation &&
    typeof preset.animation ===
      "object" &&
    !Array.isArray(preset.animation)
      ? preset.animation
      : null;

  const rawFrameSets =
    animation?.frameSets &&
    typeof animation.frameSets ===
      "object" &&
    !Array.isArray(animation.frameSets)
      ? animation.frameSets
      : null;

  if (rawFrameSets) {
    const defaultFrameSetId =
      normaliseOptionalIdentifier(
        animation.defaultFrameSetId
      ) ??
      (Object.prototype.hasOwnProperty.call(rawFrameSets, DEFAULT_ANIMATION_FRAME_SET_ID)
        ? DEFAULT_ANIMATION_FRAME_SET_ID
        : Object.keys(rawFrameSets)[0]);

    if (!defaultFrameSetId) {
      throw new Error(
        `${MODULE_TITLE} | Preset "${presetId}" animation.frameSets cannot be empty.`
      );
    }

    if (!Object.prototype.hasOwnProperty.call(rawFrameSets, defaultFrameSetId)) {
      throw new Error(
        `${MODULE_TITLE} | Preset "${presetId}" defaultFrameSetId "${defaultFrameSetId}" does not exist.`
      );
    }

    return Object.freeze({
      defaultFrameSetId,
      frameSets:
        rawFrameSets
    });
  }

  throw new Error(
    `${MODULE_TITLE} | Preset "${presetId}" requires animation.frameSets.`
  );
}

/**
 * Create one immutable frame-set descriptor from a normalised frame-set block.
 *
 * @param {object} options - Descriptor values.
 * @returns {object} Descriptor.
 */
function createFrameSetDescriptor({
  presetId,
  typeId,
  frameSetId,
  frameSet,
  isDefaultFrameSet
}) {
  const texturePath =
    normaliseRequiredIdentifier(
      frameSet.texture,
      `preset "${presetId}" frame set "${frameSetId}" texture`
    );

  const columns =
    normalisePositiveInteger(
      frameSet.columns,
      `preset "${presetId}" frame set "${frameSetId}" columns`
    );

  const rows =
    normalisePositiveInteger(
      frameSet.rows,
      `preset "${presetId}" frame set "${frameSetId}" rows`
    );

  const sourceCellCount =
    columns *
    rows;

  const sourceFrames =
    normaliseSourceFrameArray({
      frames:
        frameSet.frames,
      fallbackFrameCount:
        frameSet.frameCount,
      sourceCellCount,
      contextLabel:
        `preset "${presetId}" frame set "${frameSetId}" frames`
    });

  const frameCount =
    sourceFrames.length;

  const fps =
    normalisePositiveFiniteNumber(
      frameSet.fps,
      `preset "${presetId}" frame set "${frameSetId}" fps`
    );

  const loop =
    frameSet.loop !==
      false;

  const onComplete =
    normaliseOptionalIdentifier(
      frameSet.onComplete
    );

  const omitTransparentBorders =
    frameSet.omitTransparentBorders ===
      true;

  const trimTopPixels =
    normaliseNonNegativeInteger(
      frameSet.trimTopPixels ??
        0,
      `preset "${presetId}" frame set "${frameSetId}" trimTopPixels`
    );

  const cacheKey =
    createPresetFrameSetCacheKey(
      presetId,
      frameSetId
    );

  return Object.freeze({
    presetId,
    typeId,
    frameSetId,
    texturePath,
    columns,
    rows,
    sourceFrames:
      Object.freeze(sourceFrames),
    frameCount,
    fps,
    loop,
    onComplete,
    omitTransparentBorders,
    trimTopPixels,
    isDefaultFrameSet:
      isDefaultFrameSet === true,
    cacheKey,
    configurationKey:
      createFrameConfigurationKey({
        texturePath,
        columns,
        rows,
        sourceFrames,
        omitTransparentBorders,
        trimTopPixels
      })
  });
}

/**
 * Validate a fixed-frame or frame-set death definition before loading assets.
 *
 * @param {object} options - Death validation values.
 */
function validateFixedDeathFrameDefinition({
  preset,
  frameSets,
  defaultFrameSetId
}) {
  const death =
    preset.death;

  if (
    death?.frameMode !==
      DEATH_FRAME_MODES.FIXED &&
    death?.frameMode !==
      DEATH_FRAME_MODES.FRAME_SET
  ) {
    return;
  }

  const frameSetId =
    normaliseOptionalIdentifier(
      death.frameSetId
    ) ??
    defaultFrameSetId;

  const descriptor =
    frameSets.get(
      frameSetId
    );

  if (!descriptor) {
    throw new Error(
      `${MODULE_TITLE} | Preset "${String(preset.id)}" death frame set "${frameSetId}" does not exist.`
    );
  }

  const frameIndex =
    death.frameMode ===
      DEATH_FRAME_MODES.FRAME_SET &&
    death.frameIndex ===
      undefined
      ? 0
      : death.frameIndex;

  normaliseFrameIndex(
    frameIndex,
    descriptor.frameCount,
    `preset "${String(preset.id)}" death frame`
  );
}

/**
 * Confirm that a configured death frame has a usable loaded texture.
 *
 * @param {object} preset - Critter preset.
 * @param {object} descriptor - Descriptor currently being validated.
 * @param {object[]} frames - Loaded frame textures for descriptor.
 */
function validateFixedDeathFrameTexture(
  preset,
  descriptor,
  frames
) {
  const death =
    preset.death;

  if (
    death?.frameMode !==
      DEATH_FRAME_MODES.FIXED &&
    death?.frameMode !==
      DEATH_FRAME_MODES.FRAME_SET
  ) {
    return;
  }

  const deathFrameSetId =
    normaliseOptionalIdentifier(
      death.frameSetId
    ) ??
    normaliseOptionalIdentifier(
      preset.animation?.defaultFrameSetId
    ) ??
    DEFAULT_ANIMATION_FRAME_SET_ID;

  if (
    deathFrameSetId !==
    descriptor.frameSetId
  ) {
    return;
  }

  const deathFrameIndex =
    normaliseFrameIndex(
      death.frameMode ===
        DEATH_FRAME_MODES.FRAME_SET &&
      death.frameIndex ===
        undefined
        ? 0
        : death.frameIndex,
      descriptor.frameCount,
      `preset "${descriptor.presetId}" death frame`
    );

  validateFrameTexture(
    frames[deathFrameIndex],
    descriptor,
    deathFrameIndex
  );
}

/**
 * Validate one created or cached frame texture.
 *
 * @param {unknown} frameTexture - Candidate frame texture.
 * @param {object} descriptor - Normalised asset descriptor.
 * @param {number} frameIndex - Populated frame index in the selected frame set.
 */
function validateFrameTexture(
  frameTexture,
  descriptor,
  frameIndex
) {
  if (
    !frameTexture ||
    typeof frameTexture !==
      "object"
  ) {
    throw new Error(
      `${MODULE_TITLE} | Preset "${descriptor.presetId}" frame set "${descriptor.frameSetId}" has no texture for frame ${frameIndex}.`
    );
  }

  if (
    !isFrameTextureUsable(
      frameTexture
    )
  ) {
    throw new Error(
      `${MODULE_TITLE} | Preset "${descriptor.presetId}" frame set "${descriptor.frameSetId}" frame ${frameIndex} is empty or destroyed.`
    );
  }
}

/**
 * Calculate one spritesheet cell using proportional rounded boundaries.
 *
 * @param {object} options - Grid and cell coordinates.
 * @returns {{x: number, y: number, width: number, height: number}}
 */
function createGridRectangle({
  sheetWidth,
  sheetHeight,
  columns,
  rows,
  column,
  row
}) {
  const left =
    Math.round((column * sheetWidth) / columns);

  const right =
    Math.round(((column + 1) * sheetWidth) / columns);

  const top =
    Math.round((row * sheetHeight) / rows);

  const bottom =
    Math.round(((row + 1) * sheetHeight) / rows);

  const rectangle = {
    x:
      left,
    y:
      top,
    width:
      right - left,
    height:
      bottom - top
  };

  if (
    rectangle.width <= 0 ||
    rectangle.height <= 0
  ) {
    throw new Error(
      `${MODULE_TITLE} | Calculated an invalid spritesheet rectangle at column ${column}, row ${row}.`
    );
  }

  return rectangle;
}

/**
 * Cache static sheet crop geometry by source identity and slicing configuration.
 * Pixel readback is lazy and scoped to one clip load; repeated cells and clips
 * share rectangles without retaining a decoded RGBA copy. Source reloads and
 * full asset cleanup invalidate the cache.
 */
function resolveFrameSourceRectangles({sourceTexture, dimensions, descriptor}) {
  let cache = frameRectanglesBySource.get(sourceTexture);
  if (!cache) {
    cache = new Map();
    frameRectanglesBySource.set(sourceTexture, cache);
  }
  const prefix = [dimensions.width, dimensions.height, descriptor.columns,
    descriptor.rows, descriptor.trimTopPixels ?? 0, descriptor.omitTransparentBorders === true].join(":");
  let texturePixelData;
  return descriptor.sourceFrames.map(sourceFrameIndex => {
    const key = prefix + ":" + sourceFrameIndex;
    if (cache.has(key)) return cache.get(key);
    if (descriptor.omitTransparentBorders && texturePixelData === undefined) {
      texturePixelData = resolveTexturePixelData({sourceTexture, dimensions});
    }
    const rectangle = createFrameSourceRectangle({
      sourceTexture, texturePixelData, descriptor,
      sheetWidth: dimensions.width, sheetHeight: dimensions.height,
      columns: descriptor.columns, rows: descriptor.rows,
      column: sourceFrameIndex % descriptor.columns,
      row: Math.floor(sourceFrameIndex / descriptor.columns)
    });
    cache.set(key, rectangle);
    return rectangle;
  });
}

/**
 * Create a frame rectangle, optionally dropping transparent border rows and
 * columns inside the logical grid cell.
 *
 * @param {object} options - Grid, texture, and descriptor values.
 * @returns {{x: number, y: number, width: number, height: number}}
 */
function createFrameSourceRectangle({
  sourceTexture,
  texturePixelData,
  descriptor,
  sheetWidth,
  sheetHeight,
  columns,
  rows,
  column,
  row
}) {
  const rectangle =
    createGridRectangle({
      sheetWidth,
      sheetHeight,
      columns,
      rows,
      column,
      row
    });

  const croppedRectangle =
    applyFixedFrameRectangleTrim({
      rectangle,
      descriptor
    });

  if (
    descriptor.omitTransparentBorders !==
      true
  ) {
    return withFramePlacement(croppedRectangle, rectangle);
  }

  if (!texturePixelData) {
    throw new Error(
      `${MODULE_TITLE} | Preset "${descriptor.presetId}" frame set "${descriptor.frameSetId}" requested transparent-border omission, but pixel data is unavailable for ${descriptor.texturePath}.`
    );
  }

  return withFramePlacement(omitTransparentBorderRowsAndColumns({
    rectangle: croppedRectangle,
    sourceTexture,
    texturePixelData
  }), rectangle);
}

/** Preserve the logical cell size and offset so trimming never moves the sprite pivot. */
function withFramePlacement(frame, cell) {
  if (frame.x === cell.x && frame.y === cell.y &&
      frame.width === cell.width && frame.height === cell.height) return frame;
  return {
    ...frame,
    orig: {x: 0, y: 0, width: cell.width, height: cell.height},
    trim: {x: frame.x - cell.x, y: frame.y - cell.y, width: frame.width, height: frame.height}
  };
}

/** Apply explicit frame-rectangle trims before optional transparent scanning. */
function applyFixedFrameRectangleTrim({
  rectangle,
  descriptor
}) {
  const trimTopPixels =
    descriptor.trimTopPixels ??
    0;

  if (trimTopPixels <= 0) {
    return rectangle;
  }

  const croppedRectangle = {
    x:
      rectangle.x,
    y:
      rectangle.y +
      trimTopPixels,
    width:
      rectangle.width,
    height:
      rectangle.height -
      trimTopPixels
  };

  if (
    croppedRectangle.width <= 0 ||
    croppedRectangle.height <= 0
  ) {
    throw new Error(
      `${MODULE_TITLE} | Preset "${descriptor.presetId}" frame set "${descriptor.frameSetId}" trimTopPixels ${trimTopPixels} removes the entire spritesheet cell.`
    );
  }

  return croppedRectangle;
}

/**
 * Shrink one frame rectangle to the non-transparent pixels it contains.
 *
 * @param {object} options - Pixel and rectangle values.
 * @returns {{x: number, y: number, width: number, height: number}}
 */
function omitTransparentBorderRowsAndColumns({
  rectangle,
  sourceTexture,
  texturePixelData
}) {
  const sampleOffset =
    resolvePixelDataSampleOffset({
      texturePixelData,
      sourceTexture,
      rectangle
    });

  let minimumX =
    rectangle.width;

  let minimumY =
    rectangle.height;

  let maximumX =
    -1;

  let maximumY =
    -1;

  for (let y = 0; y < rectangle.height; y += 1) {
    for (let x = 0; x < rectangle.width; x += 1) {
      const sampleX =
        rectangle.x +
        sampleOffset.x +
        x;

      const sampleY =
        rectangle.y +
        sampleOffset.y +
        y;

      if (
        sampleX < 0 ||
        sampleY < 0 ||
        sampleX >= texturePixelData.width ||
        sampleY >= texturePixelData.height
      ) {
        continue;
      }

      const alphaIndex =
        (
          (
            sampleY *
            texturePixelData.width
          ) +
          sampleX
        ) *
          4 +
        3;

      if (
        Number(
          texturePixelData.data[alphaIndex]
        ) <= 0
      ) {
        continue;
      }

      minimumX =
        Math.min(
          minimumX,
          x
        );

      minimumY =
        Math.min(
          minimumY,
          y
        );

      maximumX =
        Math.max(
          maximumX,
          x
        );

      maximumY =
        Math.max(
          maximumY,
          y
        );
    }
  }

  if (
    maximumX < minimumX ||
    maximumY < minimumY
  ) {
    return rectangle;
  }

  return {
    x:
      rectangle.x +
      minimumX,
    y:
      rectangle.y +
      minimumY,
    width:
      maximumX -
      minimumX +
      1,
    height:
      maximumY -
      minimumY +
      1
  };
}

/**
 * Resolve RGBA pixel data for transparent-border trimming.
 *
 * @param {object} options - Source texture values.
 * @returns {{width:number,height:number,data:ArrayLike<number>}|null}
 */
function resolveTexturePixelData({
  sourceTexture,
  dimensions
}) {
  const directPixelData =
    resolveDirectTexturePixelData({
      sourceTexture,
      dimensions
    });

  if (directPixelData) {
    return directPixelData;
  }

  const canvasPixelData =
    resolveCanvasTexturePixelData({
      sourceTexture,
      dimensions
    });

  return canvasPixelData;
}

function resolveDirectTexturePixelData({
  sourceTexture,
  dimensions
}) {
  const candidates = [
    sourceTexture?.pixelData,
    sourceTexture?.pixels,
    sourceTexture?.source?.pixelData,
    sourceTexture?.source?.pixels,
    sourceTexture?.source?.resource?.pixelData,
    sourceTexture?.source?.resource?.pixels,
    sourceTexture?.source?.resource?.source?.pixelData,
    sourceTexture?.source?.resource?.source?.pixels,
    sourceTexture?.baseTexture?.resource?.pixelData,
    sourceTexture?.baseTexture?.resource?.pixels,
    sourceTexture?.baseTexture?.resource?.source?.pixelData,
    sourceTexture?.baseTexture?.resource?.source?.pixels
  ];

  for (const candidate of candidates) {
    const pixelData =
      normalisePixelDataCandidate({
        candidate,
        fallbackWidth:
          dimensions.width,
        fallbackHeight:
          dimensions.height
      });

    if (pixelData) {
      return pixelData;
    }
  }

  return null;
}

function normalisePixelDataCandidate({
  candidate,
  fallbackWidth,
  fallbackHeight
}) {
  if (!candidate) {
    return null;
  }

  const data =
    candidate.data ??
    candidate.rgba ??
    candidate;

  if (!isPixelArray(data)) {
    return null;
  }

  const width =
    normalisePositiveIntegerCandidate(
      candidate.width,
      fallbackWidth
    );

  const height =
    normalisePositiveIntegerCandidate(
      candidate.height,
      fallbackHeight
    );

  if (
    data.length <
    width *
      height *
      4
  ) {
    return null;
  }

  return {
    width,
    height,
    data
  };
}

function isPixelArray(
  value
) {
  return (
    Array.isArray(
      value
    ) ||
    ArrayBuffer.isView(
      value
    )
  ) &&
    Number.isInteger(
      value.length
    );
}

function normalisePositiveIntegerCandidate(
  value,
  fallbackValue
) {
  const numericValue =
    Number(
      value
    );

  return Number.isInteger(
    numericValue
  ) &&
    numericValue > 0
    ? numericValue
    : fallbackValue;
}

function resolveCanvasTexturePixelData({
  sourceTexture,
  dimensions
}) {
  const documentObject =
    globalThis.document;

  if (
    !documentObject ||
    typeof documentObject.createElement !==
      "function"
  ) {
    return null;
  }

  const canvas =
    documentObject.createElement(
      "canvas"
    );

  if (
    !canvas ||
    typeof canvas.getContext !==
      "function"
  ) {
    return null;
  }

  canvas.width =
    dimensions.width;

  canvas.height =
    dimensions.height;

  const context =
    canvas.getContext(
      "2d",
      {
        willReadFrequently:
          true
      }
    );

  if (
    !context ||
    typeof context.drawImage !==
      "function" ||
    typeof context.getImageData !==
      "function"
  ) {
    return null;
  }

  for (const candidate of getDrawableTextureSources(sourceTexture)) {
    try {
      context.clearRect?.(
        0,
        0,
        dimensions.width,
        dimensions.height
      );

      context.drawImage(
        candidate,
        0,
        0,
        dimensions.width,
        dimensions.height
      );

      const imageData =
        context.getImageData(
          0,
          0,
          dimensions.width,
          dimensions.height
        );

      return {
        width:
          imageData.width ??
          dimensions.width,
        height:
          imageData.height ??
          dimensions.height,
        data:
          imageData.data
      };
    } catch {
      // Try the next source candidate; PIXI versions expose different shapes.
    }
  }

  return null;
}

function getDrawableTextureSources(
  sourceTexture
) {
  return [
    sourceTexture?.source?.resource?.source,
    sourceTexture?.source?.resource,
    sourceTexture?.baseTexture?.resource?.source,
    sourceTexture?.baseTexture?.resource,
    sourceTexture?.resource?.source,
    sourceTexture?.resource,
    sourceTexture?.source,
    sourceTexture
  ].filter(
    (candidate) =>
      candidate &&
      typeof candidate ===
        "object"
  );
}

function resolvePixelDataSampleOffset({
  texturePixelData,
  sourceTexture
}) {
  if (
    texturePixelData.width ===
      getWholePositiveNumber(
        sourceTexture?.orig?.width ??
          sourceTexture?.frame?.width ??
          sourceTexture?.width
      ) &&
    texturePixelData.height ===
      getWholePositiveNumber(
        sourceTexture?.orig?.height ??
          sourceTexture?.frame?.height ??
          sourceTexture?.height
      )
  ) {
    return {
      x:
        0,
      y:
        0
    };
  }

  return {
    x:
      finiteNumberOrZero(
        sourceTexture?.frame?.x
      ),
    y:
      finiteNumberOrZero(
        sourceTexture?.frame?.y
      )
  };
}

/**
 * Load one texture through Foundry's supported media loader.
 *
 * @param {object} descriptor - Frame-set asset descriptor.
 * @returns {Promise<object|null>} Loaded source texture or null.
 */
async function loadSourceTexture(
  descriptor
) {
  const texturePath =
    descriptor.texturePath;

  const foundryCanvas =
    globalThis.foundry?.canvas;

  const loader =
    foundryCanvas?.loadTexture;

  if (typeof loader !== "function") {
    throw new Error(
      `${MODULE_TITLE} | Foundry texture loader is unavailable. Expected foundry.canvas.loadTexture for Foundry v13 or later.`
    );
  }

  try {
    return await loader.call(
      foundryCanvas,
      texturePath
    );
  } catch (error) {
    reportDiagnostic({
      code:
        "asset.texture-load-failed",
      severity:
        "error",
      message:
        `Texture loading failed for ${texturePath}.`,
      context: {
        presetId:
          descriptor.presetId,
        typeId:
          descriptor.typeId,
        frameSetId:
          descriptor.frameSetId,
        texturePath
      },
      nextAction:
        "Check that the spritesheet path exists, the module asset is accessible, and Foundry can load image assets from this world.",
      error
    });

    return null;
  }
}

/**
 * Resolve the pixel dimensions of a loaded PIXI texture.
 *
 * @param {object} texture - Loaded source texture.
 * @returns {{width: number, height: number}} Whole-pixel dimensions.
 */
function getTextureDimensions(
  texture
) {
  const width =
    firstFinitePositiveNumber(
      texture?.orig?.width,
      texture?.frame?.width,
      texture?.source?.width,
      texture?.source?.pixelWidth,
      texture?.baseTexture?.realWidth,
      texture?.baseTexture?.width,
      texture?.width
    );

  const height =
    firstFinitePositiveNumber(
      texture?.orig?.height,
      texture?.frame?.height,
      texture?.source?.height,
      texture?.source?.pixelHeight,
      texture?.baseTexture?.realHeight,
      texture?.baseTexture?.height,
      texture?.height
    );

  if (
    width === null ||
    height === null
  ) {
    throw new Error(
      `${MODULE_TITLE} | Could not determine spritesheet dimensions.`
    );
  }

  const wholeWidth =
    Math.round(width);

  const wholeHeight =
    Math.round(height);

  if (
    wholeWidth <= 0 ||
    wholeHeight <= 0
  ) {
    throw new Error(
      `${MODULE_TITLE} | Spritesheet dimensions are invalid.`
    );
  }

  return {
    width:
      wholeWidth,
    height:
      wholeHeight
  };
}

/**
 * Validate that a source image can provide every requested source cell.
 *
 * @param {object} options - Sheet validation values.
 */
function validateSheetDimensions({
  texturePath,
  width,
  height,
  columns,
  rows,
  sourceFrames
}) {
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width <= 0 ||
    height <= 0
  ) {
    throw new Error(
      `${MODULE_TITLE} | Spritesheet dimensions must be positive whole pixels: ${texturePath}`
    );
  }

  if (
    width < columns ||
    height < rows
  ) {
    throw new Error(
      `${MODULE_TITLE} | Spritesheet is too small for a ${columns} × ${rows} grid: ${texturePath}`
    );
  }

  const availableCells =
    columns *
    rows;

  for (const sourceFrameIndex of sourceFrames) {
    if (
      sourceFrameIndex < 0 ||
      sourceFrameIndex >= availableCells
    ) {
      throw new Error(
        `${MODULE_TITLE} | Spritesheet contains ${availableCells} cells but source frame ${sourceFrameIndex} was requested: ${texturePath}`
      );
    }
  }
}

/**
 * Create a stable cache configuration key.
 *
 * @param {object} values - Spritesheet configuration.
 * @returns {string} Cache configuration key.
 */
function createFrameConfigurationKey({
  texturePath,
  columns,
  rows,
  sourceFrames,
  omitTransparentBorders,
  trimTopPixels
}) {
  return [
    texturePath,
    columns,
    rows,
    sourceFrames.join(","),
    omitTransparentBorders === true
      ? "trim-transparent"
      : "full-cells",
    `trim-top:${trimTopPixels ?? 0}`
  ].join("|");
}

/**
 * Normalise one populated frame index.
 *
 * @param {unknown} value - Candidate index.
 * @param {number} frameCount - Populated frame count.
 * @param {string} [contextLabel="frame index"] - Error context.
 * @returns {number} Valid frame index.
 */
function normaliseFrameIndex(
  value,
  frameCount,
  contextLabel = "frame index"
) {
  const numericValue =
    Number(value);

  if (
    !Number.isInteger(numericValue) ||
    numericValue < 0 ||
    numericValue >= frameCount
  ) {
    throw new RangeError(
      `${MODULE_TITLE} | ${contextLabel} must be an integer between 0 and ${frameCount - 1}.`
    );
  }

  return numericValue;
}

/**
 * Normalise one source-frame array.
 *
 * @param {object} options - Frame values.
 * @returns {number[]} Source frame indices.
 */
function normaliseSourceFrameArray({
  frames,
  fallbackFrameCount,
  sourceCellCount,
  contextLabel
}) {
  if (Array.isArray(frames)) {
    if (frames.length === 0) {
      throw new Error(
        `${MODULE_TITLE} | ${contextLabel} cannot be empty.`
      );
    }

    return frames.map((frameIndex, index) => {
      const numericFrameIndex =
        Number(frameIndex);

      if (
        !Number.isInteger(numericFrameIndex) ||
        numericFrameIndex < 0 ||
        numericFrameIndex >= sourceCellCount
      ) {
        throw new Error(
          `${MODULE_TITLE} | ${contextLabel}[${index}] must be an integer between 0 and ${sourceCellCount - 1}.`
        );
      }

      return numericFrameIndex;
    });
  }

  const frameCount =
    normalisePositiveInteger(
      fallbackFrameCount,
      `${contextLabel}.frameCount`
    );

  if (frameCount > sourceCellCount) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} requests ${frameCount} frames from a ${sourceCellCount}-cell sheet.`
    );
  }

  return Array.from(
    { length: frameCount },
    (_, index) => index
  );
}

/**
 * Normalise a required non-empty identifier.
 *
 * @param {unknown} value - Candidate identifier.
 * @param {string} contextLabel - Error context.
 * @returns {string} Trimmed identifier.
 */
function normaliseRequiredIdentifier(
  value,
  contextLabel
) {
  if (typeof value !== "string") {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel} must be a string.`
    );
  }

  const trimmedValue =
    value.trim();

  if (trimmedValue.length === 0) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} cannot be empty.`
    );
  }

  return trimmedValue;
}

/**
 * Normalise an optional identifier.
 *
 * @param {unknown} value - Candidate identifier.
 * @returns {string|null} Trimmed identifier or null.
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

/**
 * Normalise a positive integer.
 *
 * @param {unknown} value - Candidate integer.
 * @param {string} contextLabel - Error context.
 * @returns {number} Positive integer.
 */
function normalisePositiveInteger(
  value,
  contextLabel
) {
  const numericValue =
    Number(value);

  if (
    !Number.isInteger(numericValue) ||
    numericValue <= 0
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} must be a positive integer.`
    );
  }

  return numericValue;
}

/**
 * Normalise a non-negative integer.
 *
 * @param {unknown} value - Candidate integer.
 * @param {string} contextLabel - Error context.
 * @returns {number} Non-negative integer.
 */
function normaliseNonNegativeInteger(
  value,
  contextLabel
) {
  const numericValue =
    Number(value);

  if (
    !Number.isInteger(numericValue) ||
    numericValue < 0
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} must be a non-negative integer.`
    );
  }

  return numericValue;
}

/**
 * Normalise a positive finite number.
 *
 * @param {unknown} value - Candidate number.
 * @param {string} contextLabel - Error context.
 * @returns {number} Positive finite number.
 */
function normalisePositiveFiniteNumber(
  value,
  contextLabel
) {
  const numericValue =
    Number(value);

  if (
    !Number.isFinite(numericValue) ||
    numericValue <= 0
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} must be a positive finite number.`
    );
  }

  return numericValue;
}

/**
 * Return the first finite positive numeric value.
 *
 * @param {...unknown} values - Candidate values in priority order.
 * @returns {number|null} First valid value or null.
 */
function firstFinitePositiveNumber(
  ...values
) {
  for (const value of values) {
    const numericValue =
      Number(value);

    if (
      Number.isFinite(numericValue) &&
      numericValue > 0
    ) {
      return numericValue;
    }
  }

  return null;
}

function finiteNumberOrZero(
  value
) {
  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  )
    ? Math.round(
        numericValue
      )
    : 0;
}

function getWholePositiveNumber(
  value
) {
  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  ) &&
    numericValue > 0
    ? Math.round(
        numericValue
      )
    : null;
}

/**
 * Return the initialised runtime or throw a clear development error.
 *
 * @returns {object} Ambient Critters runtime.
 */
function requireRuntime() {
  return requireAmbientCrittersRuntime();
}


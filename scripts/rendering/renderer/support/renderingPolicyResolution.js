// scripts/rendering/renderer/support/renderingPolicyResolution.js

/**
 * Purpose
 *
 * This module resolves renderer-only placement policy for one local population.
 * Render layer, z-index/depth, and level/elevation are deliberately separate
 * concepts. This helper returns a plain policy object that can be stamped onto
 * population and critter state without creating PIXI containers or probing
 * Foundry canvas objects.
 */

import {
  CRITTER_RENDER_OVERRIDE_MODES,
  DEFAULT_CRITTER_RENDER_DEPTH_BAND,
  DEFAULT_CRITTER_RENDER_DEPTH_OFFSET,
  DEFAULT_CRITTER_RENDER_LAYER_MODE,
  DEFAULT_CRITTER_RENDER_Z_INDEX
} from "../../../module/moduleConstants.js";

import {
  normaliseRendererRenderDepthBand,
  normaliseRendererRenderLayerMode,
  normaliseRendererZIndex
} from "./rendererValidation.js";

/**
 * Resolve the render policy for a population.
 *
 * Resolution order:
 *
 * module defaults -> CritterType defaultRendering -> preset.rendering ->
 * explicit Scene override.
 *
 * @param {object} options - Render policy values.
 * @param {object|null} [options.runtime=null] - Runtime owner.
 * @param {object|null} [options.preset=null] - Active preset.
 * @param {object|null} [options.critterType=null] - Active CritterType.
 * @param {object|null} [options.environment=null] - Population environment.
 * @param {object|null} [options.sceneConfiguration=null] - Scene config.
 * @returns {Readonly<object>} Plain render policy.
 */
export function resolveRenderingPolicy({
  runtime = null,
  preset = null,
  critterType = null,
  environment = null,
  sceneConfiguration = null
} = {}) {
  const selectedSceneConfiguration =
    resolveSceneConfigurationCandidate({
      runtime,
      environment,
      sceneConfiguration
    });

  const typeRendering =
    resolveRenderingBlock(
      critterType?.configuration?.defaultRendering ??
      critterType?.defaultRendering ??
      critterType?.configuration?.rendering ??
      null
    );

  const presetRendering =
    resolveRenderingBlock(
      preset?.rendering ??
      null
    );

  const sceneOverrideMode =
    selectedSceneConfiguration?.renderOverrideMode ??
    CRITTER_RENDER_OVERRIDE_MODES.PRESET;

  let policy =
    createDefaultRenderPolicy();

  policy =
    mergeRenderPolicy(
      policy,
      typeRendering,
      "type"
    );

  policy =
    mergeRenderPolicy(
      policy,
      presetRendering,
      "preset"
    );

  if (
    sceneOverrideMode ===
      CRITTER_RENDER_OVERRIDE_MODES.SCENE
  ) {
    policy =
      mergeRenderPolicy(
        policy,
        createSceneRenderOverrideBlock(
          selectedSceneConfiguration
        ),
        "scene"
      );
  }

  const finalPolicy =
    Object.freeze({
      layerMode:
        normaliseRendererRenderLayerMode(
          policy.layerMode,
          DEFAULT_CRITTER_RENDER_LAYER_MODE
        ),

      renderLayerMode:
        normaliseRendererRenderLayerMode(
          policy.layerMode,
          DEFAULT_CRITTER_RENDER_LAYER_MODE
        ),

      depthBand:
        normaliseRendererRenderDepthBand(
          policy.depthBand,
          DEFAULT_CRITTER_RENDER_DEPTH_BAND
        ),

      renderDepthBand:
        normaliseRendererRenderDepthBand(
          policy.depthBand,
          DEFAULT_CRITTER_RENDER_DEPTH_BAND
        ),

      zIndex:
        normaliseRendererZIndex(
          policy.zIndex,
          DEFAULT_CRITTER_RENDER_Z_INDEX
        ),

      baseZIndex:
        normaliseRendererZIndex(
          policy.zIndex,
          DEFAULT_CRITTER_RENDER_Z_INDEX
        ),

      depthOffset:
        normaliseRendererZIndex(
          policy.depthOffset,
          DEFAULT_CRITTER_RENDER_DEPTH_OFFSET
        ),

      renderOverrideMode:
        sceneOverrideMode,

      source:
        policy.source
    });

  return finalPolicy;
}

/**
 * Resolve a Scene configuration object from common runtime/environment shapes.
 *
 * @param {object} options - Candidate owners.
 * @returns {object|null} Scene configuration or null.
 */
function resolveSceneConfigurationCandidate({
  runtime = null,
  environment = null,
  sceneConfiguration = null
}) {
  return firstPlainObject(
    sceneConfiguration,
    environment?.sceneConfiguration,
    environment?.configuration,
    environment?.selection?.configuration,
    runtime?.sceneConfiguration,
    runtime?.activeSceneConfiguration,
    runtime?.selection?.configuration,
    runtime?.activeSelection?.configuration,
    runtime?.sceneSelection?.configuration,
    runtime?.activeSceneSelection?.configuration
  );
}

/**
 * Create the module default render policy.
 *
 * @returns {object} Mutable render policy.
 */
function createDefaultRenderPolicy() {
  return {
    layerMode:
      DEFAULT_CRITTER_RENDER_LAYER_MODE,
    depthBand:
      DEFAULT_CRITTER_RENDER_DEPTH_BAND,
    zIndex:
      DEFAULT_CRITTER_RENDER_Z_INDEX,
    depthOffset:
      DEFAULT_CRITTER_RENDER_DEPTH_OFFSET,
    source:
      "module"
  };
}

/**
 * Convert one rendering block into a plain object.
 *
 * @param {unknown} value - Candidate rendering block.
 * @returns {object|null} Rendering block or null.
 */
function resolveRenderingBlock(
  value
) {
  if (
    !value ||
    typeof value !==
      "object" ||
    Array.isArray(
      value
    )
  ) {
    return null;
  }

  return value;
}

/**
 * Merge an optional rendering block over a policy.
 *
 * @param {object} policy - Existing policy.
 * @param {object|null} rendering - Optional override block.
 * @param {string} source - Source label.
 * @returns {object} Merged policy.
 */
function mergeRenderPolicy(
  policy,
  rendering,
  source
) {
  if (!rendering) {
    return policy;
  }

  const merged =
    {
      ...policy
    };

  if (
    rendering.layerMode !==
      undefined
  ) {
    merged.layerMode =
      rendering.layerMode;
    merged.source =
      source;
  }

  if (
    rendering.depthBand !==
      undefined
  ) {
    merged.depthBand =
      rendering.depthBand;
    merged.source =
      source;
  }

  if (
    rendering.zIndex !==
      undefined
  ) {
    merged.zIndex =
      rendering.zIndex;
    merged.source =
      source;
  }

  if (
    rendering.depthOffset !==
      undefined
  ) {
    merged.depthOffset =
      rendering.depthOffset;
    merged.source =
      source;
  }

  return merged;
}

/**
 * Build a render override block from Scene Configuration.
 *
 * @param {object|null} configuration - Scene configuration.
 * @returns {object|null} Scene rendering override block.
 */
function createSceneRenderOverrideBlock(
  configuration
) {
  if (!configuration) {
    return null;
  }

  return {
    layerMode:
      configuration.renderLayerMode,
    depthBand:
      configuration.renderDepthBand,
    zIndex:
      configuration.renderZIndex,
    depthOffset:
      configuration.renderDepthOffset
  };
}

/**
 * Return the first plain object from a list.
 *
 * @param {...unknown} values - Candidate values.
 * @returns {object|null} First plain object or null.
 */
function firstPlainObject(
  ...values
) {
  for (const value of values) {
    if (
      value &&
      typeof value ===
        "object" &&
      !Array.isArray(
        value
      )
    ) {
      return value;
    }
  }

  return null;
}

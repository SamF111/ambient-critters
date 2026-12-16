// scripts/rendering/renderer/layers/RenderLayerService.js

import {
  firstObjectCandidate,
  isPlainObjectCandidate,
  resolvePopulationEnvironmentReference,
  resolvePopulationServicesReference
} from "../../../runtime/runtimeReferences.js";

import {
  DEFAULT_CRITTER_RENDER_DEPTH_BAND,
  DEFAULT_CRITTER_RENDER_LAYER_MODE,
  DEFAULT_CRITTER_RENDER_Z_INDEX
} from "../../../module/moduleConstants.js";

import {
  normaliseRendererRenderDepthBand,
  normaliseRendererRenderLayerMode,
  normaliseRendererZIndex
} from "../support/rendererValidation.js";

import {
  createCritterContainer,
  getCritterContainerForLayerMode
} from "./critterContainerLifecycle.js";

/**
 * Purpose
 *
 * RenderLayerService is the renderer capability for population render policy,
 * depth, and layer diagnostics. It gives sprite-application code one stable
 * object to consult for render placement instead of passing render-depth values
 * through movement, trail, or critter behaviour layers.
 */

/**
 * Capability wrapper for render-layer policy.
 */
export class RenderLayerService {
  /**
   * @param {object} [options={}] - Service options.
   * @param {object|null} [options.population=null] - Owning population.
   * @param {object|null} [options.environment=null] - Population environment.
   * @param {object|string|null} [options.renderPolicy=null] - Render policy.
   */
  constructor(
    options = {}
  ) {
    const safeOptions =
      isPlainObjectCandidate(
        options
      )
        ? options
        : {};

    this.population =
      safeOptions.population ??
      null;

    this.runtime =
      safeOptions.runtime ??
      safeOptions.population?.runtime ??
      null;

    this.environment =
      resolvePopulationEnvironmentReference(
        safeOptions
      );

    this.renderPolicy =
      safeOptions.renderPolicy ??
      this.environment?.renderPolicy ??
      null;

    Object.seal(
      this
    );
  }

  /**
   * Attach a replacement environment.
   *
   * @param {object|null} environment - Population environment.
   * @returns {object|null} Attached environment.
   */
  setEnvironment(
    environment
  ) {
    this.environment =
      environment ??
      null;

    if (
      this.renderPolicy ===
        null
    ) {
      this.renderPolicy =
        this.environment?.renderPolicy ??
        null;
    }

    return this.environment;
  }

  /**
   * Return the active render policy.
   *
   * @returns {object|string|null} Render policy.
   */
  getRenderPolicy() {
    return (
      this.renderPolicy ??
      this.population?.renderPolicy ??
      this.environment?.renderPolicy ??
      null
    );
  }

  /**
   * Resolve the render layer mode.
   *
   * @param {object|null} [critter=null] - Critter state.
   * @returns {string} Render layer mode.
   */
  resolveLayerMode(
    critter = null
  ) {
    const renderPolicy =
      this.getRenderPolicy();

    return normaliseRendererRenderLayerMode(
      critter?.renderLayerMode ??
      critter?.layerMode ??
      renderPolicy?.layerMode ??
      renderPolicy?.renderLayerMode ??
      DEFAULT_CRITTER_RENDER_LAYER_MODE
    );
  }

  /**
   * Resolve the render depth band.
   *
   * @param {object|null} [critter=null] - Critter state.
   * @returns {string} Render depth band.
   */
  resolveDepthBand(
    critter = null
  ) {
    const renderPolicy =
      this.getRenderPolicy();

    return normaliseRendererRenderDepthBand(
      critter?.renderDepthBand ??
      critter?.depthBand ??
      renderPolicy?.depthBand ??
      renderPolicy?.renderDepthBand ??
      DEFAULT_CRITTER_RENDER_DEPTH_BAND
    );
  }

  /**
   * Resolve the depth for one critter.
   *
   * @param {object|null} [critter=null] - Critter state.
   * @param {number} [fallback=0] - Fallback depth.
   * @returns {number} Finite render depth.
   */
  resolveDepth(
    critter = null,
    fallback = DEFAULT_CRITTER_RENDER_Z_INDEX
  ) {
    const renderPolicy =
      this.getRenderPolicy();

    const baseDepth =
      normaliseRendererZIndex(
        critter?.renderDepth ??
        critter?.zIndex ??
        renderPolicy?.depth ??
        renderPolicy?.zIndex ??
        renderPolicy?.baseZIndex ??
        fallback
      );

    const depthOffset =
      normaliseRendererZIndex(
        critter?.renderDepthOffset ??
        critter?.depthOffset ??
        renderPolicy?.depthOffset ??
        0,
        0
      );

    return baseDepth +
      depthOffset;
  }

  /**
   * Resolve the active container for a render layer without creating one.
   *
   * @param {object|null} [runtime=null] - Runtime owner.
   * @param {string|null} [layerMode=null] - Render-layer mode.
   * @returns {object|null} Container or null.
   */
  resolveContainerForLayerMode(
    runtime = null,
    layerMode = null
  ) {
    const owner =
      runtime ??
      this.runtime ??
      this.population?.runtime ??
      null;

    if (!owner) {
      return null;
    }

    return getCritterContainerForLayerMode(
      owner,
      layerMode ??
      this.resolveLayerMode()
    );
  }

  /**
   * Ensure a module-owned container exists for the active render layer.
   *
   * @param {object|null} [runtime=null] - Runtime owner.
   * @param {string|null} [layerMode=null] - Render-layer mode.
   * @returns {object|null} Container or null.
   */
  ensureContainerForLayerMode(
    runtime = null,
    layerMode = null
  ) {
    const owner =
      runtime ??
      this.runtime ??
      this.population?.runtime ??
      null;

    if (!owner) {
      return null;
    }

    return createCritterContainer(
      owner,
      {
        layerMode:
          layerMode ??
          this.resolveLayerMode(),
        renderPolicy:
          this.getRenderPolicy()
      }
    );
  }

  /**
   * Apply parent/container sorting policy after z-index changes.
   *
   * @param {object|null} [container=null] - PIXI container.
   * @returns {boolean} True when sorting state was touched.
   */
  applyContainerSortingPolicy(
    container = null
  ) {
    const target =
      container ??
      this.resolveContainerForLayerMode();

    if (!target) {
      return false;
    }

    if (
      "sortableChildren" in
      target
    ) {
      target.sortableChildren =
        true;
    }

    if (
      "sortDirty" in
      target
    ) {
      target.sortDirty =
        true;
    }

    if (
      target.parent &&
      "sortableChildren" in
        target.parent
    ) {
      target.parent.sortableChildren =
        true;
    }

    if (
      target.parent &&
      "sortDirty" in
        target.parent
    ) {
      target.parent.sortDirty =
        true;
    }

    return true;
  }

  /**
   * Apply render depth to a PIXI-like sprite when possible.
   *
   * @param {object|null} sprite - PIXI display object.
   * @param {object|null} [critter=null] - Critter state.
   * @returns {boolean} True when depth was applied.
   */
  applySpriteDepth(
    sprite,
    critter = null
  ) {
    if (
      !sprite ||
      typeof sprite !==
        "object"
    ) {
      return false;
    }

    sprite.zIndex =
      this.resolveDepth(
        critter,
        sprite.zIndex
      );

    this.applyContainerSortingPolicy(
      sprite.parent ??
      null
    );

    return true;
  }

  /**
   * Return service diagnostics.
   *
   * @returns {Readonly<object>} Diagnostic snapshot.
   */
  getDiagnostics() {
    return this.createRenderLayerDiagnostics();
  }

  /**
   * Create render-layer diagnostics.
   *
   * @returns {Readonly<object>} Diagnostic snapshot.
   */
  createRenderLayerDiagnostics() {
    const renderPolicy =
      this.getRenderPolicy();

    const layerMode =
      this.resolveLayerMode();

    const container =
      this.resolveContainerForLayerMode(
        null,
        layerMode
      );

    return Object.freeze({
      hasRenderPolicy:
        renderPolicy !==
          null,
      renderPolicy,
      layerMode,
      depthBand:
        this.resolveDepthBand(),
      defaultDepth:
        this.resolveDepth(
          null,
          0
        ),
      hasContainer:
        container !==
          null,
      containerName:
        container?.name ??
        container?.label ??
        null
    });
  }
}

/**
 * Resolve a render-layer service from runtime, population, services, or direct
 * capability objects.
 *
 * @param {...unknown} candidates - Candidate service owners.
 * @returns {object|null} Render-layer service or null.
 */
export function resolveRenderLayerService(
  ...candidates
) {
  for (
    const candidate of
    candidates
  ) {
    const service =
      normaliseRenderLayerServiceCandidate(
        candidate
      );

    if (service) {
      return service;
    }
  }

  return null;
}

/**
 * Convert one candidate into a render-layer service when possible.
 *
 * @param {unknown} candidate - Candidate service or owner.
 * @returns {object|null} Render-layer service or null.
 */
function normaliseRenderLayerServiceCandidate(
  candidate
) {
  if (
    isRenderLayerServiceCandidate(
      candidate
    )
  ) {
    return candidate;
  }

  if (
    !isPlainObjectCandidate(
      candidate
    )
  ) {
    return null;
  }

  const services =
    resolvePopulationServicesReference(
      candidate
    );

  return firstObjectCandidate(
    isRenderLayerServiceCandidate(
      candidate.renderLayer
    )
      ? candidate.renderLayer
      : null,
    isRenderLayerServiceCandidate(
      candidate.renderLayerService
    )
      ? candidate.renderLayerService
      : null,
    isRenderLayerServiceCandidate(
      services?.renderLayer
    )
      ? services.renderLayer
      : null
  );
}

/**
 * Determine whether a value exposes the render-layer service surface.
 *
 * @param {unknown} candidate - Candidate service.
 * @returns {boolean} True when candidate can apply render-layer policy.
 */
function isRenderLayerServiceCandidate(
  candidate
) {
  return Boolean(
    isPlainObjectCandidate(
      candidate
    ) &&
      (
        typeof candidate.applySpriteDepth ===
          "function" ||
        typeof candidate.resolveDepth ===
          "function" ||
        typeof candidate.getRenderPolicy ===
          "function"
      )
  );
}

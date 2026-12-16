// scripts/runtime/frame/AmbientCrittersFrame.js

import {
  isPlainObjectCandidate,
  resolvePopulationEnvironmentReference,
  resolvePopulationServicesReference
} from "../runtimeReferences.js";

import {
  DEFAULT_FALLBACK_ACTIVE_ELEVATION_BAND
} from "../../module/moduleConstants.js";

const normalisedFrameTokenMovementContexts =
  new WeakSet();

const normalisedFrameEcologyNodeCollections =
  new WeakSet();

const normalisedFrameLightSourceCollections =
  new WeakSet();

const normalisedFrameLevelDescriptors =
  new WeakSet();

const normalisedFrameElevationBands =
  new WeakSet();

/**
 * Purpose
 *
 * AmbientCrittersFrame owns the per-update facts shared by animation, warm-up,
 * and critter behaviour: elapsed time, current time, render flags, loaded
 * frames, Scene rectangle, light source candidates, and token movement. It
 * exists so those values travel as one stable capability object instead of
 * being threaded through unrelated function arguments. It does not own wall
 * geometry, source walls, trails, squashing policy, population identity, or
 * PIXI sprite application.
 */

/**
 * Immutable per-update context for one animation or warm-up step.
 */
export class AmbientCrittersFrame {
  /**
   * @param {object} [options={}] - Frame values.
   * @param {object|null} [options.runtime=null] - Runtime owner.
   * @param {object|null} [options.population=null] - Active population.
   * @param {object|null} [options.environment=null] - Population environment.
   * @param {object|null} [options.services=null] - Population services.
   * @param {object|null} [options.preset=null] - Active preset.
   * @param {object[]|null} [options.frames=null] - Loaded frame textures.
   * @param {object|null} [options.sceneRect=null] - Scene rectangle.
   * @param {number} [options.deltaMS=0] - Elapsed milliseconds.
   * @param {number|null} [options.currentTime=null] - Current timestamp.
   * @param {object|null} [options.tokenMovementContext=null]
   *   Token movement snapshot.
   * @param {readonly object[]|null} [options.ecologyNodes=null]
   *   Generic invisible ecology node snapshots.
   * @param {readonly object[]|null} [options.lightSources=null]
   *   Generic Scene light source candidates.
   * @param {object|null} [options.perception=null]
   *   Optional generic perception query owner.
   * @param {boolean} [options.warmup=false] - True for warm-up simulation.
   * @param {boolean} [options.render=true] - True when render work may run.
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

    this.runtime =
      safeOptions.runtime ?? null;

    this.population =
      safeOptions.population ?? null;

    this.environment =
      resolvePopulationEnvironmentReference(
        safeOptions.environment,
        this.population
      );

    this.services =
      resolvePopulationServicesReference(
        safeOptions.services,
        this.population,
        {
          services:
            this.runtime?.services ?? null
        }
      );

    this.preset =
      safeOptions.preset ?? null;

    this.frames =
      Array.isArray(
        safeOptions.frames
      )
        ? safeOptions.frames
        : null;

    this.sceneRect =
      safeOptions.sceneRect ??
      this.environment?.sceneRect ??
      this.environment?.bounds ??
      null;

    this.deltaMS =
      normaliseNonNegativeNumber(
        safeOptions.deltaMS,
        0
      );

    this.deltaSeconds =
      this.deltaMS / 1000;

    this.currentTime =
      normaliseCurrentTime(
        safeOptions.currentTime
      );

    this.tokenMovementContext =
      normaliseFrameTokenMovementContext(
        safeOptions.tokenMovementContext,
        this.currentTime
      );

    this.unfilteredTokenMovementContext =
      normaliseFrameTokenMovementContext(
        safeOptions.unfilteredTokenMovementContext ??
        safeOptions.tokenMovementContext,
        this.currentTime
      );

    this.populationVisibleByLevel =
      safeOptions.populationVisibleByLevel ??
      safeOptions.population?.visibleByLevel ??
      true;

    this.simulationForeground =
      safeOptions.simulationForeground ??
      safeOptions.population?.simulationForeground ??
      true;

    this.simulationSuppressionReason =
      normaliseOptionalFrameIdentifier(
        safeOptions.simulationSuppressionReason ??
        safeOptions.population?.simulationSuppressionReason
      );

    this.levelVisibilityRelation =
      normaliseOptionalFrameIdentifier(
        safeOptions.levelVisibilityRelation ??
        safeOptions.population?.levelVisibilityRelation
      ) ??
      "unrestricted";

    this.timeSensitivityEnabled =
      safeOptions.timeSensitivityEnabled ??
      safeOptions.population?.timeSensitivityEnabled ??
      false;

    this.timeSensitivitySource =
      normaliseOptionalFrameIdentifier(
        safeOptions.timeSensitivitySource ??
        safeOptions.population?.timeSensitivitySource
      );

    this.timeSensitivityHour24 =
      normaliseNullableNonNegativeNumber(
        safeOptions.timeSensitivityHour24 ??
        safeOptions.population?.timeSensitivityHour24
      );

    this.activityMultiplier =
      normaliseMultiplier(
        safeOptions.activityMultiplier ??
          safeOptions.population?.activityMultiplier,
        1
      );

    this.activeCritterCap =
      normaliseNonNegativeInteger(
        safeOptions.activeCritterCap ??
          safeOptions.population?.activeCritterCap,
        0
      );

    this.timeSensitivitySuppressed =
      safeOptions.timeSensitivitySuppressed ??
      safeOptions.population?.timeSensitivitySuppressed ??
      false;

    this.timeSensitivityInactiveBehavior =
      normaliseOptionalFrameIdentifier(
        safeOptions.timeSensitivityInactiveBehavior ??
        safeOptions.population?.timeSensitivityInactiveBehavior
      ) ??
      "suppress";

    this.timeSensitivityInactiveFadeOutDurationMs =
      normaliseNonNegativeNumber(
        safeOptions.timeSensitivityInactiveFadeOutDurationMs ??
          safeOptions.population?.timeSensitivityInactiveFadeOutDurationMs,
        0
      );

    this.ecologyNodes =
      normaliseFrameEcologyNodes(
        safeOptions.ecologyNodes ??
        this.runtime?.ecology?.nodes ??
        this.runtime?.ecologyNodes ??
        this.runtime?.resourceNodes ??
        this.environment?.ecologyNodes ??
        (typeof this.environment?.getEcologyNodes === "function"
          ? this.environment.getEcologyNodes()
          : null)
      );

    this.lightSources =
      shouldReuseNormalisedFrameLightSources(
        safeOptions
      )
        ? safeOptions.lightSources
        : resolveFrameLightSources({
            safeOptions,
            runtime:
              this.runtime,
            population:
              this.population,
            environment:
              this.environment
          });

    this.perception =
      safeOptions.perception ??
      null;

    this.warmup =
      safeOptions.warmup === true;

    this.render =
      safeOptions.render !== false;

    this.animateSprites =
      safeOptions.animateSprites ??
      this.render;

    const levelContext =
      resolveFrameLevelContext({
        runtime:
          this.runtime,
        population:
          this.population,
        environment:
          this.environment,
        populationLevel:
          safeOptions.populationLevel,
        activeViewedLevel:
          safeOptions.activeViewedLevel,
        activeElevationBand:
          safeOptions.activeElevationBand,
        levelRevision:
          safeOptions.levelRevision
      });

    this.populationLevel =
      levelContext.populationLevel;

    this.levelProvider =
      levelContext.populationLevel.provider;

    this.activeViewedLevel =
      levelContext.activeViewedLevel;

    this.activeElevationBand =
      levelContext.activeElevationBand;

    this.levelRevision =
      levelContext.levelRevision;

    Object.freeze(
      this
    );
  }

  /**
   * Create a sibling frame with replacement values.
   *
   * @param {object} [overrides={}] - Replacement values.
   * @returns {AmbientCrittersFrame} Updated immutable frame.
   */
  with(
    overrides = {}
  ) {
    const safeOverrides =
      isPlainObjectCandidate(
        overrides
      )
        ? overrides
        : {};

    const reuseNormalisedLightSources =
      Object.prototype.hasOwnProperty.call(
        safeOverrides,
        "reuseNormalisedLightSources"
      )
        ? safeOverrides.reuseNormalisedLightSources ===
          true
        : !doesFrameOverrideLightSourceOwners(
            safeOverrides
          );

    return new AmbientCrittersFrame({
      runtime:
        this.runtime,

      population:
        this.population,

      environment:
        this.environment,

      services:
        this.services,

      preset:
        this.preset,

      frames:
        this.frames,

      sceneRect:
        this.sceneRect,

      deltaMS:
        this.deltaMS,

      currentTime:
        this.currentTime,

      tokenMovementContext:
        this.tokenMovementContext,

      unfilteredTokenMovementContext:
        this.unfilteredTokenMovementContext,

      populationVisibleByLevel:
        this.populationVisibleByLevel,

      simulationForeground:
        this.simulationForeground,

      simulationSuppressionReason:
        this.simulationSuppressionReason,

      levelVisibilityRelation:
        this.levelVisibilityRelation,

      timeSensitivityEnabled:
        this.timeSensitivityEnabled,

      timeSensitivitySource:
        this.timeSensitivitySource,

      timeSensitivityHour24:
        this.timeSensitivityHour24,

      activityMultiplier:
        this.activityMultiplier,

      activeCritterCap:
        this.activeCritterCap,

      timeSensitivitySuppressed:
        this.timeSensitivitySuppressed,

      timeSensitivityInactiveBehavior:
        this.timeSensitivityInactiveBehavior,

      timeSensitivityInactiveFadeOutDurationMs:
        this.timeSensitivityInactiveFadeOutDurationMs,

      ecologyNodes:
        this.ecologyNodes,

      lightSources:
        this.lightSources,

      perception:
        this.perception,

      warmup:
        this.warmup,

      render:
        this.render,

      animateSprites:
        this.animateSprites,

      populationLevel:
        this.populationLevel,

      activeViewedLevel:
        this.activeViewedLevel,

      activeElevationBand:
        this.activeElevationBand,

      levelRevision:
        this.levelRevision,

      reuseNormalisedLightSources,

      ...safeOverrides
    });
  }

  /**
   * Create a sibling frame with a replacement elapsed time.
   *
   * @param {number} deltaMS - Replacement elapsed milliseconds.
   * @returns {AmbientCrittersFrame} Updated immutable frame.
   */
  withDeltaMS(
    deltaMS
  ) {
    return this.with({
      deltaMS
    });
  }

  /**
   * Create one immutable frame scoped to a specific CritterPopulation.
   *
   * Population-owned environment, services, preset, token movement, level,
   * and scheduling facts are resolved once here and can then be reused by all
   * critters updated during the same fixed step.
   *
   * @param {object|null} population - Population owner.
   * @param {object} [overrides={}] - Additional frame overrides.
   * @returns {AmbientCrittersFrame} Population-scoped frame.
   */
  forPopulation(
    population,
    overrides = {}
  ) {
    const safeOverrides =
      isPlainObjectCandidate(
        overrides
      )
        ? overrides
        : {};

    if (
      !population ||
      typeof population !==
        "object"
    ) {
      return this.with(
        safeOverrides
      );
    }

    const populationLightSources =
      safeOverrides.lightSources ??
      population.lightSources ??
      population.lights ??
      population.environment?.lightSources ??
      population.environment?.lights ??
      this.lightSources;

    const reuseNormalisedLightSources =
      !Object.prototype.hasOwnProperty.call(
        safeOverrides,
        "lights"
      ) &&
      Array.isArray(
        populationLightSources
      ) &&
      normalisedFrameLightSourceCollections.has(
        populationLightSources
      );

    return this.with({
      population,

      environment:
        population.environment ??
        null,

      services:
        population.services ??
        null,

      preset:
        population.preset ??
        this.preset,

      tokenMovementContext:
        population.tokenMovementContext ??
        this.tokenMovementContext,

      lightSources:
        populationLightSources,

      reuseNormalisedLightSources,

      populationLevel:
        population.populationLevel ??
        population.level ??
        this.populationLevel,

      populationVisibleByLevel:
        population.visibleByLevel !==
          false,

      simulationForeground:
        population.simulationForeground !==
          false,

      simulationSuppressionReason:
        population.simulationSuppressionReason ??
        null,

      levelVisibilityRelation:
        population.levelVisibilityRelation ??
        "unrestricted",

      timeSensitivityEnabled:
        population.timeSensitivityEnabled ??
        false,

      timeSensitivitySource:
        population.timeSensitivitySource ??
        null,

      timeSensitivityHour24:
        population.timeSensitivityHour24 ??
        null,

      activityMultiplier:
        population.activityMultiplier ??
        1,

      activeCritterCap:
        population.activeCritterCap ??
        0,

      timeSensitivitySuppressed:
        population.timeSensitivitySuppressed ??
        false,

      timeSensitivityInactiveBehavior:
        population.timeSensitivityInactiveBehavior ??
        "suppress",

      timeSensitivityInactiveFadeOutDurationMs:
        population.timeSensitivityInactiveFadeOutDurationMs ??
        0,

      ...safeOverrides
    });
  }

  /**
   * Return compact frame diagnostics.
   *
   * @returns {Readonly<object>} Diagnostic snapshot.
   */
  getDiagnostics() {
    return Object.freeze({
      deltaMS:
        this.deltaMS,

      deltaSeconds:
        this.deltaSeconds,

      currentTime:
        this.currentTime,

      warmup:
        this.warmup,

      render:
        this.render,

      animateSprites:
        this.animateSprites,

      hasSceneRect:
        Boolean(
          this.sceneRect
        ),

      frameCount:
        Array.isArray(
          this.frames
        )
          ? this.frames.length
          : 0,

      tokenMovementSegmentCount:
        this.tokenMovementContext.segmentCount,

      unfilteredTokenMovementSegmentCount:
        this.unfilteredTokenMovementContext.segmentCount,

      populationVisibleByLevel:
        this.populationVisibleByLevel,

      simulationForeground:
        this.simulationForeground,

      simulationSuppressionReason:
        this.simulationSuppressionReason,

      levelVisibilityRelation:
        this.levelVisibilityRelation,

      timeSensitivityEnabled:
        this.timeSensitivityEnabled,

      timeSensitivitySource:
        this.timeSensitivitySource,

      timeSensitivityHour24:
        this.timeSensitivityHour24,

      activityMultiplier:
        this.activityMultiplier,

      activeCritterCap:
        this.activeCritterCap,

      timeSensitivitySuppressed:
        this.timeSensitivitySuppressed,

      timeSensitivityInactiveBehavior:
        this.timeSensitivityInactiveBehavior,

      timeSensitivityInactiveFadeOutDurationMs:
        this.timeSensitivityInactiveFadeOutDurationMs,

      ecologyNodeCount:
        this.ecologyNodes.length,

      lightSourceCount:
        this.lightSources.length,

      hasPerception:
        Boolean(
          this.perception
        ),

      levelProvider:
        this.levelProvider,

      populationLevelId:
        this.populationLevel.levelId,

      activeViewedLevelId:
        this.activeViewedLevel?.levelId ??
        null,

      levelRevision:
        this.levelRevision
    });
  }
}

/**
 * Resolve a frame object from direct values or context owners.
 *
 * @param {...unknown} candidates - Candidate frames or frame owners.
 * @returns {AmbientCrittersFrame|null} Frame object or null.
 */
export function resolveAmbientCrittersFrame(
  ...candidates
) {
  for (
    const candidate of
    candidates
  ) {
    const frame =
      normaliseAmbientCrittersFrameCandidate(
        candidate
      );

    if (frame) {
      return frame;
    }
  }

  return null;
}

/**
 * Create an empty token movement snapshot.
 *
 * @param {number|null} [currentTime=null] - Current timestamp.
 * @returns {Readonly<object>} Empty token movement context.
 */
export function createEmptyFrameTokenMovementContext(
  currentTime = null
) {
  const safeCurrentTime =
    normaliseCurrentTime(
      currentTime
    );

  return Object.freeze({
    movedAt:
      null,

    currentTime:
      safeCurrentTime,

    segmentCount:
      0,

    tokenCount:
      0,

    movingTokenIds:
      Object.freeze(
        []
      ),

    movingTokenNames:
      Object.freeze(
        []
      ),

    segments:
      Object.freeze(
        []
      ),

    tokens:
      Object.freeze(
        []
      )
  });
}

/**
 * Convert one candidate into a frame object when possible.
 *
 * @param {unknown} candidate - Candidate frame or owner.
 * @returns {AmbientCrittersFrame|null} Frame object or null.
 */
function normaliseAmbientCrittersFrameCandidate(
  candidate
) {
  if (
    candidate instanceof
      AmbientCrittersFrame
  ) {
    return candidate;
  }

  if (
    isPlainObjectCandidate(
      candidate?.frame
    )
  ) {
    return candidate.frame instanceof
      AmbientCrittersFrame
      ? candidate.frame
      : new AmbientCrittersFrame(
          candidate.frame
        );
  }

  if (
    isPlainObjectCandidate(
      candidate
    ) &&
    (
      Object.prototype.hasOwnProperty.call(
        candidate,
        "deltaMS"
      ) ||
      Object.prototype.hasOwnProperty.call(
        candidate,
        "currentTime"
      ) ||
      Object.prototype.hasOwnProperty.call(
        candidate,
        "tokenMovementContext"
      )
    )
  ) {
    return new AmbientCrittersFrame(
      candidate
    );
  }

  return null;
}


/**
 * Resolve immutable level facts for one frame.
 *
 * @param {object} options - Level context candidates.
 * @returns {Readonly<object>} Frame level context.
 */
function resolveFrameLevelContext(
  options
) {
  const runtimeLevelState =
    options.runtime?.levelAwareness ??
    null;

  const populationLevel =
    normaliseLevelDescriptor(
      options.populationLevel ??
      options.population?.level ??
      options.population?.populationLevel ??
      options.environment?.populationLevel ??
      runtimeLevelState?.populationLevel ??
      runtimeLevelState
    );

  const activeViewedLevel =
    options.activeViewedLevel === null
      ? null
      : normaliseOptionalLevelDescriptor(
          options.activeViewedLevel ??
          runtimeLevelState?.activeViewedLevel ??
          null
        );

  const activeElevationBand =
    resolveActiveFrameElevationBand({
      activeViewedLevel,
      populationLevel,
      explicitBand:
        options.activeElevationBand ??
        runtimeLevelState?.activeElevationBand
    });

  return Object.freeze({
    populationLevel,
    activeViewedLevel,
    activeElevationBand,
    levelRevision:
      normaliseNullableNonNegativeNumber(
        options.levelRevision ??
        runtimeLevelState?.revision ??
        null
      )
  });
}

function resolveActiveFrameElevationBand({
  activeViewedLevel,
  populationLevel,
  explicitBand = null
}) {
  if (activeViewedLevel?.elevationBand) {
    return normaliseElevationBand(
      activeViewedLevel.elevationBand
    );
  }

  if (explicitBand) {
    return normaliseElevationBand(
      explicitBand
    );
  }

  const provider =
    normaliseIdentifier(
      populationLevel?.provider ??
      populationLevel?.levelProvider,
      "base"
    );

  if (provider === "base") {
    return normaliseElevationBand(
      populationLevel?.elevationBand
    );
  }

  if (populationLevel?.elevationBand) {
    return normaliseElevationBand(
      populationLevel.elevationBand
    );
  }

  return normaliseElevationBand(
    DEFAULT_FALLBACK_ACTIVE_ELEVATION_BAND
  );
}

/**
 * @param {unknown} value - Candidate level descriptor.
 * @returns {Readonly<object>|null} Level descriptor or null.
 */
function normaliseOptionalLevelDescriptor(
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

  return normaliseLevelDescriptor(
    value
  );
}

/**
 * @param {unknown} value - Candidate level descriptor.
 * @returns {Readonly<object>} Safe level descriptor.
 */
function normaliseLevelDescriptor(
  value
) {
  if (
    value &&
    typeof value ===
      "object" &&
    normalisedFrameLevelDescriptors.has(
      value
    )
  ) {
    return value;
  }

  const candidate =
    value &&
    typeof value ===
      "object" &&
    !Array.isArray(
      value
    )
      ? value
      : {};

  const provider =
    normaliseIdentifier(
      candidate.provider ??
      candidate.levelProvider,
      "base"
    );

  const descriptor = Object.freeze({
    provider,
    levelProvider:
      provider,
    levelId:
      normaliseIdentifier(
        candidate.levelId ??
        candidate.id,
        "base"
      ),
    levelLabel:
      normaliseIdentifier(
        candidate.levelLabel ??
        candidate.label ??
        candidate.name,
        "Base Level"
      ),
    elevationBand:
      normaliseElevationBand(
        candidate.elevationBand
      )
  });

  normalisedFrameLevelDescriptors.add(
    descriptor
  );

  return descriptor;
}

/**
 * @param {unknown} value - Candidate elevation band.
 * @returns {Readonly<object>} Safe band.
 */
function normaliseElevationBand(
  value
) {
  if (
    value &&
    typeof value ===
      "object" &&
    normalisedFrameElevationBands.has(
      value
    )
  ) {
    return value;
  }

  const candidate =
    value &&
    typeof value ===
      "object" &&
    !Array.isArray(
      value
    )
      ? value
      : {};

  const bottom =
    normaliseElevationBoundary(
      candidate.bottom,
      0
    );

  const top =
    normaliseElevationBoundary(
      candidate.top,
      bottom
    );

  const band = Object.freeze({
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

  normalisedFrameElevationBands.add(
    band
  );

  return band;
}

/**
 * @param {unknown} value - Candidate boundary.
 * @param {number} fallback - Fallback boundary.
 * @returns {number} Boundary.
 */
function normaliseElevationBoundary(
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
 * Normalise an optional frame identifier.
 *
 * @param {unknown} value - Candidate identifier.
 * @returns {string|null} Identifier or null.
 */
function normaliseOptionalFrameIdentifier(
  value
) {
  if (
    typeof value !==
      "string"
  ) {
    return null;
  }

  const trimmed =
    value.trim();

  return trimmed.length >
    0
    ? trimmed
    : null;
}

/**
 * @param {unknown} value - Candidate identifier.
 * @param {string} fallback - Fallback identifier.
 * @returns {string} Identifier.
 */
function normaliseIdentifier(
  value,
  fallback
) {
  if (
    typeof value ===
      "string"
  ) {
    const trimmed =
      value.trim();

    if (
      trimmed.length >
        0
    ) {
      return trimmed;
    }
  }

  return fallback;
}

/**
 * @param {unknown} value - Candidate revision.
 * @returns {number|null} Revision or null.
 */
function normaliseNullableNonNegativeNumber(
  value
) {
  if (
    value ===
      null ||
    value ===
      undefined
  ) {
    return null;
  }

  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  ) &&
    numericValue >=
      0
    ? numericValue
    : null;
}


/**
 * Normalise a frame ecology node collection.
 *
 * @param {unknown} value - Candidate ecology nodes.
 * @returns {ReadonlyArray<object>} Frozen node array.
 */
function normaliseFrameEcologyNodes(
  value
) {
  if (
    !Array.isArray(
      value
    )
  ) {
    const emptyNodes = Object.freeze(
      []
    );

    normalisedFrameEcologyNodeCollections.add(
      emptyNodes
    );

    return emptyNodes;
  }

  if (
    normalisedFrameEcologyNodeCollections.has(
      value
    )
  ) {
    return value;
  }

  const nodes = Object.freeze(
    value.filter(
      (node) =>
        node &&
        typeof node ===
          "object" &&
        !Array.isArray(
          node
        )
    )
  );

  normalisedFrameEcologyNodeCollections.add(
    nodes
  );

  return nodes;
}

/**
 * Determine whether a constructor call may directly reuse an already
 * normalised light-source collection.
 *
 * @param {object} safeOptions - Constructor options.
 * @returns {boolean} True when the supplied collection is reusable.
 */
function shouldReuseNormalisedFrameLightSources(
  safeOptions
) {
  return Boolean(
    safeOptions?.reuseNormalisedLightSources ===
      true &&
    Array.isArray(
      safeOptions.lightSources
    ) &&
    normalisedFrameLightSourceCollections.has(
      safeOptions.lightSources
    )
  );
}

/**
 * Determine whether frame overrides change an owner that may contribute light
 * sources. Ordinary timing-only siblings can reuse the base frame collection.
 *
 * @param {object} overrides - Frame overrides.
 * @returns {boolean} True when light-source resolution must run again.
 */
function doesFrameOverrideLightSourceOwners(
  overrides
) {
  return [
    "runtime",
    "population",
    "environment",
    "lightSources",
    "lights",
    "canvas"
  ].some(
    propertyName =>
      Object.prototype.hasOwnProperty.call(
        overrides,
        propertyName
      )
  );
}

/**
 * Resolve available light source collections for frame consumers.
 *
 * @param {object} options - Light source owners.
 * @returns {ReadonlyArray<object>} Frozen light source candidates.
 */
function resolveFrameLightSources({
  safeOptions,
  runtime,
  population,
  environment
}) {
  const candidates = [
    safeOptions.lightSources,
    safeOptions.lights,
    population?.lightSources,
    population?.lights,
    environment?.lightSources,
    environment?.lights,
    safelyCallFrameCollectionResolver(
      environment,
      "getLightSources"
    ),
    runtime?.lightSources,
    runtime?.lights,
    runtime?.lighting?.sources,
    safeOptions.canvas?.effects?.lightSources,
    safeOptions.canvas?.lighting?.sources,
    safeOptions.canvas?.lighting?.placeables,
    safeOptions.canvas?.lights?.placeables,
    safeOptions.canvas?.tokens?.placeables,
    safeOptions.canvas?.tokens?.objects?.children,
    safeOptions.canvas?.scene?.tokens,
    safeOptions.canvas?.scene?.lights,
    runtime?.canvas?.effects?.lightSources,
    runtime?.canvas?.lighting?.sources,
    runtime?.canvas?.lighting?.placeables,
    runtime?.canvas?.lights?.placeables,
    runtime?.canvas?.tokens?.placeables,
    runtime?.canvas?.tokens?.objects?.children,
    runtime?.canvas?.scene?.tokens,
    runtime?.canvas?.scene?.lights,
    globalThis.canvas?.effects?.lightSources,
    globalThis.canvas?.lighting?.sources,
    globalThis.canvas?.lighting?.placeables,
    globalThis.canvas?.lights?.placeables,
    globalThis.canvas?.tokens?.placeables,
    globalThis.canvas?.tokens?.objects?.children,
    globalThis.canvas?.scene?.tokens,
    globalThis.canvas?.scene?.lights
  ];

  return normaliseFrameLightSources(
    candidates
  );
}

function safelyCallFrameCollectionResolver(
  owner,
  methodName
) {
  if (
    !owner ||
    typeof owner[methodName] !==
      "function"
  ) {
    return null;
  }

  try {
    return owner[methodName]();
  } catch (_error) {
    return null;
  }
}

/**
 * Normalise a frame light source collection.
 *
 * @param {unknown} value - Candidate light sources.
 * @returns {ReadonlyArray<object>} Frozen light source array.
 */
function normaliseFrameLightSources(
  value
) {
  if (
    Array.isArray(
      value
    ) &&
    normalisedFrameLightSourceCollections.has(
      value
    )
  ) {
    return value;
  }

  const sources = [];

  appendFrameLightSourceCandidates(
    sources,
    value,
    new Set()
  );

  const frozenSources =
    Object.freeze(
      sources
    );

  normalisedFrameLightSourceCollections.add(
    frozenSources
  );

  return frozenSources;
}

function appendFrameLightSourceCandidates(
  output,
  value,
  seenObjects
) {
  if (
    !value
  ) {
    return;
  }

  if (
    typeof value ===
      "object"
  ) {
    if (
      seenObjects.has(
        value
      )
    ) {
      return;
    }

    seenObjects.add(
      value
    );
  }

  if (
    Array.isArray(
      value
    )
  ) {
    for (
      const entry of
      value
    ) {
      appendFrameLightSourceCandidates(
        output,
        entry,
        seenObjects
      );
    }

    return;
  }

  if (
    value instanceof Map ||
    value instanceof Set
  ) {
    for (
      const entry of
      value.values()
    ) {
      appendFrameLightSourceCandidates(
        output,
        entry,
        seenObjects
      );
    }

    return;
  }

  if (
    typeof value?.values ===
      "function"
  ) {
    try {
      for (
        const entry of
        value.values()
      ) {
        appendFrameLightSourceCandidates(
          output,
          entry,
          seenObjects
        );
      }

      return;
    } catch (_error) {
      // Fall through and treat the value as a direct candidate.
    }
  }

  if (
    value &&
    typeof value ===
      "object"
  ) {
    let appendedNestedCollection =
      false;

    for (
      const nestedKey of
      [
        "sources",
        "placeables",
        "children",
        "contents"
      ]
    ) {
      if (
        value[nestedKey] &&
        value[nestedKey] !==
          value
      ) {
        appendFrameLightSourceCandidates(
          output,
          value[nestedKey],
          seenObjects
        );

        appendedNestedCollection =
          true;
      }
    }

    if (
      appendedNestedCollection
    ) {
      return;
    }

    output.push(
      value
    );
  }
}

/**
 * Normalise a token movement context for frame consumers.
 *
 * @param {unknown} tokenMovementContext - Candidate token movement context.
 * @param {number} currentTime - Current timestamp.
 * @returns {Readonly<object>} Safe token movement context.
 */
function normaliseFrameTokenMovementContext(
  tokenMovementContext,
  currentTime
) {
  if (
    tokenMovementContext &&
    typeof tokenMovementContext ===
      "object" &&
    normalisedFrameTokenMovementContexts.has(
      tokenMovementContext
    )
  ) {
    return tokenMovementContext;
  }

  if (
    isPlainObjectCandidate(
      tokenMovementContext
    )
  ) {
    const segments =
      Array.isArray(
        tokenMovementContext.segments
      )
        ? tokenMovementContext.segments
        : [];

    const movingTokenIds =
      Array.isArray(
        tokenMovementContext.movingTokenIds
      )
        ? tokenMovementContext.movingTokenIds
        : [];

    const movingTokenNames =
      Array.isArray(
        tokenMovementContext.movingTokenNames
      )
        ? tokenMovementContext.movingTokenNames
        : [];

    const tokens =
      Array.isArray(
        tokenMovementContext.tokens
      )
        ? tokenMovementContext.tokens
        : (
            Array.isArray(
              tokenMovementContext.tokenSnapshots
            )
              ? tokenMovementContext.tokenSnapshots
              : []
          );

    const context = Object.freeze({
      movedAt:
        Number.isFinite(
          Number(
            tokenMovementContext.movedAt
          )
        )
          ? Number(
              tokenMovementContext.movedAt
            )
          : null,

      currentTime:
        Number.isFinite(
          Number(
            tokenMovementContext.currentTime
          )
        )
          ? Number(
              tokenMovementContext.currentTime
            )
          : currentTime,

      segmentCount:
        Number.isInteger(
          Number(
            tokenMovementContext.segmentCount
          )
        )
          ? Number(
              tokenMovementContext.segmentCount
            )
          : segments.length,

      tokenCount:
        Number.isInteger(
          Number(
            tokenMovementContext.tokenCount
          )
        )
          ? Number(
              tokenMovementContext.tokenCount
            )
          : tokens.length,

      movingTokenIds:
        Object.freeze(
          movingTokenIds
        ),

      movingTokenNames:
        Object.freeze(
          movingTokenNames
        ),

      segments:
        Object.freeze(
          segments
        ),

      tokens:
        Object.freeze(
          tokens
        )
    });

    normalisedFrameTokenMovementContexts.add(
      context
    );

    return context;
  }

  const emptyContext =
    createEmptyFrameTokenMovementContext(
      currentTime
    );

  normalisedFrameTokenMovementContexts.add(
    emptyContext
  );

  return emptyContext;
}

/**
 * Normalise elapsed time values.
 *
 * @param {unknown} value - Candidate number.
 * @param {number} fallback - Fallback value.
 * @returns {number} Non-negative finite number.
 */
function normaliseNonNegativeNumber(
  value,
  fallback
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

  return fallback;
}

/**
 * Normalise a non-negative integer.
 *
 * @param {unknown} value - Candidate number.
 * @param {number} fallback - Fallback value.
 * @returns {number} Non-negative integer.
 */
function normaliseNonNegativeInteger(
  value,
  fallback
) {
  const numericValue =
    Number(
      value
    );

  if (
    Number.isInteger(
      numericValue
    ) &&
    numericValue >=
      0
  ) {
    return numericValue;
  }

  return fallback;
}

/**
 * Normalise a 0..1 multiplier.
 *
 * @param {unknown} value - Candidate number.
 * @param {number} fallback - Fallback value.
 * @returns {number} Multiplier.
 */
function normaliseMultiplier(
  value,
  fallback
) {
  const numericValue =
    Number(
      value
    );

  if (
    Number.isFinite(
      numericValue
    )
  ) {
    return Math.min(
      1,
      Math.max(
        0,
        numericValue
      )
    );
  }

  return fallback;
}

/**
 * Resolve a safe current timestamp in milliseconds.
 *
 * @param {unknown} value - Candidate timestamp.
 * @returns {number} Timestamp.
 */
function normaliseCurrentTime(
  value
) {
  const numericValue =
    Number(
      value
    );

  if (
    Number.isFinite(
      numericValue
    )
  ) {
    return numericValue;
  }

  const performanceNow =
    Number(
      globalThis.performance?.now?.()
    );

  if (
    Number.isFinite(
      performanceNow
    )
  ) {
    return performanceNow;
  }

  return Date.now();
}

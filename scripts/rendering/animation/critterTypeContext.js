// scripts/rendering/animation/critterTypeContext.js

import {registerPopulationMovementContext} from "../../simulation/movement/populationMovementContext.js";

import {
  resolveAmbientCrittersFrame
} from "../../runtime/frame/AmbientCrittersFrame.js";

import {
  resolvePopulationEnvironmentReference,
  resolvePopulationServicesReference
} from "../../runtime/runtimeReferences.js";

import {
  filterTokenMovementContextForLevel
} from "../../spatial/levelAwareness.js";

import {
  createCritterPerceptionQuery
} from "../../critterState/critterPerception.js";

/**
 * Purpose
 *
 * This module adapts animation update data into the generic
 * CritterType.updateState() context. It owns the stable
 * runtime/population/environment/service/frame object shape used by critter
 * types. It does not run behaviour, mutate critters, build wall geometry, or
 * apply render state.
 */

/**
 * Create the population-scoped base shared by CritterType contexts.
 *
 * Environment, services, level metadata, token filtering, ecology fallback,
 * render policy, and shared-state references are resolved once per population
 * step. Individual critter contexts then add only critter-specific level,
 * perception, visibility, and z-index values.
 *
 * @param {object} options - Base context values.
 * @param {object} options.frame - Population-scoped frame.
 * @param {object|null} [options.population=null] - Explicit population owner.
 * @returns {Readonly<object>} Reusable population context base.
 */
export function createCritterTypeUpdateContextBase(
  options = {}
) {
  const frameContext =
    resolveAmbientCrittersFrame(
      options.frame
    );

  if (!frameContext) {
    throw new TypeError(
      "Ambient Critters | CritterType context base requires an AmbientCrittersFrame."
    );
  }

  const runtime =
    options.runtime ??
    frameContext.runtime ??
    null;

  const population =
    options.population ??
    frameContext.population ??
    resolveContextPopulation({
      runtime,
      frameContext,
      critter:
        options.critter ??
        null
    });

  const framePopulationMatches =
    isSamePopulationObject(
      frameContext.population,
      population
    );

  const environment =
    framePopulationMatches
      ? frameContext.environment ??
        resolvePopulationEnvironmentReference(
          population
        )
      : resolvePopulationEnvironmentReference(
          population
        );

  const services =
    framePopulationMatches
      ? frameContext.services ??
        resolvePopulationServicesReference(
          population
        )
      : resolvePopulationServicesReference(
          population
        );

  const preset =
    options.preset ??
    population?.preset ??
    frameContext.preset ??
    null;

  const sharedPopulationState =
    normaliseSharedPopulationStateReference(
      options.sharedPopulationState
    ) ??
    resolveRuntimeSharedPopulationState(
      runtime,
      population
    );

  const populationLevel =
    framePopulationMatches &&
    frameContext.populationLevel
      ? frameContext.populationLevel
      : normaliseContextLevelDescriptor(
          population?.level ??
          population?.populationLevel ??
          environment?.level ??
          environment?.populationLevel ??
          frameContext.populationLevel ??
          runtime?.levelAwareness?.populationLevel ??
          runtime?.levelAwareness
        );

  const unfilteredTokenMovementContext =
    frameContext.unfilteredTokenMovementContext ??
    runtime?.unfilteredTokenMovementContext ??
    frameContext.tokenMovementContext;

  const tokenMovementContext =
    framePopulationMatches &&
    population?.tokenMovementContext
      ? population.tokenMovementContext
      : filterTokenMovementContextForLevel({
          tokenMovementContext:
            unfilteredTokenMovementContext,
          populationLevel
        });

  const ecology =
    services?.ecology ??
    null;

  const fallbackEcologyNodes =
    resolveContextFallbackEcologyNodes({
      frameContext,
      environment,
      runtime
    });

  const trails =
    Array.isArray(
      sharedPopulationState?.trails
    )
      ? sharedPopulationState.trails
      : Array.isArray(
          runtime?.trails
        )
        ? runtime.trails
        : [];

  const perceptionCritters =
    Array.isArray(
      options.perceptionCritters
    )
      ? options.perceptionCritters
      : Array.isArray(
          runtime?.critters
        )
        ? runtime.critters
        : Array.isArray(
            population?.critters
          )
          ? population.critters
          : [];

  /*
   * Mutable cache container with the same lifetime as this population context
   * base. The base itself remains immutable, while species may lazily memoise
   * data that is identical for every critter updated during this fixed step.
   */
  const speciesFrameCache =
    new Map();

  return Object.freeze({
    runtime,
    population,
    environment,
    services,
    frame:
      frameContext,
    preset,
    sceneRect:
      frameContext.sceneRect,
    deltaMS:
      frameContext.deltaMS,
    deltaSeconds:
      frameContext.deltaSeconds,
    frames:
      frameContext.frames,
    currentTime:
      frameContext.currentTime,
    warmup:
      frameContext.warmup,
    render:
      frameContext.render,
    animateSprites:
      frameContext.animateSprites,
    populationLevel,
    simulationForeground:
      population?.simulationForeground !==
        false &&
      frameContext.simulationForeground !==
        false,
    simulationSuppressionReason:
      population?.simulationSuppressionReason ??
      frameContext.simulationSuppressionReason ??
      null,
    levelVisibilityRelation:
      population?.levelVisibilityRelation ??
      frameContext.levelVisibilityRelation ??
      "unrestricted",
    renderLayerMode:
      population?.rendering?.layerMode ??
      population?.renderPolicy?.layerMode ??
      population?.renderLayerMode ??
      runtime?.renderLayerMode ??
      null,
    renderDepthBand:
      population?.rendering?.depthBand ??
      population?.renderPolicy?.depthBand ??
      population?.renderDepthBand ??
      runtime?.renderDepthBand ??
      null,
    activeViewedLevel:
      frameContext.activeViewedLevel,
    activeElevationBand:
      frameContext.activeElevationBand,
    levelRevision:
      frameContext.levelRevision,
    tokenMovementContext,
    unfilteredTokenMovementContext,
    ecology,
    fallbackEcologyNodes,
    lightSources:
      frameContext.lightSources,
    sharedPopulationState,
    trails,
    perceptionCritters,
    resolveCritterObservation: options.resolveCritterObservation ?? null,
    ecologyPreparationScope: options.ecologyPreparationScope ?? frameContext,
    simulationPreparationScope: options.simulationPreparationScope ?? frameContext,
    speciesFrameCache
  });
}

/**
 * Create the generic CritterType update context.
 *
 * Callers updating several critters from the same population should pass a
 * reusable contextBase created by createCritterTypeUpdateContextBase(). The
 * fallback path remains available for warm-up, diagnostics, and transitional
 * callers that provide only a frame.
 *
 * @param {object} options - Context creation values.
 * @param {object} options.frame - Stable per-update frame object.
 * @param {object|null} [options.contextBase=null] - Reusable population base.
 * @returns {Readonly<object>} Generic CritterType update context.
 */
export function createCritterTypeUpdateContext(
  options = {}
) {
  const critter =
    options.critter ??
    null;

  const contextBase =
    isCritterTypeContextBase(
      options.contextBase
    )
      ? options.contextBase
      : createCritterTypeUpdateContextBase(
          options
        );

  const populationLevel =
    contextBase.populationLevel;

  const critterLevel =
    critter?.level ||
    critter?.populationLevel
      ? normaliseContextLevelDescriptor(
          critter.level ??
          critter.populationLevel
        )
      : populationLevel;

  const tokenMovementContext =
    areContextLevelsEquivalent(
      critterLevel,
      populationLevel
    )
      ? contextBase.tokenMovementContext
      : filterTokenMovementContextForLevel({
          tokenMovementContext:
            contextBase.unfilteredTokenMovementContext,
          critterLevel,
          populationLevel
        });

  const ecologyNodes =
    resolveContextEcologyNodes({
      ecology:
        contextBase.ecology,
      preparationScope: contextBase.ecologyPreparationScope,
      critter,
      frameContext:
        contextBase.frame,
      populationLevel,
      fallbackEcologyNodes:
        contextBase.fallbackEcologyNodes
    });

  const perception =
    createCritterPerceptionQuery(
      critter,
      {
        runtime:
          contextBase.runtime,
        critters:
          contextBase.perceptionCritters,
        currentTime:
          contextBase.currentTime,
        populationLevel,
        sameLevelOnly:
          true
      }
    );

  return registerPopulationMovementContext(Object.freeze({
    runtime:
      contextBase.runtime,
    population:
      contextBase.population,
    environment:
      contextBase.environment,
    services:
      contextBase.services,
    frame:
      contextBase.frame,
    preset:
      options.preset ??
      contextBase.preset,
    sceneRect:
      contextBase.sceneRect,
    deltaMS:
      contextBase.deltaMS,
    deltaSeconds:
      contextBase.deltaSeconds,
    frames:
      contextBase.frames,
    currentTime:
      contextBase.currentTime,
    warmup:
      contextBase.warmup,
    render:
      contextBase.render,
    animateSprites:
      contextBase.animateSprites,
    populationLevel,
    critterLevel,
    visibleByLevel:
      critter?.visibleByLevel !==
        false &&
      contextBase.population?.visibleByLevel !==
        false &&
      contextBase.frame.populationVisibleByLevel !==
        false,
    simulationForeground:
      contextBase.simulationForeground,
    simulationSuppressionReason:
      contextBase.simulationSuppressionReason ??
      critter?.simulationSuppressionReason ??
      null,
    levelVisibilityRelation:
      contextBase.levelVisibilityRelation ??
      critter?.levelVisibilityRelation ??
      "unrestricted",
    renderLayerMode:
      critter?.renderLayerMode ??
      contextBase.renderLayerMode,
    renderDepthBand:
      critter?.renderDepthBand ??
      contextBase.renderDepthBand,
    zIndex:
      Number.isFinite(
        Number(
          critter?.zIndex
        )
      )
        ? Number(
            critter.zIndex
          )
        : null,
    activeViewedLevel:
      contextBase.activeViewedLevel,
    activeElevationBand:
      contextBase.activeElevationBand,
    levelRevision:
      contextBase.levelRevision,
    tokenMovementContext,
    perception,
    getPerception:
      perception.getSnapshot,
    perceptionCritters:
      contextBase.perceptionCritters,
    resolveCritterObservation: contextBase.resolveCritterObservation,
    ecology:
      contextBase.ecology,
    ecologyNodes,
    lightSources:
      contextBase.lightSources,
    speciesProfiler:
      options.speciesProfiler ??
      null,
    speciesFrameCache:
      contextBase.speciesFrameCache,
    simulationPreparationScope:
      contextBase.simulationPreparationScope,
    unfilteredTokenMovementContext:
      contextBase.unfilteredTokenMovementContext,
    sharedPopulationState:
      contextBase.sharedPopulationState,
    trails:
      contextBase.trails
  }), contextBase);
}

/** @returns {boolean} True when the candidate is a reusable context base. */
function isCritterTypeContextBase(
  value
) {
  return Boolean(
    value &&
    typeof value ===
      "object" &&
    value.frame &&
    value.populationLevel &&
    Object.prototype.hasOwnProperty.call(
      value,
      "tokenMovementContext"
    )
  );
}

/**
 * Resolve generic ecology nodes for one critter update context.
 *
 * Species-aware ecology services still receive the individual critter. Plain
 * fallback collections are resolved once in the population context base.
 *
 * @param {object} options - Ecology context values.
 * @returns {ReadonlyArray<object>} Ecology nodes.
 */
function resolveContextEcologyNodes({
  ecology,
  preparationScope,
  critter,
  frameContext,
  populationLevel,
  fallbackEcologyNodes
}) {
  if (
    ecology &&
    typeof ecology.getNodesForCritter ===
      "function"
  ) {
    try {
      return ecology.getNodesForCritter(
        critter,
        {
          preparationScope,
          currentTime:
            frameContext.currentTime,

          populationLevel:
            populationLevel ??
            frameContext.populationLevel
        }
      );
    } catch (_error) {
      // Fall through to the already-normalised population fallback.
    }
  }

  return Array.isArray(
    fallbackEcologyNodes
  )
    ? fallbackEcologyNodes
    : Object.freeze(
        []
      );
}

/**
 * Resolve and freeze the plain ecology fallback once per population step.
 *
 * @param {object} options - Fallback candidates.
 * @returns {ReadonlyArray<object>} Stable node collection.
 */
function resolveContextFallbackEcologyNodes({
  frameContext,
  environment,
  runtime
}) {
  const candidates = [
    runtime?.ecology?.nodes,
    runtime?.ecologyNodes,
    runtime?.resourceNodes,
    frameContext.ecologyNodes,
    typeof environment?.getEcologyNodes ===
      "function"
      ? environment.getEcologyNodes()
      : null,
    environment?.ecologyNodes
  ];

  for (const candidate of candidates) {
    if (
      !Array.isArray(
        candidate
      ) ||
      candidate.length ===
        0
    ) {
      continue;
    }

    if (
      candidate ===
        frameContext.ecologyNodes
    ) {
      return candidate;
    }

    return Object.freeze(
      candidate.filter(
        (node) =>
          node &&
          typeof node ===
            "object" &&
          !Array.isArray(
            node
          )
      )
    );
  }

  return Object.freeze(
    []
  );
}

/**
 * Resolve the population for this specific critter.
 *
 * A frame may carry an explicit population because animation timing is shared
 * across all rendered populations. Critter identity must therefore win over
 * frame population when they disagree.
 *
 * @param {object} options - Population resolution values.
 * @returns {object|null} Context population or null.
 */
function resolveContextPopulation({
  runtime,
  frameContext,
  critter
}) {
  const framePopulation =
    frameContext.population ??
    null;

  const critterPopulationIds =
    createCritterPopulationIdCandidates(
      critter
    );

  for (const populationId of critterPopulationIds) {
    if (
      doesPopulationMatchId(
        framePopulation,
        populationId
      )
    ) {
      return framePopulation;
    }

    const mappedPopulation =
      resolveRuntimePopulationById(
        runtime,
        populationId
      );

    if (mappedPopulation) {
      return mappedPopulation;
    }
  }

  const membershipPopulation =
    resolveRuntimePopulationByCritterReference(
      runtime,
      critter
    );

  if (membershipPopulation) {
    return membershipPopulation;
  }

  return (
    framePopulation &&
    typeof framePopulation ===
      "object"
      ? framePopulation
      : null
  );
}

/**
 * Resolve generic shared population state from the runtime.
 *
 * The renderer builds runtime.sharedPopulationState through the active
 * CritterType. Older transitional runtimes may still expose only
 * runtime.trails, so this helper preserves compatibility without making
 * procedural trails an animation-layer assumption.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {Readonly<object>} Shared population state.
 */
function resolveRuntimeSharedPopulationState(
  runtime,
  population
) {
  const sharedPopulationState =
    population?.sharedState ??
    runtime?.sharedPopulationState;

  const normalisedSharedPopulationState =
    normaliseSharedPopulationStateReference(
      sharedPopulationState
    );

  if (normalisedSharedPopulationState) {
    return normalisedSharedPopulationState;
  }

  return Object.freeze({
    trails:
      Array.isArray(
        runtime?.trails
      )
        ? runtime.trails
        : [],

    movement: null,
    metadata: null
  });
}

/**
 * Resolve one shared population state object reference.
 *
 * @param {unknown} sharedPopulationState - Candidate shared state.
 * @returns {object|null} Shared state or null.
 */
function normaliseSharedPopulationStateReference(
  sharedPopulationState
) {
  if (
    sharedPopulationState &&
    typeof sharedPopulationState ===
      "object" &&
    !Array.isArray(
      sharedPopulationState
    )
  ) {
    return sharedPopulationState;
  }

  return null;
}

/**
 * Resolve one population by id from runtime.populations.
 *
 * @param {object|null} runtime - Runtime owner.
 * @param {string} populationId - Candidate population id.
 * @returns {object|null} Population or null.
 */
function resolveRuntimePopulationById(
  runtime,
  populationId
) {
  for (const population of collectRuntimePopulations(
    runtime
  )) {
    if (
      doesPopulationMatchId(
        population,
        populationId
      )
    ) {
      return population;
    }
  }

  return null;
}

/**
 * Resolve the population whose critter array contains this critter.
 *
 * @param {object|null} runtime - Runtime owner.
 * @param {object|null} critter - Critter state.
 * @returns {object|null} Population or null.
 */
function resolveRuntimePopulationByCritterReference(
  runtime,
  critter
) {
  if (!critter) {
    return null;
  }

  for (const population of collectRuntimePopulations(
    runtime
  )) {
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

  return null;
}

/**
 * Collect population objects from the runtime population map.
 *
 * @param {object|null} runtime - Runtime owner.
 * @returns {object[]} Population objects.
 */
function collectRuntimePopulations(
  runtime
) {
  const collection =
    runtime?.populations ??
    null;

  if (collection instanceof Map) {
    return Array.from(
      collection.values()
    ).filter(
      isPopulationObject
    );
  }

  return [];
}

/**
 * Create stable candidate population ids for a critter.
 *
 * @param {object|null} critter - Critter state.
 * @returns {string[]} Candidate ids.
 */
function createCritterPopulationIdCandidates(
  critter
) {
  const candidates = [
    critter?.populationId,
    critter?.populationEntryId,
    critter?.population?.id
  ];

  const seen = new Set();
  const out = [];

  for (const candidate of candidates) {
    const identifier = normaliseOptionalIdentifier(
      candidate
    );

    if (!identifier || seen.has(identifier)) continue;

    seen.add(
      identifier
    );

    out.push(
      identifier
    );
  }

  return out;
}

/**
 * Determine whether two population objects are the same object.
 *
 * @param {object|null} first - First population.
 * @param {object|null} second - Second population.
 * @returns {boolean} True when both are the same object.
 */
function isSamePopulationObject(
  first,
  second
) {
  return first ===
    second;
}

/**
 * Determine whether a population has the requested id.
 *
 * @param {object|null} population - Population candidate.
 * @param {string} populationId - Candidate id.
 * @returns {boolean} True when matching.
 */
function doesPopulationMatchId(
  population,
  populationId
) {
  if (!populationId) {
    return false;
  }

  return normaliseOptionalIdentifier(
    population?.id ??
    population?.populationId ??
    population?.configuration?.id ??
    population?.configuration?.populationId
  ) === populationId;
}

/**
 * Determine whether one value is a population-like object.
 *
 * @param {unknown} value - Candidate value.
 * @returns {boolean} True when usable.
 */
function isPopulationObject(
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
 * Normalise an optional identifier.
 *
 * @param {unknown} value - Candidate identifier.
 * @returns {string|null} Trimmed identifier or null.
 */
function normaliseOptionalIdentifier(
  value
) {
  if (
    typeof value !==
      "string"
  ) {
    return null;
  }

  const trimmed = value.trim();

  return trimmed.length > 0
    ? trimmed
    : null;
}


/**
 * Determine whether a critter level is the same as its population level.
 *
 * Population token contexts are filtered once and reused only while the
 * critter still occupies that population level. A future exceptional critter
 * with its own level metadata falls back to an individual filter rather than
 * receiving the wrong token movements.
 *
 * @param {object} first - First level descriptor.
 * @param {object} second - Second level descriptor.
 * @returns {boolean} True when equivalent.
 */
function areContextLevelsEquivalent(
  first,
  second
) {
  return (
    first?.provider ===
      second?.provider &&
    first?.levelId ===
      second?.levelId &&
    Number(
      first?.elevationBand?.bottom
    ) ===
      Number(
        second?.elevationBand?.bottom
      ) &&
    Number(
      first?.elevationBand?.top
    ) ===
      Number(
        second?.elevationBand?.top
      )
  );
}

/**
 * Normalise level metadata for behaviour context consumers.
 *
 * @param {unknown} value - Candidate level descriptor.
 * @returns {Readonly<object>} Safe level descriptor.
 */
function normaliseContextLevelDescriptor(
  value
) {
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
    normaliseContextIdentifier(
      candidate.provider ??
      candidate.levelProvider,
      "base"
    );

  return Object.freeze({
    provider,
    levelProvider:
      provider,
    levelId:
      normaliseContextIdentifier(
        candidate.levelId ??
        candidate.id,
        "base"
      ),
    levelLabel:
      normaliseContextIdentifier(
        candidate.levelLabel ??
        candidate.label ??
        candidate.name,
        "Base Level"
      ),
    elevationBand:
      normaliseContextElevationBand(
        candidate.elevationBand
      )
  });
}

function normaliseContextElevationBand(
  value
) {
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
    normaliseContextElevationBoundary(
      candidate.bottom,
      0
    );

  const top =
    normaliseContextElevationBoundary(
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

function normaliseContextElevationBoundary(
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

function normaliseContextIdentifier(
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


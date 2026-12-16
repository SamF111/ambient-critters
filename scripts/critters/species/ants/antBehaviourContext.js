// scripts/critters/species/ants/antBehaviourContext.js

/**
 * Purpose
 *
 * This module owns adaptation between generic runtime, population,
 * environment, service, and frame capabilities and the narrower ant behaviour
 * context consumed by existing ant movement submodules. It exists so
 * antBehaviour.js can focus on the ant state machine instead of carrying
 * compatibility plumbing for broader renderer and runtime frame shapes.
 */

import "../../../module/moduleConstants.js";

import {
  reportDiagnostic
} from "../../../diagnostics/diagnosticReporter.js";

import {
  firstObjectCandidate as firstObject,
  resolvePopulationEnvironmentReference,
  resolvePopulationServicesReference
} from "../../../runtime/runtimeReferences.js";

import {
  resolveAmbientCrittersFrame
} from "../../../runtime/frame/AmbientCrittersFrame.js";

import {
  createStandardMovementContext,
  isPreparedStandardMovementContext
} from "../../../simulation/movement/MovementResolver.js";

import {
  isPopulationMovementContext
} from "../../../simulation/movement/populationMovementContext.js";

import {
  getAmbientCrittersRuntime,
  resolveAmbientCrittersRuntime
} from "../../../runtime/runtimeRegistry.js";

import {
  createTrailEcologyStateFromTrails,
  ensureTrailEcologyState
} from "../../../simulation/trails/trailEcology.js";

import {
  resolveTrailCollection
} from "../../../simulation/trails/TrailService.js";

import {getPopulationTrailEcologyService} from '../../../runtime/trails/populationTrailEcologyBindings.js';

import {
  normaliseBehaviourMovementContext
} from "./antMovement.js";

const pendingMovementAdaptations = new WeakMap();

/**
 * Normalise one structured ant behaviour update call.
 *
 * @param {object} options - Update call values.
 * @param {boolean} [options.prepareForAdaptation=false] - Let the built-in update compose its final movement context.
 * @returns {object|null} Normalised update context or null.
 */
export function normaliseAntBehaviourUpdateContext({
  critter,
  context,
  prepareForAdaptation = false
}) {
  if (
    isStructuredAntBehaviourContext(
      context
    )
  ) {
    return normaliseStructuredAntBehaviourContext({
      critter,
      context:
        context,
      prepareForAdaptation
    });
  }

  return null;
}

/**
 * Create the context object passed to ant behaviour submodules.
 *
 * @param {object} options - Context options.
 * @param {object|null} options.movementContext - Incoming movement context.
 * @param {object|null} options.structuredContext - Normalised context.
 * @param {object} options.critter - Mutable ant state.
 * @param {object[]} options.trails - Shared procedural trail list.
 * @param {object|null} [options.speciesProfileState=null]
 *   Mutable per-update profiler accumulator. The outer movement context may be
 *   frozen, so profiler state must be carried through a nested mutable object.
 * @returns {object} Behaviour context for ant submodules.
 */
export function createAntBehaviourContext({
  movementContext,
  structuredContext,
  critter,
  trails,
  speciesProfileState = null
}) {
  const standardMovementContext = pendingMovementAdaptations.get(movementContext);
  if (standardMovementContext) pendingMovementAdaptations.delete(movementContext);

  const preparedMovementContext =
    Boolean(standardMovementContext) || isPreparedStandardMovementContext(
      movementContext
    );

  const frame =
    preparedMovementContext
      ? movementContext.frame ??
        structuredContext?.frame ??
        null
      : resolveAmbientCrittersFrame(
          structuredContext,
          movementContext
        );

  const baseContext =
    preparedMovementContext
      ? movementContext
      : normaliseBehaviourMovementContext(
          movementContext,
          critter
        );

  const runtime =
    preparedMovementContext
      ? firstObject(
          structuredContext?.runtime,
          movementContext?.runtime,
          baseContext?.runtime
        )
      : resolveRuntimeFromMovementContext(
          movementContext,
          baseContext,
          structuredContext
        );

  const population =
    firstObject(
      structuredContext?.population,
      movementContext?.population,
      baseContext?.population
    );

  const environment =
    preparedMovementContext
      ? firstObject(
          structuredContext?.environment,
          movementContext?.environment,
          baseContext?.environment
        )
      : resolvePopulationEnvironmentReference(
          structuredContext,
          movementContext,
          population,
          {
            environment:
              runtime?.environment
          }
        );

  const services =
    preparedMovementContext
      ? firstObject(
          structuredContext?.services,
          movementContext?.services,
          baseContext?.services
        )
      : resolvePopulationServicesReference(
          structuredContext,
          movementContext,
          population,
          {
            services:
              runtime?.services
          }
        );

  const sharedPopulationState =
    firstObject(
      structuredContext?.sharedPopulationState,
      movementContext?.sharedPopulationState,
      population?.sharedState,
      baseContext?.sharedPopulationState
    );

  const trailEcology =
    resolveTrailEcologyState({
      runtime,
      movementContext,
      baseContext,
      structuredContext,
      sharedPopulationState,
      trails
    });

  const ecologyNodes =
    preparedMovementContext &&
    Array.isArray(
      baseContext.ecologyNodes
    )
      ? baseContext.ecologyNodes
      : resolveExplicitEcologyNodes(
          structuredContext?.ecologyNodes,
          movementContext?.ecologyNodes,
          baseContext.ecologyNodes,
          frame?.ecologyNodes
        );

  return {
    ...standardMovementContext,
    ...baseContext,
    ...(standardMovementContext ? movementConstraints(standardMovementContext) : null),

    runtime:
      runtime ??
      baseContext.runtime ??
      null,

    population:
      population ??
      null,

    environment:
      environment ??
      null,

    services:
      services ??
      null,

    frame,

    speciesProfiler:
      resolveAntSpeciesProfiler(
        structuredContext?.speciesProfiler ??
        movementContext?.speciesProfiler ??
        baseContext.speciesProfiler
      ),

    antSpeciesProfileState:
      speciesProfileState &&
      typeof speciesProfileState ===
        "object"
        ? speciesProfileState
        : null,

    preset:
      structuredContext?.preset ??
      movementContext?.preset ??
      baseContext.preset ??
      null,

    sceneRect:
      frame?.sceneRect ??
      structuredContext?.sceneRect ??
      movementContext?.sceneRect ??
      baseContext.sceneRect ??
      environment?.sceneRect ??
      environment?.bounds ??
      null,

    deltaMS:
      frame?.deltaMS ??
      structuredContext?.deltaMS ??
      movementContext?.deltaMS ??
      baseContext.deltaMS ??
      null,

    deltaSeconds:
      frame?.deltaSeconds ??
      structuredContext?.deltaSeconds ??
      movementContext?.deltaSeconds ??
      baseContext.deltaSeconds ??
      null,

    tokenMovementContext:
      frame?.tokenMovementContext ??
      structuredContext?.tokenMovementContext ??
      movementContext?.tokenMovementContext ??
      null,

    currentTime:
      frame?.currentTime ??
      structuredContext?.currentTime ??
      movementContext?.currentTime ??
      null,

    sharedPopulationState:
      sharedPopulationState ??
      null,

    trailEcology:
      trailEcology ??
      null,

    ecology:
      structuredContext?.ecology ??
      movementContext?.ecology ??
      baseContext.ecology ??
      services?.ecology ??
      null,

    ecologyNodes,

    trailEcologyOptions:
      trailEcology?.options ??
      baseContext.trailEcologyOptions ??
      movementContext?.trailEcologyOptions ??
      structuredContext?.trailEcologyOptions ??
      null,

    trailInfluences:
      Array.isArray(
        trailEcology?.influences
      )
        ? trailEcology.influences
        : Array.isArray(
            baseContext.trailInfluences
          )
          ? baseContext.trailInfluences
          : []
  };
}

/**
 * Determine whether a value looks like the generic behaviour context.
 *
 * @param {unknown} value - Candidate context.
 * @returns {boolean} True when the value is a structured context.
 */
function isStructuredAntBehaviourContext(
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
    return false;
  }

  return (
    Object.prototype.hasOwnProperty.call(
      value,
      "runtime"
    ) ||
    Object.prototype.hasOwnProperty.call(
      value,
      "population"
    ) ||
    Object.prototype.hasOwnProperty.call(
      value,
      "environment"
    ) ||
    Object.prototype.hasOwnProperty.call(
      value,
      "services"
    ) ||
    Object.prototype.hasOwnProperty.call(
      value,
      "frame"
    ) ||
    Object.prototype.hasOwnProperty.call(
      value,
      "sceneRect"
    ) ||
    Object.prototype.hasOwnProperty.call(
      value,
      "deltaMS"
    ) ||
    Object.prototype.hasOwnProperty.call(
      value,
      "trailEcology"
    ) ||
    Object.prototype.hasOwnProperty.call(
      value,
      "ecology"
    ) ||
    Object.prototype.hasOwnProperty.call(
      value,
      "ecologyNodes"
    ) ||
    Object.prototype.hasOwnProperty.call(
      value,
      "sharedPopulationState"
    ) ||
    Object.prototype.hasOwnProperty.call(
      value,
      "speciesProfiler"
    )
  );
}

/**
 * Normalise the preferred structured ant behaviour context.
 *
 * @param {object} options - Context options.
 * @returns {object|null} Normalised update context or null.
 */
function normaliseStructuredAntBehaviourContext({
  critter,
  context,
  prepareForAdaptation
}) {
  // Module-owned contexts already carry canonical population references.
  // Reinterpreting the flat context as a service/environment owner can mistake
  // its per-critter ecology fields for those capabilities.
  const populationContext = isPopulationMovementContext(context);

  const frame =
    resolveAmbientCrittersFrame(
      context
    );

  const runtime =
    populationContext ? context.runtime : resolveRuntimeOwnerCandidate(
      firstObject(
        context.runtime,
        frame?.runtime
      )
    );

  const population =
    populationContext ? context.population : firstObject(
      context.population,
      frame?.population
    );

  const environment =
    populationContext ? context.environment : resolvePopulationEnvironmentReference(
      context,
      frame,
      population,
      {
        environment:
          runtime?.environment
      }
    );

  const services =
    populationContext ? context.services : resolvePopulationServicesReference(
      context,
      frame,
      population,
      {
        services:
          runtime?.services
      }
    );

  const preset =
    firstObject(
      context.preset,
      frame?.preset,
      critter.preset
    );

  const sceneRect =
    firstObject(
      frame?.sceneRect,
      context.sceneRect,
      context.sceneRectangle,
      context.bounds,
      environment?.sceneRect,
      environment?.bounds
    );

  const deltaMS =
    Number(
      frame?.deltaMS ??
      context.deltaMS ??
      context.deltaMilliseconds ??
      context.elapsedMS
    );

  if (
    !preset ||
    !sceneRect ||
    !Number.isFinite(
      deltaMS
    ) ||
    deltaMS <=
      0
  ) {
    return null;
  }

  const sharedPopulationState =
    firstObject(
      context.sharedPopulationState,
      context.populationState,
      population?.sharedState
    );

  const trails =
    resolveTrailCollection(
      context.trails,
      sharedPopulationState?.trails,
      services,
      context.runtime?.trails
    );

  const ecology =
    firstObject(
      context.ecology,
      services?.ecology
    );

  const ecologyNodes =
    resolveExplicitEcologyNodes(
      context.ecologyNodes,
      frame?.ecologyNodes
    );

  const movementContext =
    createStructuredMovementContext({
      context,
      prepareForAdaptation: populationContext && prepareForAdaptation,
      runtime,
      population,
      environment,
      services,
      preset,
      sceneRect,
      deltaMS,
      frame,
      sharedPopulationState,
      ecology,
      ecologyNodes
    });

  return {
    runtime:
      runtime,

    population,
    environment,
    services,
    frame,

    speciesProfiler:
      resolveAntSpeciesProfiler(
        context.speciesProfiler ??
        frame?.speciesProfiler
      ),

    preset,
    sceneRect,
    deltaMS,
    deltaSeconds:
      frame?.deltaSeconds ??
      deltaMS / 1000,
    tokenMovementContext:
      frame?.tokenMovementContext ??
      context.tokenMovementContext ??
      null,
    currentTime:
      frame?.currentTime ??
      context.currentTime ??
      null,

    trailEcology:
      firstObject(
        context.trailEcology,
        sharedPopulationState?.trailEcology
      ),

    ecology:
      ecology ??
      null,

    ecologyNodes,

    sharedPopulationState,

    trails,

    movementContext
  };
}

/**
 * Create the generic movement context consumed by lower ant behaviour layers.
 *
 * @param {object} options - Context values.
 * @returns {object} Movement context.
 */
function createStructuredMovementContext({
  context,
  prepareForAdaptation,
  runtime,
  population,
  environment,
  services,
  preset,
  sceneRect,
  deltaMS,
  frame,
  sharedPopulationState,
  ecology = null,
  ecologyNodes = Object.freeze([])
}) {
  const frameContext =
    resolveAmbientCrittersFrame(
      frame,
      context
    );

  const resolvedRuntime =
    runtime ??
    context.runtime ??
    null;

  const resolvedPopulation =
    population ??
    context.population ??
    null;

  const resolvedEnvironment =
    environment ??
    context.environment ??
    null;

  const resolvedServices =
    services ??
    context.services ??
    null;

  const resolvedSceneRect =
    frameContext?.sceneRect ??
    sceneRect;

  const resolvedDeltaMS =
    frameContext?.deltaMS ??
    deltaMS;

  const resolvedDeltaSeconds =
    frameContext?.deltaSeconds ??
    resolvedDeltaMS / 1000;

  const speciesProfiler =
    resolveAntSpeciesProfiler(
      context.speciesProfiler ??
      frameContext?.speciesProfiler
    );

  const trails =
    resolveTrailCollection(
      context.trails,
      sharedPopulationState?.trails,
      resolvedServices,
      resolvedRuntime?.trails
    );

  const sourceContext = {
    ...context,

    runtime:
      resolvedRuntime,

    population:
      resolvedPopulation,

    environment:
      resolvedEnvironment,

    services:
      resolvedServices,

    frame:
      frameContext,

    speciesProfiler,

    preset,
    movementConfiguration:
      preset,

    sceneRect:
      resolvedSceneRect,

    bounds:
      context.bounds ??
      resolvedSceneRect,

    deltaMS:
      resolvedDeltaMS,

    deltaSeconds:
      resolvedDeltaSeconds,

    tokenMovementContext:
      frameContext?.tokenMovementContext ??
      context.tokenMovementContext ??
      null,

    currentTime:
      frameContext?.currentTime ??
      context.currentTime ??
      null,

    trailEcology:
      context.trailEcology ??
      sharedPopulationState?.trailEcology ??
      null,

    trailEcologyOptions:
      context.trailEcologyOptions ??
      context.trailEcology?.options ??
      sharedPopulationState?.trailEcology?.options ??
      null,

    ecology:
      ecology ??
      context.ecology ??
      null,

    ecologyNodes,

    sharedPopulationState:
      sharedPopulationState ??
      null,

    trails
  };

  const standardMovementContext =
    createStandardMovementContext({
      context:
        // Preserve the population-step identity used by shared preparation.
        // Custom contexts whose resolved owners differ retain the flat fallback;
        // ant-specific state is attached below, never stored in the shared cache.
        context.runtime === resolvedRuntime &&
        context.population === resolvedPopulation &&
        context.environment === resolvedEnvironment &&
        context.services === resolvedServices &&
        context.frame === frameContext &&
        context.preset === preset
          ? context
          : sourceContext,

      frame:
        frameContext,

      environment:
        resolvedEnvironment,

      sceneRect:
        resolvedSceneRect,

      bounds:
        sourceContext.bounds,

      deltaMS:
        resolvedDeltaMS,

      deltaSeconds:
        resolvedDeltaSeconds,

      movementConfiguration:
        preset,

      speciesProfiler
    });

  // The built-in update adapts this source immediately. Defer composition
  // so it never has to copy an already-combined movement context.
  if (prepareForAdaptation) {
    pendingMovementAdaptations.set(sourceContext, standardMovementContext);
    return sourceContext;
  }

  return Object.freeze({
    ...standardMovementContext,
    ...sourceContext,
    ...movementConstraints(standardMovementContext)
  });
}

function movementConstraints(standardMovementContext) {
  return {
    wallSegments:
      standardMovementContext.wallSegments,

    wallPolicy:
      standardMovementContext.wallPolicy,

    wallGeometryRevision:
      standardMovementContext.wallGeometryRevision,

    regionRestrictionIndex:
      standardMovementContext.regionRestrictionIndex,

    regionRestrictionDiagnostics:
      standardMovementContext.regionRestrictionDiagnostics,

    regionRestrictionActive:
      standardMovementContext.regionRestrictionActive,

    isMovementPointAllowed:
      standardMovementContext.isMovementPointAllowed,

    sampleAllowedRegionPoint:
      standardMovementContext.sampleAllowedRegionPoint
  };
}

/**
 * Resolve the narrow species-profiler facade supplied by behaviourStep.
 *
 * @param {unknown} candidate - Candidate profiler facade.
 * @returns {Readonly<object>|null} Usable profiler or null.
 */
function resolveAntSpeciesProfiler(
  candidate
) {
  return (
    candidate &&
    typeof candidate ===
      "object" &&
    typeof candidate.now ===
      "function" &&
    typeof candidate.record ===
      "function"
  )
    ? candidate
    : null;
}


/**
 * Resolve runtime from supported context shapes.
 *
 * @param {object|null} movementContext - Incoming context.
 * @param {object|null} baseContext - Normalised movement context.
 * @param {object|null} structuredContext - Normalised update context.
 * @returns {object|null} Runtime object or null.
 */
function resolveRuntimeFromMovementContext(
  movementContext,
  baseContext,
  structuredContext = null
) {
  const frame =
    resolveAmbientCrittersFrame(
      structuredContext,
      movementContext,
      baseContext
    );

  const candidates = [
    structuredContext?.runtime,
    frame?.runtime,
    movementContext?.runtime,
    baseContext?.runtime,
    movementContext?.context?.runtime,
    movementContext?.behaviourContext?.runtime
  ];

  for (
    const candidate of
    candidates
  ) {
    if (
      candidate &&
      typeof candidate ===
        "object"
    ) {
      const runtime =
        resolveRuntimeOwnerCandidate(
          candidate
        );

      if (runtime) {
        return runtime;
      }
    }
  }

  return getRegisteredRuntimeOwner();
}

/**
 * Resolve a candidate runtime to the current runtime-owner shape.
 *
 * @param {unknown} candidate - Candidate runtime owner.
 * @returns {object|null} Runtime owner or null.
 */
function resolveRuntimeOwnerCandidate(
  candidate
) {
  if (
    !candidate ||
    typeof candidate !==
      "object"
  ) {
    return null;
  }

  try {
    return resolveAmbientCrittersRuntime(
      candidate
    );
  } catch (error) {
    return null;
  }
}

/**
 * Return the registered runtime owner when ant behaviour was called through an
 * older context shape that did not carry runtime explicitly.
 *
 * @returns {object|null} Runtime owner or null.
 */
function getRegisteredRuntimeOwner() {
  try {
    return getAmbientCrittersRuntime();
  } catch (error) {
    return null;
  }
}


/**
 * Resolve explicit generic ecology nodes carried by the generic frame/context.
 *
 * This deliberately does not synthesize nodes from runtime fallbacks. The
 * generic EcologyService and critterTypeContext are responsible for filtering
 * by population, critter type, preset, expiry, and level before species code
 * receives the list.
 *
 * @param {...unknown} candidates - Candidate node arrays.
 * @returns {ReadonlyArray<object>} Explicit node snapshots.
 */
function resolveExplicitEcologyNodes(
  ...candidates
) {
  for (const candidate of candidates) {
    if (
      Array.isArray(
        candidate
      )
    ) {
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
  }

  return Object.freeze(
    []
  );
}

/**
 * Store a generated ecology state on the runtime owner.
 *
 * The runtime installs a trail-ecology assignment bridge during bootstrap.
 * Assigning the property here invokes the bridge owned by
 * TrailEcologyRuntimeService, preserving ecology normalisation and debug revisions.
 *
 * @param {object} runtime - Runtime owner.
 * @param {object|null} trailEcologyState - Trail ecology state.
 * @returns {object|null} Stored trail ecology state or null.
 */
function storeTrailEcologyStateForRuntime(
  runtime,
  trailEcologyState
) {
  if (
    !runtime ||
    typeof runtime !==
      "object"
  ) {
    return null;
  }

  runtime.trailEcology =
    trailEcologyState ??
    null;

  return runtime.trailEcology ??
    trailEcologyState ??
    null;
}

/**
 * Resolve or initialise generic trail ecology state.
 *
 * @param {object} options - Resolve options.
 * @returns {object|null} Trail ecology state or null.
 */
function resolveTrailEcologyState({
  runtime,
  movementContext,
  baseContext,
  structuredContext,
  sharedPopulationState,
  trails
}) {
  const scoped = getPopulationTrailEcologyService(sharedPopulationState, runtime);
  if (scoped) return scoped.getExistingState();
  const existingTrailEcology =
    firstObject(
      structuredContext?.trailEcology,
      movementContext?.trailEcology,
      baseContext?.trailEcology,
      sharedPopulationState?.trailEcology,
      runtime?.trailEcology
    );

  if (existingTrailEcology) {
    return existingTrailEcology;
  }

  if (!runtime) {
    return null;
  }

  try {
    if (
      Array.isArray(
        runtime.trails
      )
    ) {
      return ensureTrailEcologyState(
        runtime
      );
    }

    if (
      Array.isArray(
        trails
      )
    ) {
      return storeTrailEcologyStateForRuntime(
        runtime,
        createTrailEcologyStateFromTrails(
          trails,
          {
            currentTime:
              Date.now()
          }
        )
      );
    }
  } catch (error) {
    reportDiagnostic({
      code:
        "critters.ants.trail-ecology-prepare-failed",
      severity:
        "warn",
      message:
        "Trail ecology state could not be prepared for ant behaviour.",
      context: {
        sceneId:
          runtime?.sceneId ?? null,
        populationId:
          sharedPopulationState?.populationId ??
          structuredContext?.populationId ??
          baseContext?.populationId ??
          null,
        hasRuntimeTrails:
          safelyHasArrayProperty(
            runtime,
            "trails"
          ),
        hasContextTrails:
          Array.isArray(
            trails
          )
      },
      nextAction:
        "Check generated trail data and the trail ecology runtime bridge; ant behaviour will continue without ecology state for this update.",
      error
    });
  }

  return null;
}

/**
 * Safely determine whether one object property is an array.
 *
 * @param {object|null} owner - Object to inspect.
 * @param {string} propertyName - Property name.
 * @returns {boolean|null} True/false when readable, null when access failed.
 */
function safelyHasArrayProperty(
  owner,
  propertyName
) {
  try {
    return Array.isArray(
      owner?.[propertyName]
    );
  } catch (error) {
    void error;

    return null;
  }
}

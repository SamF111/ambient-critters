// scripts/simulation/movement/MovementResolver.js

import {isPopulationMovementContext, preparePopulationMovementContext} from "./populationMovementContext.js";
import {createPopulationRegionMovementPredicate} from "../../runtime/population/PopulationEnvironment.js";

import {
  clampCritterToScene,
  resolveScaleSpeedMultiplier as resolveMovementScaleSpeedMultiplier,
  updateCritterMovement,
  updateWanderingMovement,
  wrapCritterToScene
} from "./genericMovement.js";

import {
  resolveAmbientCrittersFrame
} from "../../runtime/frame/AmbientCrittersFrame.js";

import {
  firstObjectCandidate,
  firstPresentCandidate,
  isPlainObjectCandidate,
  resolvePopulationEnvironmentReference,
  resolvePopulationServicesReference
} from "../../runtime/runtimeReferences.js";

import {
  beginMovementProfilerDetail,
  completeMovementProfilerDetail,
  recordMovementProfilerCounter,
  resolveMovementProfiler
} from "./movementProfiler.js";

import {
  PREPARED_STANDARD_MOVEMENT_CONTEXT,
  isPreparedStandardMovementContext
} from "./movementContextIdentity.js";

export {
  isPreparedStandardMovementContext
} from "./movementContextIdentity.js";

/**
 * Purpose
 *
 * MovementResolver is the population service adapter for generic movement
 * behaviour. It gives critter controllers one stable capability object for
 * movement updates, boundary handling, and movement diagnostics instead of
 * requiring wall arrays, scene rectangles, policies, and revisions to be
 * passed through unrelated layers.
 */

export const DEFAULT_STANDARD_WALL_POLICY =
  "respect";

/**
 * Capability wrapper around the existing generic movement helpers.
 */
export class MovementResolver {
  /**
   * @param {object} [options={}] - Service options.
   * @param {object|null} [options.population=null] - Owning population.
   * @param {object|null} [options.environment=null] - Population environment.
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

    this.environment =
      resolvePopulationEnvironmentReference(
        safeOptions
      );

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

    return this.environment;
  }

  /**
   * Resolve one ordinary movement update.
   *
   * @param {object} critter - Mutable critter state.
   * @param {object} [intent={}] - Movement intent and options.
   * @param {object|null} [environment=this.environment] - Environment override.
   * @returns {Readonly<object>} Movement result.
   */
  resolve(
    critter,
    intent = {},
    environment = this.environment
  ) {
    const movementIntent =
      normaliseIntent(
        intent
      );

    const movementConfiguration =
      resolveMovementConfiguration(
        movementIntent,
        critter
      );

    const movementContext =
      canReusePreparedMovementContext(
        movementIntent,
        environment
      )
        ? movementIntent
        : this.createMovementContext({
            ...movementIntent,
            environment
          });

    return updateCritterMovement(
      critter,
      movementConfiguration,
      movementContext
    );
  }

  /**
   * Resolve one wandering movement update.
   *
   * @param {object} critter - Mutable critter state.
   * @param {object} [intent={}] - Movement intent and options.
   * @param {object|null} [environment=this.environment] - Environment override.
   * @returns {Readonly<object>} Movement result.
   */
  updateWandering(
    critter,
    intent = {},
    environment = this.environment
  ) {
    const movementIntent =
      normaliseIntent(
        intent
      );

    const movementContext =
      canReusePreparedMovementContext(
        movementIntent,
        environment
      )
        ? movementIntent
        : this.createMovementContext({
            ...movementIntent,
            environment
          });

    return updateWanderingMovement(
      critter,
      resolveMovementConfiguration(
        movementIntent,
        critter
      ),
      movementContext
    );
  }

  /**
   * Create the flat movement context consumed by current movement helpers.
   *
   * @param {object} [options={}] - Context options.
   * @returns {Readonly<object>} Movement context.
   */
  createMovementContext(
    options = {}
  ) {
    const safeOptions =
      normaliseIntent(
        options
      );

    const requestedEnvironment =
      safeOptions.environment ??
      this.environment;

    if (
      canReusePreparedMovementContext(
        safeOptions,
        requestedEnvironment
      )
    ) {
      return safeOptions;
    }

    const sourceContext =
      isPlainObjectCandidate(
        safeOptions.context
      )
        ? safeOptions.context
        : safeOptions;

    if (
      canReusePreparedMovementContext(
        sourceContext,
        requestedEnvironment
      ) &&
      safeOptions ===
        sourceContext
    ) {
      return sourceContext;
    }

    const environment =
      safeOptions.environment ??
      resolveStandardMovementEnvironment(
        sourceContext
      ) ??
      this.environment;

    return createStandardMovementContext({
      ...safeOptions,
      context:
        sourceContext,
      environment
    });
  }

  /**
   * Wrap a critter to this environment's Scene rectangle.
   *
   * @param {object} critter - Mutable critter state.
   * @param {object|null} [environment=this.environment] - Environment override.
   */
  wrapToScene(
    critter,
    environment = this.environment
  ) {
    wrapCritterToScene(
      critter,
      environment?.sceneRect ??
      environment?.bounds
    );
  }

  /**
   * Clamp a critter to this environment's Scene rectangle.
   *
   * @param {object} critter - Mutable critter state.
   * @param {object|null} [environment=this.environment] - Environment override.
   */
  clampToScene(
    critter,
    environment = this.environment
  ) {
    clampCritterToScene(
      critter,
      environment?.sceneRect ??
      environment?.bounds
    );
  }

  /**
   * Resolve the scale-speed multiplier for one critter/configuration pair.
   *
   * @param {object} critter - Mutable critter state.
   * @param {object} configuration - Movement configuration.
   * @returns {number} Positive multiplier.
   */
  resolveScaleSpeedMultiplier(
    critter,
    configuration
  ) {
    return resolveMovementScaleSpeedMultiplier(
      critter,
      configuration
    );
  }

  /**
   * Return service diagnostics.
   *
   * @returns {Readonly<object>} Diagnostic snapshot.
   */
  getDiagnostics() {
    const environment =
      this.environment;

    return Object.freeze({
      movementWallCount:
        typeof environment?.getMovementWalls ===
          "function"
          ? environment.getMovementWalls().length
          : 0,

      wallPolicy:
        environment?.wallPolicy ??
        null,

      wallGeometryRevision:
        environment?.wallGeometryRevision ??
        null,

      regionRestrictionActive:
        typeof environment?.isRegionRestrictionActive ===
          "function"
          ? environment.isRegionRestrictionActive()
          : environment?.regionRestrictionDiagnostics?.active ===
            true
    });
  }
}

/**
 * Resolve a movement service from capability, population, runtime, or context
 * wrappers.
 *
 * @param {...unknown} candidates - Candidate movement service owners.
 * @returns {object|null} Movement service or null.
 */
export function resolveMovementService(
  ...candidates
) {
  for (
    const candidate of
    candidates
  ) {
    const service =
      normaliseMovementServiceCandidate(
        candidate
      );

    if (service) {
      return service;
    }
  }

  return null;
}

/**
 * Resolve a population environment from movement context owners.
 *
 * @param {...unknown} candidates - Candidate environment owners.
 * @returns {object|null} Movement environment or null.
 */
export function resolveMovementEnvironment(
  ...candidates
) {
  for (
    const candidate of
    candidates
  ) {
    const environment =
      normaliseMovementEnvironmentCandidate(
        candidate
      );

    if (environment) {
      return environment;
    }
  }

  return null;
}

/**
 * Build the standard flat movement context consumed by generic movement.
 *
 * Species should use this when they want ordinary Scene bounds, Region
 * restriction, and wall collision semantics. Species with custom wall systems
 * can pass explicit overrides or keep their own movement path.
 *
 * @param {object} [options={}] - Context creation options.
 * @returns {Readonly<object>} Generic movement update context.
 */
export function createStandardMovementContext(
  options = {}
) {
  const safeOptions =
    normaliseIntent(
      options
    );

  const sourceContext =
    isPlainObjectCandidate(
      safeOptions.context
    )
      ? safeOptions.context
      : safeOptions;

  const speciesProfiler =
    resolveMovementProfiler(
      safeOptions,
      sourceContext
    );

  return preparePopulationMovementContext(
    sourceContext, safeOptions, speciesProfiler, buildStandardMovementContext
  );
}

/**
 * Prepare ordinary movement directly from a behaviour update context.
 * Registered contexts already contain normalised timing and bounds, so their
 * common path needs no options object or option-property inspection. Custom
 * callers retain the explicit bounds/timestep fallback used by behaviours.
 * Supply an overrides object only for genuinely different movement inputs.
 */
export function createStandardMovementContextForUpdate(context, overrides = null) {
  if (overrides === null && isPopulationMovementContext(context)) {
    return createStandardMovementContext(context);
  }
  const source = normaliseIntent(context);
  const numericDelta = Number(source.deltaMS ?? source.frame?.deltaMS);
  return createStandardMovementContext({
    context: source,
    sceneRect: source.sceneRect ?? source.frame?.sceneRect,
    deltaMS: Number.isFinite(numericDelta) && numericDelta > 0 ? numericDelta : 0,
    ...overrides
  });
}

/** Build on cache misses and for callers outside a module-owned population step. */
function buildStandardMovementContext(safeOptions, sourceContext, speciesProfiler) {

  const profileStartedAt =
    beginMovementProfilerDetail(
      speciesProfiler
    );

  recordMovementProfilerCounter(
    speciesProfiler,
    "movementContextBuilds"
  );

  const frame =
    resolveAmbientCrittersFrame(
      safeOptions.frame,
      sourceContext
    );

  const environment =
    safeOptions.environment ??
    resolveStandardMovementEnvironment(
      sourceContext,
      frame
    );

  const services =
    resolveStandardMovementServices(
      sourceContext,
      frame,
      environment
    );

  const wallPolicy =
    resolveStandardMovementWallPolicy(
      sourceContext,
      {
        environment,
        frame,
        wallPolicy:
          safeOptions.wallPolicy,
        defaultWallPolicy:
          safeOptions.defaultWallPolicy
      }
    );

  const wallSegments =
    resolveStandardMovementWallSegments(
      sourceContext,
      {
        environment,
        frame,
        wallPolicy,
        wallSegments:
          safeOptions.wallSegments,
        defaultWallPolicy:
          safeOptions.defaultWallPolicy
      }
    );

  const sceneRect =
    firstPresentCandidate([
      safeOptions.sceneRect,
      sourceContext.sceneRect,
      frame?.sceneRect,
      environment?.sceneRect,
      environment?.bounds
    ]);

  const bounds =
    firstPresentCandidate([
      safeOptions.bounds,
      sourceContext.bounds,
      frame?.bounds,
      environment?.bounds,
      environment?.sceneRect,
      sceneRect
    ]);

  const deltaMS =
    firstPresentCandidate([
      safeOptions.deltaMS,
      safeOptions.deltaMs,
      sourceContext.deltaMS,
      sourceContext.deltaMs,
      frame?.deltaMS
    ]) ??
    0;

  const regionRestrictionService =
    firstObjectCandidate(
      safeOptions.regionRestrictionService,
      sourceContext.regionRestrictionService,
      sourceContext.regionRestrictions,
      sourceContext.services?.regionRestrictions,
      services?.regionRestrictions,
      sourceContext.population?.services?.regionRestrictions,
      frame?.services?.regionRestrictions,
      sourceContext.runtime?.services?.regionRestrictions
    );

  const regionRestrictionDiagnostics =
    resolveRegionRestrictionDiagnostics({
      safeOptions,
      sourceContext,
      frame,
      environment,
      regionRestrictionService
    });

  const regionRestrictionIndex =
    resolveRegionRestrictionIndex({
      safeOptions,
      sourceContext,
      frame,
      environment,
      regionRestrictionService
    });

  const regionRestrictionActive =
    resolveRegionRestrictionActive({
      safeOptions,
      sourceContext,
      frame,
      environment,
      regionRestrictionDiagnostics,
      regionRestrictionService
    });

  const movementContext =
    Object.freeze({
    [
      PREPARED_STANDARD_MOVEMENT_CONTEXT
    ]:
      true,

    environment:
      environment ??
      null,

    speciesProfiler,

    sceneRect:
      sceneRect ??
      null,

    bounds:
      bounds ??
      null,

    deltaMS,

    deltaSeconds:
      firstPresentCandidate([
        safeOptions.deltaSeconds,
        sourceContext.deltaSeconds,
        frame?.deltaSeconds
      ]) ??
      (
        Number.isFinite(
          Number(
            deltaMS
          )
        )
          ? Number(
              deltaMS
            ) / 1000
          : 0
      ),

    mode:
      safeOptions.mode ??
      sourceContext.mode ??
      null,

    localNavigationMode:
      safeOptions.localNavigationMode ??
      sourceContext.localNavigationMode ??
      sourceContext.navigationMode ??
      null,

    speedPxPerSecond:
      safeOptions.speedPxPerSecond ??
      sourceContext.speedPxPerSecond ??
      null,

    rotation:
      safeOptions.rotation ??
      sourceContext.rotation ??
      null,

    movementConfiguration:
      resolveMovementConfiguration(
        {
          ...sourceContext,
          ...safeOptions
        },
        null
      ),

    regionRestrictionIndex:
      regionRestrictionIndex ??
      null,

    regionRestrictionDiagnostics:
      regionRestrictionDiagnostics ??
      null,

    regionRestrictionActive,

    isMovementPointAllowed:
      resolveMovementPointPredicate({
        safeOptions,
        sourceContext,
        frame,
        environment,
        regionRestrictionService
      }),

    sampleAllowedRegionPoint:
      resolveAllowedRegionSampler({
        safeOptions,
        sourceContext,
        frame,
        environment,
        regionRestrictionService
      }),

    wallSegments,

    wallPolicy,

    wallGeometryRevision:
      firstPresentCandidate([
        safeOptions.wallGeometryRevision,
        sourceContext.wallGeometryRevision,
        frame?.wallGeometryRevision,
        sourceContext.wallContextSnapshot?.wallGeometryRevision,
        sourceContext.wallGeometry?.revision,
        sourceContext.wallGeometry?.wallGeometryRevision,
        sourceContext.population?.wallGeometryRevision,
        sourceContext.population?.wallContextSnapshot?.wallGeometryRevision,
        frame?.population?.wallContextSnapshot?.wallGeometryRevision,
        environment?.wallGeometryRevision,
        sourceContext.runtime?.wallGeometry?.revision,
        sourceContext.runtime?.wallGeometryRevision,
        sourceContext.runtime?.wallRevision
      ])
  });

  completeMovementProfilerDetail(
    speciesProfiler,
    "movementContextBuild",
    profileStartedAt
  );

  return movementContext;
}

/**
 * Resolve the standard movement wall segment collection.
 *
 * @param {object} [context={}] - Generic update context.
 * @param {object} [options={}] - Resolver options.
 * @returns {readonly object[]} Candidate movement wall segments.
 */
export function resolveStandardMovementWallSegments(
  context = {},
  options = {}
) {
  const safeContext =
    normaliseIntent(
      context
    );

  const safeOptions =
    normaliseIntent(
      options
    );

  const wallPolicy =
    safeOptions.wallPolicy ??
    resolveStandardMovementWallPolicy(
      safeContext,
      safeOptions
    );

  if (
    wallPolicy !==
    "respect"
  ) {
    return [];
  }

  return resolveStandardWallSegmentCandidates(
    safeContext,
    safeOptions
  );
}

/**
 * Resolve a raw movement wall segment candidate collection without applying
 * the active wall policy.
 *
 * @param {object} [context={}] - Generic update context.
 * @param {object} [options={}] - Resolver options.
 * @returns {readonly object[]} Candidate movement wall segments.
 */
export function resolveStandardWallSegmentCandidates(
  context = {},
  options = {}
) {
  const safeContext =
    normaliseIntent(
      context
    );

  const safeOptions =
    normaliseIntent(
      options
    );

  if (
    Object.prototype.hasOwnProperty.call(
      safeOptions,
      "wallSegments"
    ) &&
    Array.isArray(
      safeOptions.wallSegments
    )
  ) {
    return safeOptions.wallSegments;
  }

  const frame =
    safeOptions.frame ??
    resolveAmbientCrittersFrame(
      safeContext
    );

  const environment =
    safeOptions.environment ??
    resolveStandardMovementEnvironment(
      safeContext,
      frame
    );

  const requireNonEmpty =
    safeOptions.requireNonEmpty !==
    false;

  let candidate =
    resolveArrayCandidateOrNull(
      [
        safeContext.wallSegments,
        frame?.wallSegments,
        safeContext.wallContextSnapshot?.wallSegments,
        safeContext.wallGeometry?.wallSegments,
        safeContext.wallGeometry?.segments,
        safeContext.wallGeometry?.blockingWallSegments,
        safeContext.wallGeometry?.blockingSegments
      ],
      {
        requireNonEmpty
      }
    );

  if (candidate) {
    return candidate;
  }

  const seenOwners =
    new Set();

  const resolveOwner =
    (
      owner
    ) => {
      if (
        !owner ||
        typeof owner !==
          "object" ||
        seenOwners.has(
          owner
        )
      ) {
        return null;
      }

      seenOwners.add(
        owner
      );

      return resolveMovementWallSegmentsFromOwner(
        owner,
        {
          requireNonEmpty
        }
      );
    };

  candidate =
    resolveOwner(
      safeContext.environment
    );

  if (candidate) {
    return candidate;
  }

  candidate =
    resolveOwner(
      environment
    );

  if (candidate) {
    return candidate;
  }

  candidate =
    resolveArrayCandidateOrNull(
      [
        safeContext.population?.wallSegments,
        safeContext.population?.wallContextSnapshot?.wallSegments
      ],
      {
        requireNonEmpty
      }
    );

  if (candidate) {
    return candidate;
  }

  candidate =
    resolveOwner(
      safeContext.population?.environment
    );

  if (candidate) {
    return candidate;
  }

  candidate =
    resolveArrayCandidateOrNull(
      [
        frame?.population?.wallSegments,
        frame?.population?.wallContextSnapshot?.wallSegments
      ],
      {
        requireNonEmpty
      }
    );

  if (candidate) {
    return candidate;
  }

  candidate =
    resolveOwner(
      frame?.population?.environment
    );

  if (candidate) {
    return candidate;
  }

  candidate =
    resolveArrayCandidateOrNull(
      [
        safeContext.runtime?.wallSegments,
        safeContext.runtime?.blockingWallSegments,
        safeContext.runtime?.blockingSegments,
        safeContext.runtime?.wallState?.wallSegments,
        safeContext.runtime?.wallState?.segments,
        safeContext.runtime?.wallGeometry?.segments,
        safeContext.runtime?.wallGeometry?.wallSegments,
        safeContext.runtime?.wallGeometry?.blockingWallSegments,
        safeContext.runtime?.wallGeometry?.blockingSegments
      ],
      {
        requireNonEmpty
      }
    );

  return candidate ??
    [];
}

/**
 * Resolve the standard wall policy used by movement.
 *
 * @param {object} [context={}] - Generic update context.
 * @param {object} [options={}] - Resolver options.
 * @returns {"respect"|"ignore"} Movement wall policy.
 */
export function resolveStandardMovementWallPolicy(
  context = {},
  options = {}
) {
  const safeContext =
    normaliseIntent(
      context
    );

  const safeOptions =
    normaliseIntent(
      options
    );

  const frame =
    safeOptions.frame ??
    resolveAmbientCrittersFrame(
      safeContext
    );

  const environment =
    safeOptions.environment ??
    resolveStandardMovementEnvironment(
      safeContext,
      frame
    );

  const candidates = [
    safeOptions.wallPolicy,
    safeContext.wallPolicy,
    safeContext.environment?.wallPolicy,
    environment?.wallPolicy,
    safeContext.population?.wallPolicy,
    safeContext.population?.configuration?.wallPolicy,
    frame?.wallPolicy,
    frame?.population?.wallPolicy,
    frame?.population?.configuration?.wallPolicy,
    safeContext.runtime?.activeSceneConfiguration?.wallPolicy,
    safeContext.runtime?.activeConfiguration?.wallPolicy,
    safeContext.runtime?.sceneConfiguration?.wallPolicy,
    safeContext.runtime?.wallPolicy
  ];

  for (
    const candidate of
    candidates
  ) {
    const policy =
      normaliseWallPolicy(
        candidate
      );

    if (policy) {
      return policy;
    }
  }

  return normaliseWallPolicy(
    safeOptions.defaultWallPolicy
  ) ??
    DEFAULT_STANDARD_WALL_POLICY;
}

/**
 * Resolve cached vision/occlusion wall segments from standard context owners.
 *
 * @param {object} [context={}] - Generic update context.
 * @param {object} [options={}] - Resolver options.
 * @returns {readonly object[]} Candidate vision wall segments.
 */
export function resolveStandardVisionWallSegments(
  context = {},
  options = {}
) {
  const safeContext =
    normaliseIntent(
      context
    );

  const safeOptions =
    normaliseIntent(
      options
    );

  if (
    Object.prototype.hasOwnProperty.call(
      safeOptions,
      "visionWallSegments"
    ) &&
    Array.isArray(
      safeOptions.visionWallSegments
    )
  ) {
    return safeOptions.visionWallSegments;
  }

  const frame =
    safeOptions.frame ??
    resolveAmbientCrittersFrame(
      safeContext
    );

  const environment =
    safeOptions.environment ??
    resolveStandardMovementEnvironment(
      safeContext,
      frame
    );

  const visionSegments =
    resolveArrayCandidate(
      [
        safeContext.lightOcclusionWallSegments,
        safeContext.visionWallSegments,
        safeContext.threatOcclusionWallSegments,
        safeContext.sightWallSegments,
        safeContext.occlusionWallSegments,
        frame?.lightOcclusionWallSegments,
        frame?.visionWallSegments,
        frame?.threatOcclusionWallSegments,
        frame?.sightWallSegments,
        frame?.occlusionWallSegments,
        safeContext.wallContextSnapshot?.visionWallSegments,
        safeContext.wallContextSnapshot?.threatOcclusionWallSegments,
        safeContext.wallGeometry?.visionWallSegments,
        safeContext.wallGeometry?.threatOcclusionWallSegments,
        safeContext.wallGeometry?.sightWallSegments,
        safeContext.wallGeometry?.occlusionWallSegments,
        safeContext.environment?.lightOcclusionWallSegments,
        safeContext.environment?.visionWallSegments,
        safeContext.environment?.threatOcclusionWallSegments,
        safeContext.environment?.sightWallSegments,
        safeContext.environment?.occlusionWallSegments,
        safeContext.environment?.walls?.vision,
        safeContext.environment?.walls?.threatOcclusion,
        typeof safeContext.environment?.getVisionWalls ===
          "function"
          ? safeContext.environment.getVisionWalls()
          : null,
        typeof safeContext.environment?.getThreatOcclusionWalls ===
          "function"
          ? safeContext.environment.getThreatOcclusionWalls()
          : null,
        environment?.lightOcclusionWallSegments,
        environment?.visionWallSegments,
        environment?.threatOcclusionWallSegments,
        environment?.sightWallSegments,
        environment?.occlusionWallSegments,
        environment?.walls?.vision,
        environment?.walls?.threatOcclusion,
        typeof environment?.getVisionWalls ===
          "function"
          ? environment.getVisionWalls()
          : null,
        typeof environment?.getThreatOcclusionWalls ===
          "function"
          ? environment.getThreatOcclusionWalls()
          : null,
        safeContext.population?.lightOcclusionWallSegments,
        safeContext.population?.visionWallSegments,
        safeContext.population?.threatOcclusionWallSegments,
        safeContext.population?.wallContextSnapshot?.visionWallSegments,
        safeContext.population?.wallContextSnapshot?.threatOcclusionWallSegments,
        safeContext.population?.environment?.visionWallSegments,
        safeContext.population?.environment?.threatOcclusionWallSegments,
        safeContext.population?.environment?.walls?.vision,
        safeContext.population?.environment?.walls?.threatOcclusion,
        typeof safeContext.population?.environment?.getVisionWalls ===
          "function"
          ? safeContext.population.environment.getVisionWalls()
          : null,
        typeof safeContext.population?.environment?.getThreatOcclusionWalls ===
          "function"
          ? safeContext.population.environment.getThreatOcclusionWalls()
          : null,
        frame?.population?.visionWallSegments,
        frame?.population?.threatOcclusionWallSegments,
        frame?.population?.wallContextSnapshot?.visionWallSegments,
        frame?.population?.wallContextSnapshot?.threatOcclusionWallSegments,
        frame?.population?.environment?.visionWallSegments,
        frame?.population?.environment?.threatOcclusionWallSegments,
        frame?.population?.environment?.walls?.vision,
        frame?.population?.environment?.walls?.threatOcclusion,
        typeof frame?.population?.environment?.getVisionWalls ===
          "function"
          ? frame.population.environment.getVisionWalls()
          : null,
        typeof frame?.population?.environment?.getThreatOcclusionWalls ===
          "function"
          ? frame.population.environment.getThreatOcclusionWalls()
          : null,
        safeContext.runtime?.lightOcclusionWallSegments,
        safeContext.runtime?.visionWallSegments,
        safeContext.runtime?.threatOcclusionWallSegments,
        safeContext.runtime?.wallState?.visionWallSegments,
        safeContext.runtime?.wallState?.threatOcclusionWallSegments,
        safeContext.runtime?.wallGeometry?.visionWallSegments,
        safeContext.runtime?.wallGeometry?.threatOcclusionWallSegments,
        safeContext.runtime?.wallGeometry?.sightWallSegments,
        safeContext.runtime?.wallGeometry?.occlusionWallSegments
      ],
      {
        requireNonEmpty:
          safeOptions.requireNonEmpty ===
          true
      }
    );

  if (
    visionSegments.length >
      0 ||
    safeOptions.fallbackToMovementWalls !==
      true
  ) {
    return visionSegments;
  }

  return resolveStandardWallSegmentCandidates(
    safeContext,
    {
      ...safeOptions,
      frame,
      environment,
      requireNonEmpty:
        true
    }
  );
}

/**
 * Resolve the movement environment from standard context owners.
 *
 * @param {object} [context={}] - Generic update context.
 * @param {object|null} [frame=null] - Resolved frame.
 * @returns {object|null} Population movement environment.
 */
export function resolveStandardMovementEnvironment(
  context = {},
  frame = null
) {
  const safeContext =
    normaliseIntent(
      context
    );

  const frameContext =
    frame ??
    resolveAmbientCrittersFrame(
      safeContext
    );

  const directEnvironment =
    firstStandardMovementEnvironmentCandidate([
      safeContext,
      safeContext.environment,
      frameContext?.environment,
      safeContext.runtime?.environment
    ]);

  if (directEnvironment) {
    return directEnvironment;
  }

  return resolvePopulationEnvironmentReference(
    safeContext.population,
    frameContext?.population,
    {
      environment:
        safeContext.runtime?.environment ??
        null
    }
  );
}

function firstStandardMovementEnvironmentCandidate(
  candidates
) {
  if (
    !Array.isArray(
      candidates
    )
  ) {
    return null;
  }

  for (
    const candidate of
    candidates
  ) {
    if (
      isStandardMovementEnvironmentCandidate(
        candidate
      )
    ) {
      return candidate;
    }
  }

  return null;
}

function isStandardMovementEnvironmentCandidate(
  candidate
) {
  return Boolean(
    isPlainObjectCandidate(
      candidate
    ) &&
    (
      typeof candidate.getMovementWalls ===
        "function" ||
      typeof candidate.getVisionWalls ===
        "function" ||
      typeof candidate.getRegionRestrictionIndex ===
        "function" ||
      typeof candidate.isRegionRestrictionActive ===
        "function" ||
      typeof candidate.isMovementPointAllowed ===
        "function" ||
      typeof candidate.isPointAllowedByRegionRestriction ===
        "function" ||
      typeof candidate.sampleAllowedRegionPoint ===
        "function" ||
      isPlainObjectCandidate(
        candidate.walls
      ) ||
      Array.isArray(
        candidate.wallSegments
      )
    )
  );
}

function resolveStandardMovementServices(
  context,
  frame,
  environment
) {
  return resolvePopulationServicesReference(
    context,
    frame,
    context.population,
    frame?.population,
    {
      services:
        context.runtime?.services ??
        null
    },
    {
      services:
        environment?.services ??
        null
    }
  );
}

function resolveRegionRestrictionDiagnostics({
  safeOptions,
  sourceContext,
  frame,
  environment,
  regionRestrictionService
}) {
  const directCandidate =
    firstPresentCandidate([
      safeOptions.regionRestrictionDiagnostics,
      sourceContext.regionRestrictionDiagnostics,
      frame?.regionRestrictionDiagnostics
    ]);

  if (
    directCandidate !==
      undefined &&
    directCandidate !==
      null
  ) {
    return directCandidate;
  }

  if (
    typeof environment?.getRegionRestrictionDiagnostics ===
      "function"
  ) {
    const candidate =
      environment.getRegionRestrictionDiagnostics();

    if (
      candidate !==
        undefined &&
      candidate !==
        null
    ) {
      return candidate;
    }
  }

  if (
    environment?.regionRestrictionDiagnostics !==
      undefined &&
    environment?.regionRestrictionDiagnostics !==
      null
  ) {
    return environment.regionRestrictionDiagnostics;
  }

  if (
    typeof regionRestrictionService?.getDiagnostics ===
      "function"
  ) {
    const candidate =
      regionRestrictionService.getDiagnostics();

    if (
      candidate !==
        undefined &&
      candidate !==
        null
    ) {
      return candidate;
    }
  }

  return regionRestrictionService
    ?.regionRestrictionDiagnostics ??
    null;
}

function resolveRegionRestrictionIndex({
  safeOptions,
  sourceContext,
  frame,
  environment,
  regionRestrictionService
}) {
  const directCandidate =
    firstPresentCandidate([
      safeOptions.regionRestrictionIndex,
      sourceContext.regionRestrictionIndex,
      frame?.regionRestrictionIndex,
      sourceContext.population?.regionRestrictionIndex
    ]);

  if (
    directCandidate !==
      undefined &&
    directCandidate !==
      null
  ) {
    return directCandidate;
  }

  if (
    typeof environment?.getRegionRestrictionIndex ===
      "function"
  ) {
    const candidate =
      environment.getRegionRestrictionIndex();

    if (
      candidate !==
        undefined &&
      candidate !==
        null
    ) {
      return candidate;
    }
  }

  if (
    environment?.regionRestrictionIndex !==
      undefined &&
    environment?.regionRestrictionIndex !==
      null
  ) {
    return environment.regionRestrictionIndex;
  }

  if (
    typeof regionRestrictionService?.getRegionRestrictionIndex ===
      "function"
  ) {
    const candidate =
      regionRestrictionService.getRegionRestrictionIndex();

    if (
      candidate !==
        undefined &&
      candidate !==
        null
    ) {
      return candidate;
    }
  }

  return firstPresentCandidate([
    regionRestrictionService?.regionRestrictionIndex,
    sourceContext.runtime?.regionRestrictionIndex
  ]) ??
    null;
}

function resolveRegionRestrictionActive({
  safeOptions,
  sourceContext,
  frame,
  environment,
  regionRestrictionDiagnostics,
  regionRestrictionService
}) {
  const directCandidate =
    firstPresentCandidate([
      safeOptions.regionRestrictionActive,
      sourceContext.regionRestrictionActive,
      frame?.regionRestrictionActive
    ]);

  if (
    directCandidate !==
      undefined &&
    directCandidate !==
      null
  ) {
    return directCandidate ===
      true;
  }

  if (
    typeof environment?.isRegionRestrictionActive ===
      "function"
  ) {
    const candidate =
      environment.isRegionRestrictionActive();

    if (
      candidate !==
        undefined &&
      candidate !==
        null
    ) {
      return candidate ===
        true;
    }
  }

  if (
    regionRestrictionDiagnostics?.active !==
      undefined &&
    regionRestrictionDiagnostics?.active !==
      null
  ) {
    return regionRestrictionDiagnostics.active ===
      true;
  }

  if (
    typeof regionRestrictionService?.isRegionRestrictionActive ===
      "function"
  ) {
    return regionRestrictionService.isRegionRestrictionActive() ===
      true;
  }

  return false;
}

function resolveMovementPointPredicate({
  safeOptions,
  sourceContext,
  frame,
  environment,
  regionRestrictionService
}) {
  const directCandidate =
    firstFunctionCandidate([
      safeOptions.isMovementPointAllowed,
      sourceContext.isMovementPointAllowed,
      frame?.isMovementPointAllowed
    ]);

  if (directCandidate) {
    return directCandidate;
  }

  const nativePredicate = createPopulationRegionMovementPredicate(environment);
  if (nativePredicate) return nativePredicate;

  if (
    typeof environment?.isMovementPointAllowed ===
      "function"
  ) {
    return environment.isMovementPointAllowed.bind(
      environment
    );
  }

  if (
    typeof environment?.isPointAllowedByRegionRestriction ===
      "function"
  ) {
    return environment.isPointAllowedByRegionRestriction.bind(
      environment
    );
  }

  if (
    typeof regionRestrictionService?.isMovementPointAllowed ===
      "function"
  ) {
    return regionRestrictionService.isMovementPointAllowed.bind(
      regionRestrictionService
    );
  }

  if (
    typeof regionRestrictionService?.isPointAllowed ===
      "function"
  ) {
    return regionRestrictionService.isPointAllowed.bind(
      regionRestrictionService
    );
  }

  return null;
}

function resolveAllowedRegionSampler({
  safeOptions,
  sourceContext,
  frame,
  environment,
  regionRestrictionService
}) {
  const directCandidate =
    firstFunctionCandidate([
      safeOptions.sampleAllowedRegionPoint,
      sourceContext.sampleAllowedRegionPoint,
      frame?.sampleAllowedRegionPoint
    ]);

  if (directCandidate) {
    return directCandidate;
  }

  if (
    typeof environment?.sampleAllowedRegionPoint ===
      "function"
  ) {
    return environment.sampleAllowedRegionPoint.bind(
      environment
    );
  }

  if (
    typeof regionRestrictionService?.sampleAllowedRegionPoint ===
      "function"
  ) {
    return regionRestrictionService.sampleAllowedRegionPoint.bind(
      regionRestrictionService
    );
  }

  return null;
}

function resolveMovementWallSegmentsFromOwner(
  owner,
  {
    requireNonEmpty = true
  } = {}
) {
  const directCandidate =
    resolveArrayCandidateOrNull(
      [
        owner?.wallSegments,
        owner?.wallContextSnapshot?.wallSegments,
        owner?.walls?.movement
      ],
      {
        requireNonEmpty
      }
    );

  if (directCandidate) {
    return directCandidate;
  }

  if (
    typeof owner?.getMovementWalls !==
      "function"
  ) {
    return null;
  }

  return resolveArrayCandidateOrNull(
    [
      owner.getMovementWalls()
    ],
    {
      requireNonEmpty
    }
  );
}

function resolveArrayCandidateOrNull(
  candidates,
  {
    requireNonEmpty = true
  } = {}
) {
  if (
    !Array.isArray(
      candidates
    )
  ) {
    return null;
  }

  for (
    const candidate of
    candidates
  ) {
    if (
      !Array.isArray(
        candidate
      )
    ) {
      continue;
    }

    if (
      requireNonEmpty &&
      candidate.length <=
        0
    ) {
      continue;
    }

    return candidate;
  }

  return null;
}

function resolveArrayCandidate(
  candidates,
  {
    requireNonEmpty = true
  } = {}
) {
  if (
    !Array.isArray(
      candidates
    )
  ) {
    return [];
  }

  for (
    const candidate of
    candidates
  ) {
    if (
      !Array.isArray(
        candidate
      )
    ) {
      continue;
    }

    if (
      requireNonEmpty &&
      candidate.length <=
        0
    ) {
      continue;
    }

    return candidate;
  }

  return [];
}

function firstFunctionCandidate(
  candidates
) {
  if (
    !Array.isArray(
      candidates
    )
  ) {
    return null;
  }

  for (
    const candidate of
    candidates
  ) {
    if (
      typeof candidate ===
      "function"
    ) {
      return candidate;
    }
  }

  return null;
}

function normaliseWallPolicy(
  value
) {
  if (
    typeof value !==
    "string"
  ) {
    return null;
  }

  switch (
    value.trim()
  ) {
    case "respect":
      return "respect";

    case "ignore":
      return "ignore";

    default:
      return null;
  }
}

/**
 * Determine whether one prepared context can be reused for the requested
 * environment.
 *
 * A caller may deliberately override the environment. In that case the
 * prepared context is valid only when it was built for the same environment.
 *
 * @param {unknown} candidate - Candidate prepared context.
 * @param {object|null} environment - Requested environment.
 * @returns {boolean} True when the context can be passed straight through.
 */
function canReusePreparedMovementContext(
  candidate,
  environment
) {
  if (
    !isPreparedStandardMovementContext(
      candidate
    )
  ) {
    return false;
  }

  const requestedEnvironment =
    environment ??
    null;

  if (!requestedEnvironment) {
    return true;
  }

  return candidate.environment ===
    requestedEnvironment;
}

/**
 * Normalise optional movement intent.
 *
 * @param {unknown} intent - Candidate intent.
 * @returns {object} Plain intent object.
 */
function normaliseIntent(
  intent
) {
  return isPlainObjectCandidate(
    intent
  )
    ? intent
    : {};
}

/**
 * Resolve movement configuration from an intent or critter.
 *
 * @param {object} intent - Movement intent.
 * @param {object|null} critter - Mutable critter state.
 * @returns {object} Movement configuration candidate.
 */
function resolveMovementConfiguration(
  intent,
  critter
) {
  return (
    intent.movementConfiguration ??
    intent.configuration ??
    intent.preset ??
    critter?.movementConfiguration ??
    critter?.preset ??
    {}
  );
}

/**
 * Convert one candidate value into a movement service when possible.
 *
 * @param {unknown} candidate - Candidate service or service owner.
 * @returns {object|null} Movement service or null.
 */
function normaliseMovementServiceCandidate(
  candidate
) {
  if (
    isMovementServiceCandidate(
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

  return firstMovementServiceCandidate([
    candidate.movement,
    candidate.movementService,
    resolvePopulationServicesReference(
      candidate
    )?.movement
  ]);
}

/**
 * Convert one candidate value into a movement environment when possible.
 *
 * @param {unknown} candidate - Candidate environment or owner.
 * @returns {object|null} Movement environment or null.
 */
function normaliseMovementEnvironmentCandidate(
  candidate
) {
  if (
    isMovementEnvironmentCandidate(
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

  const environment =
    resolvePopulationEnvironmentReference(
      candidate
    );

  return isMovementEnvironmentCandidate(
    environment
  )
    ? environment
    : null;
}

/**
 * Return the first candidate that behaves like a movement service.
 *
 * @param {readonly unknown[]} candidates - Candidate services.
 * @returns {object|null} Movement service or null.
 */
function firstMovementServiceCandidate(
  candidates
) {
  if (
    !Array.isArray(
      candidates
    )
  ) {
    return null;
  }

  for (
    const candidate of
    candidates
  ) {
    if (
      isMovementServiceCandidate(
        candidate
      )
    ) {
      return candidate;
    }
  }

  return null;
}

/**
 * Determine whether a value exposes the movement service surface.
 *
 * @param {unknown} candidate - Candidate service.
 * @returns {boolean} True when candidate can act as a movement service.
 */
function isMovementServiceCandidate(
  candidate
) {
  return Boolean(
    isPlainObjectCandidate(
      candidate
    ) &&
      (
        typeof candidate.resolve ===
          "function" ||
        typeof candidate.updateWandering ===
          "function" ||
        typeof candidate.createMovementContext ===
          "function"
      )
  );
}

/**
 * Determine whether a value exposes movement environment methods.
 *
 * @param {unknown} candidate - Candidate environment.
 * @returns {boolean} True when candidate can provide movement context.
 */
function isMovementEnvironmentCandidate(
  candidate
) {
  return Boolean(
    isPlainObjectCandidate(
      candidate
    ) &&
      (
        typeof candidate.getMovementWalls ===
          "function"
      )
  );
}


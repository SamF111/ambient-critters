// scripts/runtime/population/PopulationServices.js

import {
  MovementResolver
} from "../../simulation/movement/MovementResolver.js";

import {
  TrailService
} from "../../simulation/trails/TrailService.js";

import {
  EcologyService
} from "../../simulation/ecology/EcologyService.js";

import {
  RenderLayerService
} from "../../rendering/renderer/layers/RenderLayerService.js";

import {
  SquashingService
} from "../../interactions/squashing/SquashingService.js";


import {
  PopulationResourceCacheService
} from "./PopulationResourceCacheService.js";

import {
  CritterDecisionScheduler
} from "./CritterDecisionScheduler.js";

import {
  WallOcclusionService
} from "../../simulation/perception/WallOcclusionService.js";

import {
  createRegionRestrictionDiagnostics,
  isPointAllowedByRegionRestriction,
  isPointSpawnableByRegionRestriction,
  samplePointAllowedByRegionRestriction,
  samplePointInTaggedRegions
} from "../../spatial/regionRestrictionIndex.js";

import {
  normaliseRegionRoleTags
} from "../../config/regionTagConfiguration.js";

import {
  createDiagnosticsSnapshot,
  isPlainObjectCandidate,
  resolvePopulationEnvironmentReference
} from "../runtimeReferences.js";

/**
 * Purpose
 *
 * PopulationServices groups the stable capability objects owned by one
 * CritterPopulation. It exists so critter controllers can ask for movement,
 * trails, render policy, and future services through a small
 * object instead of receiving unrelated feature variables through procedural
 * context chains.
 */

/**
 * Service collection for one rendered critter population.
 */
export class PopulationServices {
  /**
   * @param {object} [options={}] - Service options.
   * @param {object|null} [options.population=null] - Owning population.
   * @param {object|null} [options.runtime=null] - Ambient Critters runtime.
   * @param {object|null} [options.environment=null] - Population environment.
   * @param {object|null} [options.sharedState=null] - Shared population state.
   * @param {object|null} [options.movement=null] - Movement service override.
   * @param {object|null} [options.trails=null] - Trail service override.
   * @param {object|null} [options.ecology=null] - Ecology service override.
   * @param {object|null} [options.renderLayer=null] - Render service override.
   * @param {object|null} [options.squashing=null] - Squashing override.
   * @param {object|null} [options.resources=null] - Resource-cache override.
   * @param {object|null} [options.decisions=null] - Decision-scheduler override.
   * @param {object|null} [options.occlusion=null] - Wall-occlusion override.
 * @param {object|null} [options.regionRestrictions=null]
 *   Region restriction service override.
   * @param {Function|object|null} [options.random=null] - Random service.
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
      null;

    this.environment =
      resolvePopulationEnvironmentReference(
        safeOptions
      );

    this.sharedState =
      safeOptions.sharedState ??
      safeOptions.sharedPopulationState ??
      safeOptions.population?.sharedState ??
      null;

    this.random =
      safeOptions.random ??
      null;

    this.resources =
      safeOptions.resources ??
      new PopulationResourceCacheService();

    this.decisions =
      safeOptions.decisions ??
      new CritterDecisionScheduler();

    this.occlusion =
      safeOptions.occlusion ??
      new WallOcclusionService();

    this.movement =
      safeOptions.movement ??
      new MovementResolver({
        population:
          this.population,

        environment:
          this.environment
      });

    this.trails =
      safeOptions.trails ??
      new TrailService({
        population:
          this.population,

        runtime:
          this.runtime,

        sharedState:
          this.sharedState
      });

    this.ecology =
      safeOptions.ecology ??
      new EcologyService({
        population:
          this.population,

        runtime:
          this.runtime,

        environment:
          this.environment
      });

    this.regionRestrictions =
      safeOptions.regionRestrictions ??
      new RegionRestrictionService({
        population:
          this.population,

        runtime:
          this.runtime,

        environment:
          this.environment
      });

    this.renderLayer =
      safeOptions.renderLayer ??
      new RenderLayerService({
        population:
          this.population,

        environment:
          this.environment
      });

    this.squashing =
      safeOptions.squashing ??
      new SquashingService({
        population:
          this.population,

        runtime:
          this.runtime
      });

    Object.seal(
      this
    );
  }

  /**
   * Attach a replacement population.
   *
   * @param {object|null} population - Owning population.
   * @returns {object|null} Attached population.
   */
  setPopulation(
    population
  ) {
    this.population =
      population ??
      null;

    return this.population;
  }

  /**
   * Return service diagnostics.
   *
   * @returns {Readonly<object>} Diagnostic snapshot.
   */
  getDiagnostics() {
    return Object.freeze({
      resources:
        createDiagnosticsSnapshot(
          this.resources
        ),

      decisions:
        createDiagnosticsSnapshot(
          this.decisions
        ),

      occlusion:
        createDiagnosticsSnapshot(
          this.occlusion
        ),

      movement:
        createDiagnosticsSnapshot(
          this.movement
        ),

      trails:
        createDiagnosticsSnapshot(
          this.trails
        ),

      ecology:
        createDiagnosticsSnapshot(
          this.ecology
        ),

      regionRestrictions:
        createDiagnosticsSnapshot(
          this.regionRestrictions
        ),

      renderLayer:
        createDiagnosticsSnapshot(
          this.renderLayer
        ),

      squashing:
        createDiagnosticsSnapshot(
          this.squashing
        ),

      hasRandom:
        Boolean(
          this.random
        )
    });
  }
}

/**
 * Service wrapper around the population's Region restriction environment.
 *
 * The environment owns the preferred immutable spatial index. This service also
 * keeps a runtime fallback because species placement can run while population
 * objects are still being rebuilt, and a stale service reference may otherwise
 * mask the freshly built environment index.
 */
class RegionRestrictionService {
  /**
   * @param {object} [options={}] - Service options.
   * @param {object|null} [options.population=null] - Owning population.
   * @param {object|null} [options.runtime=null] - Ambient Critters runtime.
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

    this.runtime =
      safeOptions.runtime ??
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
   * Resolve the most current Region restriction index available to this
   * service.
   *
   * The current render pass stores the index on the environment and also stamps
   * it onto runtime.populationRegionRestrictionIndex before species state
   * creation begins. Checking both places prevents an inert service object from
   * accidentally turning an active restriction into "allow everything".
   *
   * @returns {Readonly<object>|null} Region restriction index or null.
   */
  getRegionRestrictionIndex() {
    if (
      typeof this.environment?.getRegionRestrictionIndex ===
        "function"
    ) {
      const environmentIndex =
        this.environment.getRegionRestrictionIndex();

      if (
        isRegionRestrictionIndexCandidate(
          environmentIndex
        )
      ) {
        return environmentIndex;
      }
    }

    if (
      isRegionRestrictionIndexCandidate(
        this.environment?.regionRestrictionIndex
      )
    ) {
      return this.environment.regionRestrictionIndex;
    }

    const populationEnvironment =
      this.population?.environment ??
      null;

    if (
      typeof populationEnvironment?.getRegionRestrictionIndex ===
        "function"
    ) {
      const populationIndex =
        populationEnvironment.getRegionRestrictionIndex();

      if (
        isRegionRestrictionIndexCandidate(
          populationIndex
        )
      ) {
        return populationIndex;
      }
    }

    if (
      isRegionRestrictionIndexCandidate(
        populationEnvironment?.regionRestrictionIndex
      )
    ) {
      return populationEnvironment.regionRestrictionIndex;
    }

    if (
      isRegionRestrictionIndexCandidate(
        this.runtime?.populationRegionRestrictionIndex
      )
    ) {
      return this.runtime.populationRegionRestrictionIndex;
    }

    if (
      isRegionRestrictionIndexCandidate(
        this.runtime?.regionRestrictions?.index
      )
    ) {
      return this.runtime.regionRestrictions.index;
    }

    if (
      isRegionRestrictionIndexCandidate(
        this.runtime?.regionRestrictionIndex
      )
    ) {
      return this.runtime.regionRestrictionIndex;
    }

    return null;
  }

  /**
   * Determine whether Region restrictions are active.
   *
   * @returns {boolean} True when point checks should constrain behaviour.
   */
  isActive() {
    if (
      typeof this.environment?.isRegionRestrictionActive ===
        "function"
    ) {
      return this.environment.isRegionRestrictionActive();
    }

    const diagnostics =
      this.getDiagnostics();

    return diagnostics.active ===
      true;
  }

  /**
   * Determine whether one world-space point is allowed.
   *
   * Runtime and species code call Region restriction services in both supported
   * shapes: isPointAllowed({ x, y }) and isPointAllowed(x, y). Normalise the
   * point at the service boundary so point-object callers receive the same
   * answer as numeric callers.
   *
   * @param {number|object} xOrPoint - X coordinate or point-like object.
   * @param {number} [yValue] - Y coordinate when xOrPoint is numeric.
   * @returns {boolean} True when the point is allowed.
   */
  isPointAllowed(
    xOrPoint,
    yValue
  ) {
    const point =
      normaliseRegionRestrictionPointArguments(
        xOrPoint,
        yValue
      );

    if (!point) {
      return false;
    }

    const index =
      this.getRegionRestrictionIndex();

    if (index) {
      return isPointAllowedByRegionRestriction(
        index,
        point.x,
        point.y
      );
    }

    if (
      typeof this.environment?.isPointAllowedByRegionRestriction ===
        "function"
    ) {
      return this.environment.isPointAllowedByRegionRestriction(
        point.x,
        point.y
      );
    }

    return true;
  }

  /**
   * Determine whether one movement point is allowed.
   *
   * @param {number|object} xOrPoint - X coordinate or point-like object.
   * @param {number} [yValue] - Y coordinate when xOrPoint is numeric.
   * @returns {boolean} True when the movement point is allowed.
   */
  isMovementPointAllowed(
    xOrPoint,
    yValue
  ) {
    return this.isPointAllowed(
      xOrPoint,
      yValue
    );
  }

  /**
   * Sample one allowed Region point from the current restriction index.
   *
   * @param {object} [options={}] - Sampling options.
   * @returns {{x:number,y:number}|null} Sampled point or null.
   */
  sampleAllowedRegionPoint(
    options = {}
  ) {
    if (
      typeof this.environment?.sampleAllowedRegionPoint ===
        "function"
    ) {
      return this.environment.sampleAllowedRegionPoint(
        options
      );
    }

    const index =
      this.getRegionRestrictionIndex();

    if (!index) {
      return null;
    }

    const safeOptions =
      isPlainObjectCandidate(
        options
      )
        ? options
        : {};

    return samplePointAllowedByRegionRestriction({
      index,

      random:
        typeof safeOptions.random ===
          "function"
          ? safeOptions.random
          : Math.random,

      sceneRect:
        safeOptions.sceneRect ??
        this.environment?.bounds ??
        this.environment?.sceneRect ??
        null,

      maximumAttempts:
        Number.isInteger(
          safeOptions.maximumAttempts
        ) &&
        safeOptions.maximumAttempts > 0
          ? safeOptions.maximumAttempts
          : 64
    });
  }

  /**
   * Sample one point from this population's configured spawn Region tags.
   *
   * @param {object} [options={}] - Sampling options.
   * @returns {{x:number,y:number,regionId:string|null,regionName:string|null,tags:readonly string[],allowedByRegionRestriction:boolean,regionRestrictionFree:boolean}|null}
   *   Sampled point or null.
   */
  sampleSpawnRegionPoint(
    options = {}
  ) {
    if (
      typeof this.environment?.sampleSpawnRegionPoint ===
        "function"
    ) {
      return this.environment.sampleSpawnRegionPoint(
        options
      );
    }

    return this.sampleTaggedRegionPoint({
      ...(
        isPlainObjectCandidate(
          options
        )
          ? options
          : {}
      ),
      tags:
        options?.tags ??
        options?.spawnRegionTags ??
        resolveServiceSpawnRegionTags(
          this
        ),
      preserveInternalTags:
        false
    });
  }

  /**
   * Sample one point from Regions matching supplied tags.
   *
   * @param {object} [options={}] - Sampling options.
   * @returns {{x:number,y:number,regionId:string|null,regionName:string|null,tags:readonly string[],allowedByRegionRestriction:boolean,regionRestrictionFree:boolean}|null}
   *   Sampled point or null.
   */
  sampleTaggedRegionPoint(
    options = {}
  ) {
    if (
      typeof this.environment?.sampleTaggedRegionPoint ===
        "function"
    ) {
      return this.environment.sampleTaggedRegionPoint(
        options
      );
    }

    const index =
      this.getRegionRestrictionIndex();

    if (!index) {
      return null;
    }

    const safeOptions =
      isPlainObjectCandidate(
        options
      )
        ? options
        : {};

    return samplePointInTaggedRegions({
      index,

      tags:
        safeOptions.tags ??
        [],

      preserveInternalTags:
        safeOptions.preserveInternalTags ===
          true,

      random:
        typeof safeOptions.random ===
          "function"
          ? safeOptions.random
          : Math.random,

      sceneRect:
        safeOptions.sceneRect ??
        this.environment?.bounds ??
        this.environment?.sceneRect ??
        null,

      maximumAttempts:
        Number.isInteger(
          safeOptions.maximumAttempts
        ) &&
        safeOptions.maximumAttempts > 0
          ? safeOptions.maximumAttempts
          : 64
    });
  }

  /**
   * Determine whether one spawn candidate is allowed.
   *
   * @param {number|object} xOrPoint - X coordinate or point-like object.
   * @param {number} [yValue] - Y coordinate when xOrPoint is numeric.
   * @returns {boolean} True when the spawn candidate is allowed.
   */
  isSpawnPointAllowed(
    xOrPoint,
    yValue
  ) {
    if (
      typeof this.environment?.isSpawnPointAllowed ===
        "function"
    ) {
      return this.environment.isSpawnPointAllowed(
        xOrPoint,
        yValue
      );
    }

    const point =
      normaliseRegionRestrictionPointArguments(
        xOrPoint,
        yValue
      );

    if (!point) {
      return false;
    }

    const index =
      this.getRegionRestrictionIndex();

    if (!index) {
      return true;
    }

    return isPointSpawnableByRegionRestriction(
      index,
      point.x,
      point.y,
      {
        spawnTags:
          resolveServiceSpawnRegionTags(
            this
          )
      }
    );
  }

  /**
   * Return Region restriction diagnostics.
   *
   * @returns {Readonly<object>} Diagnostic snapshot.
   */
  getDiagnostics() {
    let diagnostics =
      typeof this.environment?.getRegionRestrictionDiagnostics ===
        "function"
        ? this.environment.getRegionRestrictionDiagnostics()
        : null;

    if (!diagnostics) {
      const index =
        this.getRegionRestrictionIndex();

      diagnostics =
        index
          ? createRegionRestrictionDiagnostics(
              index
            )
          : null;
    }

    return Object.freeze({
      active:
        diagnostics?.active ===
          true,

      mode:
        diagnostics?.mode ??
        null,

      configuredTags:
        Array.isArray(
          diagnostics?.configuredTags
        )
          ? Object.freeze([
              ...diagnostics.configuredTags
            ])
          : Object.freeze([]),

      occludedTags:
        Array.isArray(
          diagnostics?.occludedTags
        )
          ? Object.freeze([
              ...diagnostics.occludedTags
            ])
          : Object.freeze([]),

      matchingRegionCount:
        Number.isInteger(
          diagnostics?.matchingRegionCount
        )
          ? diagnostics.matchingRegionCount
          : 0,

      occludedRegionCount:
        Number.isInteger(
          diagnostics?.occludedRegionCount
        )
          ? diagnostics.occludedRegionCount
          : 0,

      allowedRegionCount:
        Number.isInteger(
          diagnostics?.allowedRegionCount
        )
          ? diagnostics.allowedRegionCount
          : 0,

      ignoredRegionCount:
        Number.isInteger(
          diagnostics?.ignoredRegionCount
        )
          ? diagnostics.ignoredRegionCount
          : 0,

      hasIndex:
        Boolean(
          this.getRegionRestrictionIndex()
        )
    });
  }
}


/**
 * Resolve configured spawn Region tags from service-owned state.
 *
 * @param {RegionRestrictionService} service - Region service.
 * @returns {readonly string[]} Canonical user tags.
 */
function resolveServiceSpawnRegionTags(
  service
) {
  return Object.freeze(
    Array.from(
      normaliseRegionRoleTags(
        service?.population?.configuration?.spawnRegionTags ??
        service?.population?.populationEntry?.spawnRegionTags ??
        service?.environment?.spawnRegionTags ??
        service?.runtime?.spawnRegionTags ??
        []
      )
    )
  );
}


/**
 * Normalise supported Region point-check call shapes.
 *
 * @param {number|object} xOrPoint - X coordinate or point-like object.
 * @param {number} [yValue] - Y coordinate when xOrPoint is numeric.
 * @returns {{x:number,y:number}|null} Normalised point or null.
 */
function normaliseRegionRestrictionPointArguments(
  xOrPoint,
  yValue
) {
  const source =
    xOrPoint &&
    typeof xOrPoint ===
      "object"
      ? xOrPoint
      : null;

  const x =
    Number(
      source
        ? source.x
        : xOrPoint
    );

  const y =
    Number(
      source
        ? source.y
        : yValue
    );

  if (
    !Number.isFinite(
      x
    ) ||
    !Number.isFinite(
      y
    )
  ) {
    return null;
  }

  return Object.freeze({
    x,
    y
  });
}

/**
 * Determine whether one value looks like a Region restriction index.
 *
 * @param {unknown} value - Candidate index.
 * @returns {boolean} True when candidate is index-like.
 */
function isRegionRestrictionIndexCandidate(
  value
) {
  return Boolean(
    value &&
    typeof value ===
      "object" &&
    !Array.isArray(
      value
    ) &&
    Array.isArray(
      value.regions
    ) &&
    Array.isArray(
      value.matchingRegions
    )
  );
}

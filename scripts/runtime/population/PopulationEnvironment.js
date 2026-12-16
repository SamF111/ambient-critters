// scripts/runtime/population/PopulationEnvironment.js

import {
  freezeObjectArray,
  isPlainObjectCandidate,
  normaliseEnvironmentRevision,
  normaliseOptionalRuntimeIdentifier
} from "../runtimeReferences.js";

import {
  createRegionRestrictionDiagnostics,
  isOwnedRegionRestrictionIndex,
  getRegionRestrictionTagsAtPoint,
  isPointOccludedByRegionRestriction,
  isPointAllowedByRegionRestriction,
  isPointSpawnableByRegionRestriction,
  resolveRegionRestrictionAtPoint,
  samplePointAllowedByRegionRestriction,
  samplePointInTaggedRegions
} from "../../spatial/regionRestrictionIndex.js";

import {
  normaliseRegionRoleTags
} from "../../config/regionTagConfiguration.js";

import {createNativeRegionMovementPredicate} from "../../simulation/movement/regionMovementQueries.js";
import {createRegionHierarchyRoleSignature} from "../../spatial/regionHierarchyResolver.js";

/**
 * Purpose
 *
 * PopulationEnvironment is the runtime-owned home for scene and environment
 * data that a rendered critter population consumes. It exists to stop wall,
 * level, token, and render-policy values from being threaded
 * through animation, renderer, and species behaviour layers that do not own
 * those concepts. It does not update Foundry documents, move critters, create
 * trails, perform squashing, or apply PIXI render state.
 */

/**
 * Immutable environment snapshot for one rendered critter population.
 */
export class PopulationEnvironment {
  /**
   * @param {object} [options={}] - Environment values.
   * @param {object|null} [options.sceneRect=null] - Scene rectangle.
   * @param {object|null} [options.bounds=null] - Movement bounds.
   * @param {object|null} [options.walls=null] - Wall segment collections.
   * @param {object|null} [options.tokens=null] - Token environment snapshot.
   * @param {readonly object[]|null} [options.ecologyNodes=null]
   *   Generic invisible ecology nodes for this population.
   * @param {unknown} [options.level=null] - Resolved population level.
   * @param {object|string|null} [options.renderPolicy=null] - Render policy.
   * @param {object|null} [options.regionRestrictionIndex=null]
   *   Region restriction index for spawn/movement point checks.
   * @param {unknown} [options.spawnRegionTags=[]]
   *   User-authored Region tags used as preferred spawn/source areas.
   * @param {unknown} [options.occludedRegionTags=[]]
   *   User-authored Region tags whose Regions hide sprites without blocking.
   * @param {string|null} [options.wallPolicy=null] - Wall movement policy.
   * @param {number|string} [options.wallGeometryRevision=0]
   *   Wall geometry revision.
   * @param {object|null} [options.signatures=null] - Geometry signatures.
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

    const walls =
      isPlainObjectCandidate(
        safeOptions.walls
      )
        ? safeOptions.walls
        : {};

    const signatures =
      isPlainObjectCandidate(
        safeOptions.signatures
      )
        ? safeOptions.signatures
        : {};

    this.sceneRect =
      safeOptions.sceneRect ??
      null;

    this.bounds =
      safeOptions.bounds ??
      this.sceneRect;

    this.level =
      safeOptions.level ??
      null;

    this.walls =
      Object.freeze({
        movement:
          freezeObjectArray(
            walls.movement
          ),

        vision:
          freezeObjectArray(
            walls.vision
          ),

        threatOcclusion:
          freezeObjectArray(
            walls.threatOcclusion
          )
      });

    this.tokens =
      safeOptions.tokens ??
      null;

    this.ecologyNodes =
      freezeObjectArray(
        safeOptions.ecologyNodes ??
        safeOptions.ecology?.nodes ??
        safeOptions.resourceNodes ??
        safeOptions.resources
      );

    this.renderPolicy =
      safeOptions.renderPolicy ??
      null;

    this.regionRestrictionIndex =
      resolveRegionRestrictionIndex(
        safeOptions.regionRestrictionIndex ??
        safeOptions.regionRestrictions?.index ??
        safeOptions.regionRestriction?.index ??
        safeOptions.regionRestrictions ??
        safeOptions.regionRestriction ??
        null
      );

    this.regionRestrictionDiagnostics =
      createEnvironmentRegionRestrictionDiagnostics(
        this.regionRestrictionIndex
      );

    this.spawnRegionTags =
      Object.freeze(
        Array.from(
          normaliseRegionRoleTags(
            safeOptions.spawnRegionTags ??
            safeOptions.spawnRegions?.tags ??
            safeOptions.populationConfiguration?.spawnRegionTags ??
            safeOptions.populationEntry?.spawnRegionTags ??
            []
          )
        )
      );

    this.occludedRegionTags =
      Object.freeze(
        Array.from(
          normaliseRegionRoleTags(
            safeOptions.occludedRegionTags ??
            safeOptions.occludedRegions?.tags ??
            safeOptions.populationConfiguration?.occludedRegionTags ??
            safeOptions.populationEntry?.occludedRegionTags ??
            []
          )
        )
      );

    this.wallPolicy =
      normaliseOptionalRuntimeIdentifier(
        safeOptions.wallPolicy
      );

    this.wallGeometryRevision =
      normaliseEnvironmentRevision(
        safeOptions.wallGeometryRevision
      );

    this.signatures =
      Object.freeze({
        movementWalls:
          normaliseOptionalRuntimeIdentifier(
            signatures.movementWalls
          ) ??
          "none"
      });

    Object.freeze(
      this
    );
  }

  /**
   * Return movement-blocking wall segments.
   *
   * @returns {ReadonlyArray<object>} Movement wall segments.
   */
  getMovementWalls() {
    return this.walls.movement;
  }

  /**
   * Return vision-blocking wall segments.
   *
   * @returns {ReadonlyArray<object>} Vision wall segments.
   */
  getVisionWalls() {
    return this.walls.vision;
  }

  /**
   * Return threat-occlusion wall segments.
   *
   * @returns {ReadonlyArray<object>} Threat occlusion wall segments.
   */
  getThreatOcclusionWalls() {
    return this.walls.threatOcclusion;
  }

  /**
   * Return generic invisible ecology nodes for this population.
   *
   * @returns {ReadonlyArray<object>} Ecology node snapshots.
   */
  getEcologyNodes() {
    return this.ecologyNodes;
  }

  /**
   * Return the Region restriction index for this population.
   *
   * @returns {Readonly<object>|null} Region restriction index or null.
   */
  getRegionRestrictionIndex() {
    return this.regionRestrictionIndex;
  }

  /**
   * Return compact Region restriction diagnostics.
   *
   * @returns {Readonly<object>|null} Region restriction diagnostics or null.
   */
  getRegionRestrictionDiagnostics() {
    return this.regionRestrictionDiagnostics;
  }

  /**
   * Determine whether Region restrictions are active for this population.
   *
   * @returns {boolean} True when movement/spawn points should be constrained.
   */
  isRegionRestrictionActive() {
    return this.regionRestrictionDiagnostics?.active ===
      true;
  }

  /**
   * Determine whether a world-space point is allowed by Region restrictions.
   *
   * Runtime and species code call this capability in both of the supported
   * Region-check shapes: isPointAllowedByRegionRestriction({ x, y }) and
   * isPointAllowedByRegionRestriction(x, y). Normalise at this boundary so an
   * inactive Region index stays permissive instead of rejecting point objects as
   * invalid numeric coordinates.
   *
   * @param {number|object} xOrPoint - X coordinate or point-like object.
   * @param {number} [yValue] - Y coordinate when xOrPoint is numeric.
   * @returns {boolean} True when the point is allowed.
   */
  isPointAllowedByRegionRestriction(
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

    return isPointAllowedByRegionRestriction(
      this.regionRestrictionIndex,
      point.x,
      point.y
    );
  }

  /**
   * Determine whether a movement point is allowed by Region restrictions.
   *
   * This is intentionally separate from spawn checks so movement containment can
   * evolve without changing species placement call sites.
   *
   * @param {number|object} xOrPoint - X coordinate or point-like object.
   * @param {number} [yValue] - Y coordinate when xOrPoint is numeric.
   * @returns {boolean} True when the movement point is allowed.
   */
  isMovementPointAllowed(
    xOrPoint,
    yValue
  ) {
    return this.isPointAllowedByRegionRestriction(
      xOrPoint,
      yValue
    );
  }

  /**
   * Return all Region tags at one world-space point.
   *
   * This is a role-agnostic query. It includes tags from level-compatible
   * Regions even when no Confine or Exclude role is active.
   *
   * @param {number|object} xOrPoint - X coordinate or point-like object.
   * @param {number} [yValue] - Y coordinate when xOrPoint is numeric.
   * @returns {readonly string[]} Tags at the point.
   */
  getRegionTagsAtPoint(
    xOrPoint,
    yValue
  ) {
    const point =
      normaliseRegionRestrictionPointArguments(
        xOrPoint,
        yValue
      );

    if (!point) {
      return Object.freeze([]);
    }

    return getRegionRestrictionTagsAtPoint(
      this.regionRestrictionIndex,
      point.x,
      point.y
    );
  }

  /**
   * Determine whether the configured Occluded role hides one point.
   *
   * Occlusion is render-only. Movement, lifecycle, squashing state, and
   * tracking remain unchanged.
   *
   * @param {number|object} xOrPoint - X coordinate or point-like object.
   * @param {number} [yValue] - Y coordinate when xOrPoint is numeric.
   * @returns {boolean} True when the point is inside an Occluded Region.
   */
  isPointOccludedByRegionRole(
    xOrPoint,
    yValue
  ) {
    if (
      this.occludedRegionTags.length ===
        0
    ) {
      return false;
    }

    const point =
      normaliseRegionRestrictionPointArguments(
        xOrPoint,
        yValue
      );

    if (!point) {
      return false;
    }

    return isPointOccludedByRegionRestriction(
      this.regionRestrictionIndex,
      point.x,
      point.y
    );
  }

  /**
   * Return full Region hierarchy diagnostics for one point.
   *
   * @param {number|object} xOrPoint - X coordinate or point-like object.
   * @param {number} [yValue] - Y coordinate when xOrPoint is numeric.
   * @returns {Readonly<object>|null} Hierarchy result or null.
   */
  resolveRegionHierarchyAtPoint(
    xOrPoint,
    yValue
  ) {
    const point =
      normaliseRegionRestrictionPointArguments(
        xOrPoint,
        yValue
      );

    if (!point) {
      return null;
    }

    return resolveRegionRestrictionAtPoint(
      this.regionRestrictionIndex,
      point.x,
      point.y
    );
  }

  /**
   * Sample one point from the active allowed Region set.
   *
   * @param {object} [options={}] - Sampling options.
   * @param {Function|null} [options.random=null] - Random-number function.
   * @param {object|null} [options.sceneRect=null] - Scene rectangle override.
   * @param {number} [options.maximumAttempts=64] - Maximum local attempts.
   * @returns {{x:number,y:number}|null} Sampled point or null.
   */
  sampleAllowedRegionPoint(
    options = {}
  ) {
    if (
      this.isRegionRestrictionActive() !==
        true
    ) {
      return null;
    }

    const safeOptions =
      isPlainObjectCandidate(
        options
      )
        ? options
        : {};

    return samplePointAllowedByRegionRestriction({
      index:
        this.regionRestrictionIndex,

      random:
        typeof safeOptions.random ===
          "function"
          ? safeOptions.random
          : Math.random,

      sceneRect:
        safeOptions.sceneRect ??
        this.bounds ??
        this.sceneRect,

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
   * Sample one point from Regions matching this population's spawn tags.
   *
   * Exclude Regions still veto the point. Confine Regions are intentionally
   * ignored so source Regions can sit outside a later movement constraint.
   *
   * @param {object} [options={}] - Sampling options.
   * @returns {{x:number,y:number,regionId:string|null,regionName:string|null,tags:readonly string[],allowedByRegionRestriction:boolean,regionRestrictionFree:boolean}|null}
   *   Sampled point or null.
   */
  sampleSpawnRegionPoint(
    options = {}
  ) {
    const safeOptions =
      isPlainObjectCandidate(
        options
      )
        ? options
        : {};

    return this.sampleTaggedRegionPoint({
      ...safeOptions,
      tags:
        safeOptions.tags ??
        safeOptions.spawnRegionTags ??
        this.spawnRegionTags,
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
    const safeOptions =
      isPlainObjectCandidate(
        options
      )
        ? options
        : {};

    return samplePointInTaggedRegions({
      index:
        this.regionRestrictionIndex,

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
        this.bounds ??
        this.sceneRect,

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
   * Determine whether a candidate spawn point is allowed.
   *
   * @param {number|object} xOrPoint - X coordinate or point-like object.
   * @param {number} [yValue] - Y coordinate when xOrPoint is numeric.
   * @returns {boolean} True when a spawn candidate may be used.
   */
  isSpawnPointAllowed(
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

    return isPointSpawnableByRegionRestriction(
      this.regionRestrictionIndex,
      point.x,
      point.y,
      {
        spawnTags:
          this.spawnRegionTags
      }
    );
  }

  /**
   * Return serialisable environment diagnostics.
   *
   * @returns {Readonly<object>} Environment diagnostic snapshot.
   */
  getDiagnostics() {
    return Object.freeze({
      level:
        this.level,

      wallPolicy:
        this.wallPolicy,

      wallGeometryRevision:
        this.wallGeometryRevision,

      wallCount:
        this.walls.movement.length,

      visionWallCount:
        this.walls.vision.length,

      threatOcclusionWallCount:
        this.walls.threatOcclusion.length,

      ecologyNodeCount:
        this.ecologyNodes.length,

      spawnRegionTags:
        this.spawnRegionTags,

      occludedRegionTags:
        this.occludedRegionTags,

      wallSignature:
        this.signatures.movementWalls,

      regionRestriction:
        this.regionRestrictionDiagnostics,

      regionRestrictionActive:
        this.isRegionRestrictionActive(),

      renderPolicy:
        this.renderPolicy
    });
  }
}


const nativeMovementMethod = PopulationEnvironment.prototype.isMovementPointAllowed;
const nativePointMethod = PopulationEnvironment.prototype.isPointAllowedByRegionRestriction;
const nativeSpawnMethod = PopulationEnvironment.prototype.isSpawnPointAllowed;

/** Issue the native policy signature only for immutable, unchanged spawn environments. */
export function createPopulationRegionRoleSignature(environment, index) {
  try {
    if (!environment || Object.getPrototypeOf(environment) !== PopulationEnvironment.prototype ||
        !Object.isFrozen(environment) || environment.isSpawnPointAllowed !== nativeSpawnMethod) return null;
    const stored = Object.getOwnPropertyDescriptor(environment, "regionRestrictionIndex");
    const spawn = Object.getOwnPropertyDescriptor(environment, "spawnRegionTags");
    if (!stored || !("value" in stored) || stored.value !== index || !isOwnedRegionRestrictionIndex(index) ||
        !spawn || !("value" in spawn) || !Array.isArray(spawn.value) || !Object.isFrozen(spawn.value)) return null;
    const options = {restrictedTags: index.confineTags, spawnTags: spawn.value, occludedTags: index.occludedTags,
      excludedTags: index.excludeTags, hardExcludedTags: index.hardExcludeTags};
    return record => createRegionHierarchyRoleSignature(record, options);
  } catch {return null;}
}

/** Use the narrow numeric predicate only for unchanged native environments. */
export function createPopulationRegionMovementPredicate(environment) {
  if (!environment || Object.getPrototypeOf(environment) !== PopulationEnvironment.prototype ||
      !Object.isFrozen(environment) || environment.isMovementPointAllowed !== nativeMovementMethod ||
      environment.isPointAllowedByRegionRestriction !== nativePointMethod) return null;
  const descriptor = Object.getOwnPropertyDescriptor(environment, "regionRestrictionIndex");
  return descriptor && "value" in descriptor ? createNativeRegionMovementPredicate(descriptor.value) : null;
}

/** Normalise supported numeric and point-object Region call shapes. */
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
 * Resolve a Region restriction index from supported environment inputs.
 *
 * @param {unknown} value - Candidate index or wrapper object.
 * @returns {Readonly<object>|null} Region restriction index or null.
 */
function resolveRegionRestrictionIndex(
  value
) {
  if (
    value &&
    typeof value === "object" &&
    !Array.isArray(
      value
    ) &&
    Array.isArray(
      value.regions
    ) &&
    Array.isArray(
      value.matchingRegions
    )
  ) {
    return value;
  }

  if (
    value &&
    typeof value === "object" &&
    !Array.isArray(
      value
    )
  ) {
    return resolveRegionRestrictionIndex(
      value.index ??
      value.regionRestrictionIndex ??
      null
    );
  }

  return null;
}

/**
 * Create compact diagnostics for an optional Region restriction index.
 *
 * @param {Readonly<object>|null} index - Region restriction index.
 * @returns {Readonly<object>|null} Diagnostics or null.
 */
function createEnvironmentRegionRestrictionDiagnostics(
  index
) {
  if (!index) {
    return null;
  }

  return createRegionRestrictionDiagnostics(
    index
  );
}

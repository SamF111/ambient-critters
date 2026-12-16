// scripts/simulation/trails/TrailService.js

import {
  advanceAlongTrail,
  findNearestTrailPoint,
  getTrailById,
  getTrailPosition
} from "./proceduralTrailGeneration.js";

import {
  firstObjectCandidate,
  isPlainObjectCandidate,
  resolvePopulationServicesReference
} from "../../runtime/runtimeReferences.js";

import {getPopulationTrailEcologyService} from '../../runtime/trails/populationTrailEcologyBindings.js';

/**
 * Purpose
 *
 * TrailService is the population capability for procedural trail access,
 * lookup, sampling, and trail ecology diagnostics. It gives critter behaviour a
 * stable trail object to ask instead of carrying trail arrays and ecology state
 * through renderer and animation contexts.
 */

/**
 * Capability wrapper around generic trail helpers.
 */
export class TrailService {
  /**
   * @param {object} [options={}] - Service options.
   * @param {object|null} [options.population=null] - Owning population.
   * @param {object|null} [options.runtime=null] - Runtime fallback.
   * @param {object|null} [options.sharedState=null] - Shared population state.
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

    this.sharedState =
      safeOptions.sharedState ??
      safeOptions.sharedPopulationState ??
      safeOptions.population?.sharedState ??
      null;

    Object.seal(
      this
    );
  }

  /**
   * Attach replacement shared trail state.
   *
   * @param {object|null} sharedState - Shared population state.
   * @returns {object|null} Attached shared state.
   */
  setSharedState(
    sharedState
  ) {
    this.sharedState =
      sharedState ??
      null;

    return this.sharedState;
  }

  /**
   * Return the active trail collection.
   *
   * @returns {object[]} Trail collection.
   */
  getTrails() {
    if (
      Array.isArray(
        this.sharedState?.trails
      )
    ) {
      return this.sharedState.trails;
    }

    if (
      Array.isArray(
        this.population?.sharedState?.trails
      )
    ) {
      return this.population.sharedState.trails;
    }

    return Array.isArray(
      this.runtime?.trails
    )
      ? this.runtime.trails
      : [];
  }

  /**
   * Return the active trail ecology state.
   *
   * @returns {object|null} Trail ecology state or null.
   */
  getEcology() {
    const service = getPopulationTrailEcologyService(this.sharedState, this.runtime) ??
      getPopulationTrailEcologyService(this.population?.sharedState, this.runtime);
    if (service) return service.getExistingState();
    return (
      this.sharedState?.trailEcology ??
      this.population?.sharedState?.trailEcology ??
      this.runtime?.trailEcology ??
      null
    );
  }

  /**
   * Return the active population level descriptor when available.
   *
   * Trail behaviour remains level-agnostic after generation. This accessor is
   * diagnostic only and lets callers confirm that the trail collection was
   * built from level-filtered inputs.
   *
   * @returns {object|null} Population level descriptor or null.
   */
  getPopulationLevel() {
    return (
      this.sharedState?.metadata?.populationLevel ??
      this.sharedState?.populationLevel ??
      this.population?.sharedState?.metadata?.populationLevel ??
      this.population?.level ??
      this.runtime?.populationLevel ??
      this.runtime?.levelAwareness?.populationLevel ??
      this.runtime?.levelAwareness ??
      null
    );
  }

  /**
   * Find the nearest trail point.
   *
   * @param {number} x - World-space x coordinate.
   * @param {number} y - World-space y coordinate.
   * @param {number} [maximumDistancePx=Infinity] - Maximum distance.
   * @returns {object|null} Nearest trail result or null.
   */
  findNearestPoint(
    x,
    y,
    maximumDistancePx = Infinity
  ) {
    return findNearestTrailPoint(
      this.getTrails(),
      x,
      y,
      maximumDistancePx
    );
  }

  /**
   * Return one trail by identifier.
   *
   * @param {string|null} trailId - Trail identifier.
   * @returns {object|null} Trail or null.
   */
  getById(
    trailId
  ) {
    return getTrailById(
      this.getTrails(),
      trailId
    );
  }

  /**
   * Sample a trail position.
   *
   * @param {object} trail - Trail object.
   * @param {number} distanceAlongTrailPx - Distance along trail.
   * @param {number} [lateralOffsetPx=0] - Lateral offset.
   * @returns {object|null} Trail position or null.
   */
  getPosition(
    trail,
    distanceAlongTrailPx,
    lateralOffsetPx = 0
  ) {
    return getTrailPosition(
      trail,
      distanceAlongTrailPx,
      lateralOffsetPx
    );
  }

  /**
   * Advance along one trail.
   *
   * @param {object} trail - Trail object.
   * @param {number} currentDistancePx - Current distance.
   * @param {number} travelDistancePx - Travel distance.
   * @param {number} [direction=1] - Travel direction.
   * @returns {object} Updated trail position state.
   */
  advance(
    trail,
    currentDistancePx,
    travelDistancePx,
    direction = 1
  ) {
    return advanceAlongTrail(
      trail,
      currentDistancePx,
      travelDistancePx,
      direction
    );
  }

  /**
   * Return service diagnostics.
   *
   * @returns {Readonly<object>} Diagnostic snapshot.
   */
  getDiagnostics() {
    const trails =
      this.getTrails();

    const ecology =
      this.getEcology();

    return Object.freeze({
      trailCount:
        trails.length,

      hasEcology:
        Boolean(
          ecology &&
          typeof ecology ===
            "object"
        ),

      ecologyRevision:
        ecology?.revision ??
        null,

      levelId:
        this.getPopulationLevel()?.levelId ??
        null,

      levelLabel:
        this.getPopulationLevel()?.levelLabel ??
        null,

      levelProvider:
        this.getPopulationLevel()?.provider ??
        this.getPopulationLevel()?.levelProvider ??
        null,

      levelRevision:
        this.sharedState?.metadata?.levelRevision ??
        this.population?.sharedState?.metadata?.levelRevision ??
        this.runtime?.levelAwareness?.revision ??
        null
    });
  }
}

/**
 * Resolve a trail service from capability, population, runtime, or context
 * wrappers.
 *
 * @param {...unknown} candidates - Candidate service owners.
 * @returns {object|null} Trail service or null.
 */
export function resolveTrailService(
  ...candidates
) {
  for (
    const candidate of
    candidates
  ) {
    const service =
      normaliseTrailServiceCandidate(
        candidate
      );

    if (service) {
      return service;
    }
  }

  return null;
}

/**
 * Resolve the active trail collection from generic context shapes.
 *
 * Explicit arrays win, including empty arrays. Service-backed trails are only
 * used when no nearer caller-owned trail array was supplied.
 *
 * @param {...unknown} candidates - Candidate trail arrays or trail owners.
 * @returns {object[]} Active trail collection.
 */
export function resolveTrailCollection(
  ...candidates
) {
  for (
    const candidate of
    candidates
  ) {
    const trails =
      resolveTrailCollectionCandidate(
        candidate
      );

    if (
      Array.isArray(
        trails
      )
    ) {
      return trails;
    }
  }

  return [];
}

/**
 * Resolve the active trail ecology state from a movement or behaviour context.
 *
 * @param {object|null} context - Candidate context.
 * @returns {object|null} Trail ecology state or null.
 */
export function resolveTrailEcologyStateFromContext(
  context
) {
  const scoped = getPopulationTrailEcologyService(context?.sharedPopulationState ?? context?.sharedState ?? context?.population?.sharedState,
    context?.runtime ?? context?.population?.services?.runtime);
  if (scoped) return scoped.getExistingState();
  const directEcology =
    firstObjectCandidate(
      context?.trailEcology,
      context?.sharedPopulationState?.trailEcology,
      context?.population?.sharedState?.trailEcology
    );

  if (directEcology) {
    return directEcology;
  }

  const trailService =
    resolveTrailService(
      context
    );

  const serviceEcology =
    typeof trailService?.getEcology ===
      "function"
      ? trailService.getEcology()
      : null;

  return firstObjectCandidate(
    serviceEcology,
    context?.runtime?.trailEcology
  );
}

/**
 * Resolve generic trail influence records from context or trail service state.
 *
 * @param {object|null} context - Candidate context.
 * @returns {object[]} Trail influence records.
 */
export function resolveTrailInfluencesFromContext(
  context
) {
  const trailEcologyState =
    resolveTrailEcologyStateFromContext(
      context
    );

  return firstTrailArrayCandidate([
    context?.trailInfluences,
    context?.trailEcology?.influences,
    trailEcologyState?.influences,
    context?.runtime?.trailEcology?.influences
  ]) ?? [];
}

/**
 * Resolve generic trail ecology options from context or trail service state.
 *
 * @param {object|null} context - Candidate context.
 * @returns {object|null} Trail ecology options or null.
 */
export function resolveTrailEcologyOptionsFromContext(
  context
) {
  const trailEcologyState =
    resolveTrailEcologyStateFromContext(
      context
    );

  return firstObjectCandidate(
    context?.trailEcologyOptions,
    context?.trailEcology?.options,
    trailEcologyState?.options,
    context?.runtime?.trailEcology?.options
  );
}

/**
 * Resolve trails from one candidate value.
 *
 * @param {unknown} candidate - Candidate array, service, or context.
 * @returns {object[]|null} Trail array or null.
 */
function resolveTrailCollectionCandidate(
  candidate
) {
  if (
    Array.isArray(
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

  const directTrails =
    firstTrailArrayCandidate([
      candidate.trails,
      candidate.sharedState?.trails,
      candidate.sharedPopulationState?.trails,
      candidate.population?.sharedState?.trails
    ]);

  if (
    Array.isArray(
      directTrails
    )
  ) {
    return directTrails;
  }

  const trailService =
    resolveTrailService(
      candidate
    );

  if (
    typeof trailService?.getTrails ===
      "function"
  ) {
    const serviceTrails =
      trailService.getTrails();

    if (
      Array.isArray(
        serviceTrails
      )
    ) {
      return serviceTrails;
    }
  }

  return firstTrailArrayCandidate([
    candidate.runtime?.trails
  ]);
}

/**
 * Convert one candidate value into a trail service if possible.
 *
 * @param {unknown} candidate - Candidate service or service owner.
 * @returns {object|null} Trail service or null.
 */
function normaliseTrailServiceCandidate(
  candidate
) {
  if (
    isTrailServiceCandidate(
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

  return firstTrailServiceCandidate([
    candidate.trails,
    candidate.trailService,
    candidate.trailsService,
    resolvePopulationServicesReference(
      candidate
    )?.trails
  ]);
}

/**
 * Return the first candidate that behaves like a trail service.
 *
 * @param {readonly unknown[]} candidates - Candidate services.
 * @returns {object|null} Trail service or null.
 */
function firstTrailServiceCandidate(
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
      isTrailServiceCandidate(
        candidate
      )
    ) {
      return candidate;
    }
  }

  return null;
}

/**
 * Determine whether a value exposes the trail service surface.
 *
 * @param {unknown} candidate - Candidate service.
 * @returns {boolean} True when candidate can act as a trail service.
 */
function isTrailServiceCandidate(
  candidate
) {
  return Boolean(
    isPlainObjectCandidate(
      candidate
    ) &&
      (
        typeof candidate.getTrails ===
          "function" ||
        typeof candidate.getEcology ===
          "function" ||
        typeof candidate.findNearestPoint ===
          "function"
      )
  );
}

/**
 * Return the first array candidate while preserving explicit empty arrays.
 *
 * @param {readonly unknown[]} candidates - Candidate arrays.
 * @returns {object[]|null} First array or null.
 */
function firstTrailArrayCandidate(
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
      Array.isArray(
        candidate
      )
    ) {
      return candidate;
    }
  }

  return null;
}

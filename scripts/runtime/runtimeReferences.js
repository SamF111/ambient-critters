// scripts/runtime/runtimeReferences.js
import {isKnownWallObjectArray} from '../spatial/wallSnapshotChanges.js';

import {
  MODULE_TITLE
} from "../module/moduleConstants.js";

/**
 * Purpose
 *
 * This module owns small shared normalisation and diagnostics helpers for the
 * population runtime layer. Environment, population, and service objects all
 * need stable frozen object arrays, optional identifiers, revision values,
 * property precedence, geometry signatures, and compact diagnostic snapshots;
 * keeping those helpers here prevents each owner from duplicating the same
 * utility code.
 */

/**
 * Return the first candidate value that is an array.
 *
 * @param {readonly unknown[]} candidates - Candidate values.
 * @returns {readonly unknown[]} First array candidate or an empty array.
 */
export function firstArrayCandidate(
  candidates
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
      Array.isArray(
        candidate
      )
    ) {
      return candidate;
    }
  }

  return [];
}

/**
 * Return the first candidate that is neither null nor undefined.
 *
 * @param {readonly unknown[]} candidates - Candidate values.
 * @returns {unknown} First present value or null.
 */
export function firstPresentCandidate(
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
      candidate !==
        null &&
      candidate !==
        undefined
    ) {
      return candidate;
    }
  }

  return null;
}

/**
 * Determine whether a value is a non-array object.
 *
 * @param {unknown} value - Candidate object.
 * @returns {boolean} True for plain object-like values.
 */
export function isPlainObjectCandidate(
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
 * Return the first candidate that is a non-array object.
 *
 * @param {...unknown} candidates - Candidate values.
 * @returns {object|null} First plain object-like value or null.
 */
export function firstObjectCandidate(
  ...candidates
) {
  for (
    const candidate of
    candidates
  ) {
    if (
      isPlainObjectCandidate(
        candidate
      )
    ) {
      return candidate;
    }
  }

  return null;
}

/**
 * Resolve the population environment from canonical owners.
 *
 * Constructors and frame builders often receive a direct environment,
 * a population, or a runtime. This helper keeps that precedence in one place
 * so capability objects do not each grow their own fallback ladder.
 *
 * @param {...unknown} candidates - Environment owners or direct environments.
 * @returns {object|null} Population environment or null.
 */
export function resolvePopulationEnvironmentReference(
  ...candidates
) {
  for (
    const candidate of
    normaliseCandidateList(
      candidates
    )
  ) {
    const environment =
      normalisePopulationEnvironmentReference(
        candidate
      );

    if (environment) {
      return environment;
    }
  }

  return null;
}

/**
 * Resolve population services from canonical owners.
 *
 * Services may arrive directly, through a population, through a runtime, or
 * through stable service owners attached to those objects.
 *
 * @param {...unknown} candidates - Service owners or direct services.
 * @returns {object|null} Population services or null.
 */
export function resolvePopulationServicesReference(
  ...candidates
) {
  for (
    const candidate of
    normaliseCandidateList(
      candidates
    )
  ) {
    const services =
      normalisePopulationServicesReference(
        candidate
      );

    if (services) {
      return services;
    }
  }

  return null;
}

/**
 * Create diagnostics from an object that may expose getDiagnostics().
 *
 * @param {object|null} value - Candidate diagnostic owner.
 * @returns {object|null} Diagnostic snapshot or null.
 */
export function createDiagnosticsSnapshot(
  value
) {
  if (
    value &&
    typeof value.getDiagnostics ===
      "function"
  ) {
    return value.getDiagnostics();
  }

  return null;
}

/**
 * Return a value owned by the primary object before falling back.
 *
 * This preserves intentionally supplied null, undefined, empty-array, or false
 * values on the primary object. Use it when adapting new capability objects
 * into older flat contexts without overriding fields that a caller already
 * provided.
 *
 * @param {object} primary - Object that owns explicit caller values.
 * @param {object|null} fallback - Fallback object.
 * @param {string} key - Property key.
 * @returns {unknown} Primary value or fallback value.
 */
export function resolveOwnedObjectValue(
  primary,
  fallback,
  key
) {
  return Object.prototype.hasOwnProperty.call(
    primary,
    key
  )
    ? primary[key]
    : fallback?.[key];
}

/**
 * Return a frozen shallow copy containing only plain object entries.
 *
 * Segment geometry is validated by the wall-geometry builder and movement
 * resolver. The population environment only rejects non-object entries so a
 * malformed transient array cannot leak into every behaviour update.
 *
 * @param {unknown} value - Candidate object array.
 * @returns {ReadonlyArray<object>} Frozen object array.
 */
const frozenObjectArrays=new WeakMap();
export function freezeObjectArray(value) {
  if(!Array.isArray(value))return Object.freeze([]);
  if(isKnownWallObjectArray(value))return value;
  const cached=frozenObjectArrays.get(value);
  if(cached)return cached;
  // Only dense plain arrays with data slots have immutable membership. Frozen
  // accessor arrays and custom iterators must retain the uncached legacy path.
  let cacheable=Object.isFrozen(value) && Object.getPrototypeOf(value)===Array.prototype &&
    !Object.hasOwn(value,Symbol.iterator),valid=cacheable;
  if(cacheable)for(let index=0;index<value.length;index++) {
    const slot=Object.getOwnPropertyDescriptor(value,String(index));
    if(!slot || !Object.hasOwn(slot,'value')) {cacheable=false;valid=false;break;}
    const entry=slot.value;
    if(!entry || typeof entry!=='object' || Array.isArray(entry))valid=false;
  }
  const result=valid ? value : Object.freeze(value.filter(entry=>entry && typeof entry==='object' && !Array.isArray(entry)));
  if(cacheable) {
    frozenObjectArrays.set(value,result);
    frozenObjectArrays.set(result,result);
  }
  return result;
}

/**
 * Normalise an optional stable identifier.
 *
 * @param {unknown} value - Candidate identifier.
 * @returns {string|null} Trimmed identifier or null.
 */
export function normaliseOptionalRuntimeIdentifier(
  value
) {
  if (
    typeof value !==
      "string"
  ) {
    return null;
  }

  const identifier =
    value.trim();

  return identifier.length > 0
    ? identifier
    : null;
}

/**
 * Require a non-empty runtime identifier.
 *
 * @param {unknown} value - Candidate identifier.
 * @param {string} label - Human-readable identifier type.
 * @returns {string} Valid identifier.
 */
export function normaliseRequiredRuntimeIdentifier(
  value,
  label
) {
  if (
    typeof value !==
      "string" ||
    value.trim().length ===
      0
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${label} identifier must be a non-empty string.`
    );
  }

  return value.trim();
}

/**
 * Normalise a wall-geometry revision for environment comparisons.
 *
 * @param {unknown} value - Candidate revision.
 * @returns {number|string} Stable revision value.
 */
export function normaliseEnvironmentRevision(
  value
) {
  const identifier =
    normaliseOptionalRuntimeIdentifier(
      value
    );

  if (identifier) {
    return identifier;
  }

  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  )
    ? numericValue
    : 0;
}

/**
 * Create a stable signature for a segment collection.
 *
 * @param {readonly object[]} segments - Segment snapshots.
 * @param {object} [options={}] - Signature options.
 * @param {boolean} [options.includeWallFollowingAllowed=false]
 *   Include wall-following permission in each signature entry.
 * @returns {string} Stable segment signature.
 */
export function createEnvironmentSegmentSignature(
  segments,
  {
    includeWallFollowingAllowed = false
  } = {}
) {
  if (
    !Array.isArray(
      segments
    ) ||
    segments.length ===
      0
  ) {
    return "none";
  }

  return segments
    .map(
      (
        segment
      ) => {
        const fields = [
          normaliseOptionalRuntimeIdentifier(
            segment.wallId
          ) ?? "",
          normaliseSignatureNumber(
            segment.x1
          ),
          normaliseSignatureNumber(
            segment.y1
          ),
          normaliseSignatureNumber(
            segment.x2
          ),
          normaliseSignatureNumber(
            segment.y2
          )
        ];

        if (includeWallFollowingAllowed) {
          fields.push(
            segment.wallFollowingAllowed ===
              true
              ? 1
              : 0
          );
        }

        return fields.join(
          ","
        );
      }
    )
    .sort()
    .join(
      "|"
    );
}

/**
 * Normalise one numeric signature field.
 *
 * @param {unknown} value - Candidate number.
 * @returns {number} Finite number or zero.
 */
function normaliseSignatureNumber(
  value
) {
  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  )
    ? numericValue
    : 0;
}

/**
 * Flatten an argument list that may contain one candidate array.
 *
 * @param {readonly unknown[]} candidates - Candidate argument list.
 * @returns {readonly unknown[]} Candidate values.
 */
function normaliseCandidateList(
  candidates
) {
  return candidates.length ===
    1 &&
    Array.isArray(
      candidates[0]
    )
    ? candidates[0]
    : candidates;
}

/**
 * Convert one value into a population environment when possible.
 *
 * @param {unknown} candidate - Environment or owner candidate.
 * @returns {object|null} Population environment or null.
 */
function normalisePopulationEnvironmentReference(
  candidate
) {
  if (
    !isPlainObjectCandidate(
      candidate
    )
  ) {
    return null;
  }

  const ownedEnvironment =
    resolveOwnedPopulationEnvironment(
      candidate
    );

  if (
    isPopulationEnvironmentReference(
      ownedEnvironment
    )
  ) {
    return ownedEnvironment;
  }

  if (
    isPopulationEnvironmentReference(
      candidate
    )
  ) {
    return candidate;
  }

  return null;
}

/**
 * Resolve an environment owned by a wrapper, population, or runtime.
 *
 * Runtime owners may expose flat compatibility fields such as wallPolicy.
 * Those fields must not cause the runtime itself to be mistaken for a
 * PopulationEnvironment before its active population is inspected.
 *
 * @param {object} candidate - Environment owner candidate.
 * @returns {object|null} Owned environment or null.
 */
function resolveOwnedPopulationEnvironment(
  candidate
) {
  const candidateIsRuntimeOwner =
    isPopulationRuntimeOwnerCandidate(
      candidate
    );

  const explicitPopulation =
    !candidateIsRuntimeOwner &&
    isPlainObjectCandidate(
      candidate.population
    )
      ? candidate.population
      : null;

  const activePopulation =
    resolveActivePopulationCandidate(
      candidate
    );

  const runtime =
    isPlainObjectCandidate(
      candidate.runtime
    )
      ? candidate.runtime
      : null;

  const runtimeActivePopulation =
    resolveActivePopulationCandidate(
      runtime
    );

  return firstObjectCandidate(
    candidate.environment,
    explicitPopulation?.environment,
    activePopulation?.environment,
    runtime?.environment,
    runtimeActivePopulation?.environment
  );
}

/**
 * Resolve an active population from a runtime-like owner without allowing a
 * failed accessor to break per-frame movement resolution.
 *
 * @param {object|null} candidate - Runtime-like owner.
 * @returns {object|null} Active population or null.
 */
function resolveActivePopulationCandidate(
  candidate
) {
  if (
    !isPlainObjectCandidate(
      candidate
    )
  ) {
    return null;
  }

  if (
    typeof candidate.getActivePopulation ===
      "function"
  ) {
    try {
      const activePopulation =
        candidate.getActivePopulation();

      if (
        isPlainObjectCandidate(
          activePopulation
        )
      ) {
        return activePopulation;
      }
    } catch (_error) {
      // Continue through the plain-property compatibility path.
    }
  }

  return isPlainObjectCandidate(
    candidate.activePopulation
  )
    ? candidate.activePopulation
    : null;
}

/**
 * Convert one value into population services when possible.
 *
 * @param {unknown} candidate - Services or owner candidate.
 * @returns {object|null} Population services or null.
 */
function normalisePopulationServicesReference(
  candidate
) {
  if (
    isPopulationServicesReference(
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

  const candidateIsRuntimeOwner =
    isPopulationRuntimeOwnerCandidate(
      candidate
    );

  const explicitPopulation =
    !candidateIsRuntimeOwner &&
    isPlainObjectCandidate(
      candidate.population
    )
      ? candidate.population
      : null;

  const activePopulation =
    resolveActivePopulationCandidate(
      candidate
    );

  const runtime =
    isPlainObjectCandidate(
      candidate.runtime
    )
      ? candidate.runtime
      : null;

  const runtimeActivePopulation =
    resolveActivePopulationCandidate(
      runtime
    );

  return firstObjectCandidate(
    candidate.services,
    explicitPopulation?.services,
    activePopulation?.services,
    runtime?.services,
    runtimeActivePopulation?.services
  );
}

/**
 * Determine whether a candidate is the population runtime itself.
 *
 * The retired runtime.population singleton shares its property name with
 * explicit context wrappers that legitimately expose population. Canonical
 * runtimes also own the keyed populations collection or an active-population
 * accessor/property, so use those stable markers to prevent the retired
 * singleton from being mistaken for an explicit population wrapper.
 *
 * @param {unknown} candidate - Runtime or context candidate.
 * @returns {boolean} True when candidate is a population runtime owner.
 */
function isPopulationRuntimeOwnerCandidate(
  candidate
) {
  if (
    !isPlainObjectCandidate(
      candidate
    )
  ) {
    return false;
  }

  if (
    typeof candidate.getActivePopulation ===
      "function" ||
    isPlainObjectCandidate(
      candidate.activePopulation
    )
  ) {
    return true;
  }

  const populations =
    candidate.populations;

  return Boolean(
    populations instanceof
      Map ||
    Array.isArray(
      populations
    ) ||
    isPlainObjectCandidate(
      populations
    )
  );
}

/**
 * Determine whether a value exposes the Region-restriction environment API.
 *
 * Runtime owners may retain compatibility properties such as
 * regionRestrictionIndex. Property presence alone is therefore not sufficient
 * to identify an environment. Require one of the narrow behaviour methods
 * supplied by PopulationEnvironment or Region-only test doubles.
 *
 * @param {unknown} candidate - Environment candidate.
 * @returns {boolean} True when Region-restriction capabilities are present.
 */
function hasRegionRestrictionEnvironmentSurface(
  candidate
) {
  return Boolean(
    isPlainObjectCandidate(
      candidate
    ) &&
    (
      typeof candidate.getRegionRestrictionIndex ===
        "function" ||
      typeof candidate.getRegionRestrictionDiagnostics ===
        "function" ||
      typeof candidate.isRegionRestrictionActive ===
        "function" ||
      typeof candidate.isMovementPointAllowed ===
        "function" ||
      typeof candidate.isPointAllowedByRegionRestriction ===
        "function" ||
      typeof candidate.isPointSpawnableByRegionRestriction ===
        "function" ||
      typeof candidate.sampleAllowedRegionPoint ===
        "function" ||
      typeof candidate.sampleSpawnRegionPoint ===
        "function"
    )
  );
}

/**
 * Determine whether a value looks like a population environment.
 *
 * @param {unknown} candidate - Environment candidate.
 * @returns {boolean} True when the environment surface is present.
 */
function isPopulationEnvironmentReference(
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
      typeof candidate.getEcologyNodes ===
        "function" ||
      hasRegionRestrictionEnvironmentSurface(
        candidate
      ) ||
      isPlainObjectCandidate(
        candidate.walls
      ) ||
      isPlainObjectCandidate(
        candidate.ecology
      ) ||
      Array.isArray(
        candidate.ecologyNodes
      )
    )
  );
}

/**
 * Determine whether a value looks like population services.
 *
 * @param {unknown} candidate - Services candidate.
 * @returns {boolean} True when the service surface is present.
 */
function isPopulationServicesReference(
  candidate
) {
  return Boolean(
    isPlainObjectCandidate(
      candidate
    ) &&
    (
      isPlainObjectCandidate(
        candidate.movement
      ) ||
      isPlainObjectCandidate(
        candidate.trails
      ) ||
      isPlainObjectCandidate(
        candidate.renderLayer
      ) ||
      isPlainObjectCandidate(
        candidate.squashing
      ) ||
      isPlainObjectCandidate(
        candidate.ecology
      )
    )
  );
}

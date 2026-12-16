// scripts/simulation/trails/proceduralTrailRegionContext.js
// Purpose: Adapt explicit options, population environments, and services to a Region constraint.

import {
  isPointAllowedByRegionRestriction
} from "../../spatial/regionRestrictionIndex.js";

import {
  resolvePositiveNumber,
  resolveIntegerAtLeast
} from "./proceduralTrailValues.js";

import {
  DEFAULT_REGION_POINT_SAMPLE_ATTEMPTS,
  DEFAULT_REGION_SEGMENT_SAMPLE_SPACING_PX
} from "./proceduralTrailDefaults.js";

/**
 * Create a normalised Region constraint for procedural trail generation.
 *
 * @param {object} options - Trail generation options.
 * @returns {Readonly<object>} Region constraint.
 */
export function createTrailRegionConstraint(
  options = {}
) {
  const source =
    options &&
    typeof options ===
      "object"
      ? options
      : {};

  const environment =
    source.environment ??
    null;

  const services =
    source.services ??
    null;

  const regionRestrictions =
    services?.regionRestrictions ??
    services ??
    null;

  const index =
    source.regionRestrictionIndex ??
    source.regionRestrictions?.index ??
    source.regionRestriction?.index ??
    environment?.getRegionRestrictionIndex?.() ??
    environment?.regionRestrictionIndex ??
    regionRestrictions?.getRegionRestrictionIndex?.() ??
    regionRestrictions?.regionRestrictionIndex ??
    regionRestrictions?.index ??
    null;

  const diagnostics =
    source.regionRestrictionDiagnostics ??
    source.regionRestrictions?.diagnostics ??
    environment?.getRegionRestrictionDiagnostics?.() ??
    environment?.regionRestrictionDiagnostics ??
    regionRestrictions?.getDiagnostics?.() ??
    regionRestrictions?.diagnostics ??
    null;

  const pointAllowed =
    resolveTrailRegionPointAllowedPredicate(
      source,
      index
    );

  const active =
    resolveTrailRegionConstraintActive({
      source,
      index,
      diagnostics,
      pointAllowed
    });

  if (
    active !==
      true ||
    typeof pointAllowed !==
      "function"
  ) {
    return Object.freeze({
      active:
        false
    });
  }

  return Object.freeze({
    active:
      true,

    pointAllowed,

    samplePoint:
      resolveTrailRegionSamplePointFunction(
        source
      ),

    restrictsToHabitat:
      resolveTrailRegionRestrictsToHabitat({
        source,
        index,
        diagnostics
      }),

    segmentSampleSpacingPx:
      resolveTrailRegionSegmentSampleSpacing(
        source
      ),

    maximumSampleAttempts:
      resolveTrailRegionMaximumSampleAttempts(
        source
      )
  });
}

/**
 * Resolve the point predicate used by Region-aware trails.
 *
 * @param {object} source - Trail generation options.
 * @param {object|null} index - Region restriction index.
 * @returns {Function|null} Predicate or null.
 */
function resolveTrailRegionPointAllowedPredicate(
  source,
  index
) {
  const environment =
    source.environment ??
    null;

  const services =
    source.services ??
    null;

  const regionRestrictions =
    services?.regionRestrictions ??
    services ??
    null;

  if (
    typeof source.isTrailPointAllowed ===
      "function"
  ) {
    return source.isTrailPointAllowed;
  }

  if (
    typeof source.isPointAllowed ===
      "function"
  ) {
    return source.isPointAllowed;
  }

  if (
    typeof source.isMovementPointAllowed ===
      "function"
  ) {
    return source.isMovementPointAllowed;
  }

  if (
    typeof source.isPointAllowedByRegionRestriction ===
      "function"
  ) {
    return source.isPointAllowedByRegionRestriction;
  }

  if (
    typeof environment?.isTrailPointAllowed ===
      "function"
  ) {
    return environment.isTrailPointAllowed.bind(
      environment
    );
  }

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
    typeof regionRestrictions?.isMovementPointAllowed ===
      "function"
  ) {
    return regionRestrictions.isMovementPointAllowed.bind(
      regionRestrictions
    );
  }

  if (
    typeof regionRestrictions?.isPointAllowed ===
      "function"
  ) {
    return regionRestrictions.isPointAllowed.bind(
      regionRestrictions
    );
  }

  if (index) {
    return (
      x,
      y
    ) =>
      isPointAllowedByRegionRestriction(
        index,
        x,
        y
      );
  }

  return null;
}

/**
 * Resolve a Region point sampler from options or services.
 *
 * @param {object} source - Trail generation options.
 * @returns {Function|null} Sampler or null.
 */
function resolveTrailRegionSamplePointFunction(
  source
) {
  const environment =
    source.environment ??
    null;

  const services =
    source.services ??
    null;

  const regionRestrictions =
    services?.regionRestrictions ??
    services ??
    null;

  if (
    typeof source.sampleTrailRegionPoint ===
      "function"
  ) {
    return source.sampleTrailRegionPoint;
  }

  if (
    typeof source.sampleAllowedRegionPoint ===
      "function"
  ) {
    return source.sampleAllowedRegionPoint;
  }

  if (
    typeof environment?.sampleTrailRegionPoint ===
      "function"
  ) {
    return environment.sampleTrailRegionPoint.bind(
      environment
    );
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
    typeof regionRestrictions?.sampleAllowedRegionPoint ===
      "function"
  ) {
    return regionRestrictions.sampleAllowedRegionPoint.bind(
      regionRestrictions
    );
  }

  return null;
}

/**
 * Determine whether Region constraints are active for trails.
 *
 * @param {object} options - Active resolution inputs.
 * @returns {boolean} True when Region checks should run.
 */
function resolveTrailRegionConstraintActive({
  source,
  index,
  diagnostics,
  pointAllowed
}) {
  if (
    source.regionRestrictionActive ===
      false ||
    source.regionRestrictions?.active ===
      false
  ) {
    return false;
  }

  if (
    source.regionRestrictionActive ===
      true ||
    source.regionRestrictions?.active ===
      true ||
    diagnostics?.active ===
      true ||
    index?.active ===
      true
  ) {
    return true;
  }

  const environment =
    source.environment ??
    null;

  if (
    typeof environment?.isRegionRestrictionActive ===
      "function" &&
    environment.isRegionRestrictionActive() ===
      true
  ) {
    return true;
  }

  const regionRestrictions =
    source.services?.regionRestrictions ??
    source.services ??
    null;

  if (
    typeof regionRestrictions?.isActive ===
      "function" &&
    regionRestrictions.isActive() ===
      true
  ) {
    return true;
  }

  return typeof pointAllowed ===
    "function" &&
    index?.active ===
      true;
}

/**
 * Determine whether Region rules describe an allowed habitat instead of only
 * an exclusion veto.
 *
 * @param {object} options - Restriction inputs.
 * @returns {boolean} True when endpoints should be sampled from habitat.
 */
function resolveTrailRegionRestrictsToHabitat({
  source,
  index,
  diagnostics
}) {
  if (
    source.trailRegionRestrictsToHabitat ===
      true
  ) {
    return true;
  }

  if (
    source.trailRegionRestrictsToHabitat ===
      false
  ) {
    return false;
  }

  if (
    diagnostics?.confineActive ===
      true ||
    diagnostics?.allowedActive ===
      true ||
    diagnostics?.confineRegionCount >
      0 ||
    diagnostics?.allowedRegionCount >
      0
  ) {
    return true;
  }

  if (
    index?.confineActive ===
      true ||
    index?.allowedActive ===
      true
  ) {
    return true;
  }

  if (
    Array.isArray(
      index?.confineTags
    ) &&
    index.confineTags.length >
      0
  ) {
    return true;
  }

  if (
    Array.isArray(
      index?.allowedRegions
    ) &&
    index.allowedRegions.length >
      0
  ) {
    return true;
  }

  return false;
}

/**
 * Resolve spacing for extra Region checks between sampled trail points.
 *
 * @param {object} source - Trail generation options.
 * @returns {number} Segment sample spacing in pixels.
 */
function resolveTrailRegionSegmentSampleSpacing(
  source
) {
  return resolvePositiveNumber(
    source.trailRegionSegmentSampleSpacingPx ??
      source.regionSegmentSampleSpacingPx,
    DEFAULT_REGION_SEGMENT_SAMPLE_SPACING_PX
  );
}

/**
 * Resolve retry count for Region point sampling.
 *
 * @param {object} source - Trail generation options.
 * @returns {number} Attempt count.
 */
function resolveTrailRegionMaximumSampleAttempts(
  source
) {
  return resolveIntegerAtLeast(
    source.maximumRegionPointSampleAttempts ??
      source.trailMaximumRegionPointSampleAttempts,
    1,
    DEFAULT_REGION_POINT_SAMPLE_ATTEMPTS
  );
}

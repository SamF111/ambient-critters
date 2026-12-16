// scripts/critters/species/ants/antPlacement.js
// Purpose: Resolve placement capabilities and choose allowed initial and respawn positions.

import {
  MODULE_TITLE
} from "../../../module/moduleConstants.js";

import {
  resolvePopulationEnvironmentReference,
  resolvePopulationServicesReference
} from "../../../runtime/runtimeReferences.js";

import {
  samplePointAllowedByRegionRestriction
} from "../../../spatial/regionRestrictionIndex.js";

import {
  REGION_BEHAVIOUR_TAG_IDS
} from "../../../config/regionTagConfiguration.js";

import {
  randomRange
} from "./antLifecycleRandom.js";

import {
  normaliseSceneRectangle
} from "./antTypeValues.js";

/**
 * Maximum candidate placements tested when an active Region restriction rejects
 * an ant's preferred spawn point. This is deliberately high enough for small
 * tagged Regions while still failing quickly for impossible configurations.
 */
const DEFAULT_REGION_RESTRICTED_PLACEMENT_ATTEMPTS =
  64;

/**
 * Resolve the environment available during ant placement.
 *
 * Initial construction and respawn both need Region placement data. The
 * population environment owns that data when the runtime model is present.
 *
 * @param {object} options - Placement owner candidates.
 * @returns {object|null} Population environment or null.
 */
export function resolveAntPlacementEnvironment({
  runtime,
  population,
  environment
}) {
  return resolvePopulationEnvironmentReference(
    {
      environment
    },
    population,
    runtime
  );
}

/**
 * Resolve population services available during ant placement.
 *
 * @param {object} options - Service owner candidates.
 * @returns {object|null} Population services or null.
 */
export function resolveAntPlacementServices({
  runtime,
  population,
  services
}) {
  return resolvePopulationServicesReference(
    {
      services
    },
    population,
    runtime
  );
}

/**
 * Resolve the Region restriction service used by ant spawn placement.
 *
 * Stage 4.5a stores the Region restriction index behind the population
 * environment and service collection. Ant placement consumes only the narrow
 * point-validation capability so it does not import Region index helpers or
 * know how the index was built.
 *
 * @param {object} options - Candidate owners.
 * @returns {object|null} Region restriction capability or null.
 */
export function resolveAntPlacementRestriction({
  environment,
  services,
  population
}) {
  return firstAntPlacementRestrictionCandidate([
    services?.regionRestrictions,
    environment,
    population?.services?.regionRestrictions,
    population?.environment
  ]);
}

/**
 * Return the first candidate that exposes Region placement checks.
 *
 * @param {readonly unknown[]} candidates - Candidate services/environments.
 * @returns {object|null} Usable capability or null.
 */
function firstAntPlacementRestrictionCandidate(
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
      isAntPlacementRestrictionCandidate(
        candidate
      )
    ) {
      return candidate;
    }
  }

  return null;
}

/**
 * Determine whether a candidate can validate spawn points.
 *
 * @param {unknown} candidate - Candidate service or environment.
 * @returns {boolean} True when usable.
 */
function isAntPlacementRestrictionCandidate(
  candidate
) {
  return Boolean(
    candidate &&
    typeof candidate ===
      "object" &&
    (
      typeof candidate.isSpawnPointAllowed ===
        "function" ||
      typeof candidate.isPointAllowed ===
        "function" ||
      typeof candidate.isPointAllowedByRegionRestriction ===
        "function" ||
      typeof candidate.sampleSpawnRegionPoint ===
        "function" ||
      typeof candidate.sampleTaggedRegionPoint ===
        "function"
    )
  );
}

/**
 * Normalise a Region placement restriction capability.
 *
 * @param {unknown} value - Candidate service/environment.
 * @returns {object|null} Usable capability or null.
 */
function normaliseAntPlacementRestriction(
  value
) {
  return isAntPlacementRestrictionCandidate(
    value
  )
    ? value
    : null;
}

/**
 * Create a placement that satisfies the active Region restriction.
 *
 * When no Region restriction capability exists, this returns the first
 * candidate and preserves legacy deterministic placement. When a capability is
 * present, rejected candidates are resampled until an allowed point is found or
 * the retry cap is exhausted. Respawn placement may fall back to ordinary Scene
 * placement after preferred Region attempts are rejected.
 *
 * @param {object} options - Placement options.
 * @returns {Readonly<object>} Allowed placement.
 */
function createAllowedAntPlacement({
  createCandidate,
  createFallbackCandidate = null,
  createSpawnRegionCandidate = null,
  createRestrictedCandidate = null,
  placementRestriction,
  preset,
  contextLabel
}) {
  if (
    typeof createCandidate !==
      "function"
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel} requires a placement candidate factory.`
    );
  }

  if (
    typeof createSpawnRegionCandidate ===
      "function"
  ) {
    const spawnRegionCandidate =
      createSpawnRegionCandidate();

    if (spawnRegionCandidate) {
      return spawnRegionCandidate;
    }
  }

  if (!placementRestriction) {
    const unrestrictedCandidate =
      createCandidate();

    if (unrestrictedCandidate) {
      return unrestrictedCandidate;
    }

    if (
      typeof createFallbackCandidate ===
        "function"
    ) {
      return createFallbackCandidate();
    }

    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} could not create a placement candidate.`
    );
  }

  const maximumAttempts =
    resolveRestrictedPlacementAttemptCount(
      preset
    );

  const hasRestrictedCandidateFactory =
    typeof createRestrictedCandidate ===
      "function";

  let lastCandidate =
    null;

  if (
    hasRestrictedCandidateFactory
  ) {
    for (
      let attempt = 0;
      attempt < maximumAttempts;
      attempt += 1
    ) {
      const candidate =
        createRestrictedCandidate();

      if (!candidate) {
        continue;
      }

      lastCandidate =
        candidate;

      if (
        isAntPlacementAllowedByRestriction(
          placementRestriction,
          candidate
        )
      ) {
        return candidate;
      }
    }
  }

  for (
    let attempt = 0;
    attempt < maximumAttempts;
    attempt += 1
  ) {
    const candidate =
      createCandidate() ??
      (
        typeof createFallbackCandidate ===
          "function"
          ? createFallbackCandidate()
          : null
      );

    if (!candidate) {
      continue;
    }

    lastCandidate =
      candidate;

    if (
      isAntPlacementAllowedByRestriction(
        placementRestriction,
        candidate
      )
    ) {
      return candidate;
    }
  }

  throw new Error(
    `${MODULE_TITLE} | ${contextLabel} could not find a point allowed by the active Region restriction after ${maximumAttempts} attempts. Last candidate: ${describePlacementCandidate(lastCandidate)}.`
  );
}

/**
 * Determine whether one ant placement satisfies Region restrictions.
 *
 * True wins across supported call shapes. This keeps species placement tolerant
 * of environment/service adapters that accept either point objects or x/y
 * arguments.
 *
 * @param {object|null} placementRestriction - Restriction capability.
 * @param {object} placement - Candidate placement.
 * @returns {boolean} True when allowed.
 */
function isAntPlacementAllowedByRestriction(
  placementRestriction,
  placement
) {
  if (!placementRestriction) {
    return true;
  }

  const x =
    Number(
      placement?.x
    );

  const y =
    Number(
      placement?.y
    );

  if (
    !Number.isFinite(
      x
    ) ||
    !Number.isFinite(
      y
    )
  ) {
    return false;
  }

  const point =
    Object.freeze({
      x,
      y
    });

  let sawBoolean =
    false;

  const methods = [
    "isSpawnPointAllowed",
    "isPointAllowed",
    "isPointAllowedByRegionRestriction"
  ];

  for (
    const methodName of
    methods
  ) {
    const method =
      placementRestriction[
        methodName
      ];

    if (
      typeof method !==
        "function"
    ) {
      continue;
    }

    for (
      const args of
      [
        [
          point
        ],
        [
          x,
          y
        ]
      ]
    ) {
      try {
        const result =
          method.call(
            placementRestriction,
            ...args
          );

        if (
          result ===
            true
        ) {
          return true;
        }

        if (
          result ===
            false
        ) {
          sawBoolean =
            true;
        }
      } catch (_error) {
        // Try the next supported call shape.
      }
    }
  }

  return sawBoolean
    ? false
    : true;
}

/**
 * Resolve the retry cap for Region-restricted placement.
 *
 * @param {object|null} preset - Active preset.
 * @returns {number} Attempt count.
 */
function resolveRestrictedPlacementAttemptCount(
  preset
) {
  const configuredValue =
    Number(
      preset?.regionRestrictionSpawnAttemptCount ??
      preset?.restrictedSpawnAttemptCount
    );

  if (
    Number.isInteger(
      configuredValue
    ) &&
    configuredValue >=
      1
  ) {
    return Math.min(
      512,
      configuredValue
    );
  }

  return DEFAULT_REGION_RESTRICTED_PLACEMENT_ATTEMPTS;
}

/**
 * Format one failed placement for error diagnostics.
 *
 * @param {object|null} placement - Candidate placement.
 * @returns {string} Human-readable coordinates.
 */
function describePlacementCandidate(
  placement
) {
  if (!placement) {
    return "none";
  }

  const x =
    Number(
      placement.x
    );

  const y =
    Number(
      placement.y
    );

  return (
    Number.isFinite(
      x
    ) &&
    Number.isFinite(
      y
    )
  )
    ? `x=${x.toFixed(1)}, y=${y.toFixed(1)}`
    : "invalid";
}

/**
 * Create the world-space position and heading for one ant lifecycle.
 *
 * Spawn Regions are preferred when configured. Otherwise placement uses the
 * active movement Region restriction, then ordinary Scene-random placement.
 *
 * @param {object} options - Placement values.
 * @returns {{x:number,y:number,rotation:number}} Ant placement.
 */
export function createInitialAntPlacement({
  random,
  preset,
  sceneRect,
  placementRestriction,
  placementStrategy
}) {
  const validRestriction =
    normaliseAntPlacementRestriction(
      placementRestriction
    );

  if (
    placementStrategy ===
      "initial"
  ) {
    return createAllowedAntPlacement({
      createCandidate:
        () =>
          createRandomSceneAntPlacement({
            random,
            sceneRect
          }),
      createSpawnRegionCandidate:
        () =>
          createSpawnRegionAntPlacement({
            random,
            sceneRect,
            placementRestriction:
              validRestriction
          }),
      createRestrictedCandidate:
        () =>
          createRegionRestrictedRandomAntPlacement({
            random,
            sceneRect,
            placementRestriction:
              validRestriction
          }),
      placementRestriction:
        validRestriction,
      preset,
      contextLabel:
        "initial ant placement"
    });
  }

  return createAllowedAntPlacement({
    createCandidate:
      () =>
        createRandomSceneAntPlacement({
          random,
          sceneRect
        }),
    createSpawnRegionCandidate:
      () =>
        createSpawnRegionAntPlacement({
          random,
          sceneRect,
          placementRestriction:
            validRestriction
        }),
    createRestrictedCandidate:
      () =>
        createRegionRestrictedRandomAntPlacement({
          random,
          sceneRect,
          placementRestriction:
            validRestriction
        }),
    placementRestriction:
      validRestriction,
    preset,
    contextLabel:
      "ant respawn placement"
  });
}

/**
 * Create an unconstrained random Scene placement.
 *
 * @param {object} options - Placement values.
 * @param {Function} options.random - Seeded random-number function.
 * @param {object} options.sceneRect - Scene rectangle.
 * @returns {Readonly<object>} Random placement.
 */
function createRandomSceneAntPlacement({
  random,
  sceneRect
}) {
  const validSceneRect =
    normaliseSceneRectangle(
      sceneRect
    );

  return Object.freeze({
    x:
      randomRange(
        random,
        validSceneRect.left,
        validSceneRect.right
      ),

    y:
      randomRange(
        random,
        validSceneRect.top,
        validSceneRect.bottom
      ),

    rotation:
      randomRange(
        random,
        0,
        Math.PI *
          2
      )
  });
}

/**
 * Create spawn-Region placement for an ant.
 *
 * @param {object} options - Placement values.
 * @returns {{x:number,y:number,rotation:number}|null} Spawn Region placement.
 */
function createSpawnRegionAntPlacement({
  random,
  sceneRect,
  placementRestriction
}) {
  if (
    typeof placementRestriction?.sampleSpawnRegionPoint !==
      "function"
  ) {
    return null;
  }

  const point =
    placementRestriction.sampleSpawnRegionPoint({
      random,
      sceneRect,
      maximumAttempts:
        128
    });

  if (!point) {
    return null;
  }

  const antTwoSidedEntry =
    Array.isArray(
      point.tags
    ) &&
    point.tags.includes(
      REGION_BEHAVIOUR_TAG_IDS.ANT_TWO_SIDED_ENTRY
    );

  const regionRestrictionFree =
    point.regionRestrictionFree ===
      true;

  return Object.freeze({
    x:
      point.x,
    y:
      point.y,
    rotation:
      randomRange(
        random,
        -Math.PI,
        Math.PI
      ),
    spawnRegionSpawn:
      true,
    spawnRegionId:
      point.regionId ??
      null,
    spawnRegionFree:
      regionRestrictionFree,
    antTwoSidedEntry,
    antEntrySideMode:
      antTwoSidedEntry
        ? "both-sides"
        : "same-side",
    regionRestrictionFree:
      regionRestrictionFree
  });
}

/**
 * Create direct Region-aware random placement for an ant.
 *
 * This avoids whole-Scene rejection sampling when the active Scene uses
 * Confine Regions. Source-wall/trail candidates remain preferred; this is the
 * fast fallback once preferred candidates are outside the allowed Region.
 *
 * @param {object} options - Placement values.
 * @returns {{x:number,y:number,rotation:number}|null} Region placement.
 */
function createRegionRestrictedRandomAntPlacement({
  random,
  sceneRect,
  placementRestriction
}) {
  const point =
    samplePointAllowedByRegionRestriction({
      index:
        resolveAntPlacementRestrictionIndex(
          placementRestriction
        ),
      random,
      sceneRect,
      maximumAttempts:
        128
    });

  if (!point) {
    return null;
  }

  return Object.freeze({
    x:
      point.x,
    y:
      point.y,
    rotation:
      randomRange(
        random,
        -Math.PI,
        Math.PI
      )
  });
}

/**
 * Resolve the Region index exposed by a placement restriction capability.
 *
 * @param {object|null} placementRestriction - Restriction capability.
 * @returns {Readonly<object>|null} Region restriction index or null.
 */
function resolveAntPlacementRestrictionIndex(
  placementRestriction
) {
  if (!placementRestriction) {
    return null;
  }

  if (
    typeof placementRestriction.getRegionRestrictionIndex ===
      "function"
  ) {
    return placementRestriction.getRegionRestrictionIndex();
  }

  return placementRestriction.regionRestrictionIndex ??
    placementRestriction.index ??
    null;
}

/**
 * Normalise ant Region-entry side-mode metadata.
 *
 * @param {unknown} value - Candidate mode.
 * @param {string} fallback - Fallback mode.
 * @returns {"both-sides"|"same-side"} Normalised mode.
 */
export function normaliseAntEntrySideMode(
  value,
  fallback
) {
  return value ===
    "both-sides"
    ? "both-sides"
    : fallback ===
      "both-sides"
      ? "both-sides"
      : "same-side";
}

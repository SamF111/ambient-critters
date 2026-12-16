// Purpose: Adapt Region placement capabilities and select validated spawn candidates.

import {
  MODULE_TITLE
} from "../../../module/moduleConstants.js";

/**
 * Maximum candidate placements tested when an active Region restriction rejects
 * a cockroach's preferred spawn point.
 */
const DEFAULT_REGION_RESTRICTED_PLACEMENT_ATTEMPTS =
  64;

/**
 * Resolve the Region restriction service used by cockroach spawn placement.
 *
 * @param {object} options - Candidate owners.
 * @returns {object|null} Region restriction capability or null.
 */
export function resolveCockroachPlacementRestriction({
  environment,
  services,
  population
}) {
  return firstCockroachPlacementRestrictionCandidate([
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
function firstCockroachPlacementRestrictionCandidate(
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
      isCockroachPlacementRestrictionCandidate(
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
function isCockroachPlacementRestrictionCandidate(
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
export function normaliseCockroachPlacementRestriction(
  value
) {
  return isCockroachPlacementRestrictionCandidate(
    value
  )
    ? value
    : null;
}

/**
 * Create a placement that satisfies the active Region restriction.
 *
 * Spawn and harbourage Regions are preferred. If active Region restrictions
 * are present, direct Region sampling is used before ordinary Scene candidates
 * are tried.
 *
 * @param {object} options - Placement options.
 * @returns {Readonly<object>} Allowed placement.
 */
export function createAllowedCockroachPlacement({
  createCandidate,
  createFallbackCandidate,
  createSpawnRegionCandidate = null,
  createHarbourageRegionCandidate = null,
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
      `${MODULE_TITLE} | ${contextLabel} requires placement candidate factories.`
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

  if (
    typeof createHarbourageRegionCandidate ===
      "function"
  ) {
    const harbourageRegionCandidate =
      createHarbourageRegionCandidate();

    if (harbourageRegionCandidate) {
      return harbourageRegionCandidate;
    }
  }

  if (!placementRestriction) {
    return createCandidate() ??
      (
        typeof createFallbackCandidate ===
          "function"
          ? createFallbackCandidate()
          : null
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
        isCockroachPlacementAllowedByRestriction(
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
      isCockroachPlacementAllowedByRestriction(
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
 * Determine whether one placement satisfies Region restrictions.
 *
 * @param {object|null} placementRestriction - Restriction capability.
 * @param {object} placement - Candidate placement.
 * @returns {boolean} True when allowed.
 */
export function isCockroachPlacementAllowedByRestriction(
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
 * Format one failed placement for diagnostics.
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

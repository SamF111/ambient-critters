// scripts/critterState/critterPerception.js

/**
 * Purpose
 *
 * This module owns generic read-only critter perception queries. It allows
 * future predators, prey, flocking critters, and social critters to ask what is
 * nearby without hard-coding any species behaviour into the animation loop.
 *
 * Perception does not move, frighten, hunt, flee, squash, spawn, or despawn
 * anything by itself. Existing ants and cockroaches remain behaviour-neutral
 * unless their species code deliberately consumes these helpers later.
 */

import {selectNearbyCritters} from "../spatial/liveCritterQueries.js";
import {
  DEFAULT_CRITTER_PERCEPTION_DEBUG_SAMPLE_LIMIT,
  DEFAULT_CRITTER_PERCEPTION_LIMIT,
  DEFAULT_CRITTER_PERCEPTION_RADIUS_PX
} from "../module/moduleConstants.js";

const LIVING_LIFECYCLE_STATE =
  "alive";

const NON_LIVING_LIFECYCLE_STATES =
  Object.freeze(new Set([
    "dead",
    "dead-hold",
    "fading",
    "squashed",
    "despawned"
  ]));

/**
 * Create a lazy perception query object for one critter.
 *
 * Behaviour contexts can carry this object cheaply. Nearby critters are not
 * scanned until a species explicitly calls getSnapshot(), getNearbyCritters(),
 * or getNearestCritter().
 *
 * @param {object|null} sourceCritter - Source critter state.
 * @param {object} [baseOptions={}] - Shared query options.
 * @returns {Readonly<object>} Lazy query helper.
 */
export function createCritterPerceptionQuery(
  sourceCritter,
  baseOptions = {}
) {
  const safeBaseOptions =
    isPlainObject(
      baseOptions
    )
      ? baseOptions
      : {};

  const createOptions =
    (overrides = {}) => ({
      ...safeBaseOptions,
      ...(
        isPlainObject(
          overrides
        )
          ? overrides
          : {}
      )
    });

  return Object.freeze({
    getSnapshot:
      (options = {}) =>
        createCritterPerceptionSnapshot(
          sourceCritter,
          createOptions(
            options
          )
        ),

    getNearbyCritters:
      (options = {}) =>
        createCritterPerceptionSnapshot(
          sourceCritter,
          createOptions(
            options
          )
        ).nearbyCritters,

    getNearestCritter:
      (options = {}) =>
        getNearestCritterSnapshot(
          sourceCritter,
          createOptions(
            options
          )
        )
  });
}

/**
 * Create a complete read-only perception snapshot for one source critter.
 *
 * @param {object|null} sourceCritter - Source critter state.
 * @param {object} [options={}] - Query options.
 * @param {object|null} [options.runtime=null] - Ambient Critters runtime.
 * @param {readonly object[]|null} [options.critters=null] - Candidate critters.
 * @param {number} [options.radiusPx] - Search radius in pixels.
 * @param {number} [options.limit] - Maximum returned candidates.
 * @param {boolean} [options.sameLevelOnly=true] - Require level compatibility.
 * @param {boolean} [options.includeDead=false] - Include non-living critters.
 * @param {boolean} [options.includeHidden=false] - Include hidden/invisible critters.
 * @param {boolean} [options.includeSelf=false] - Include the source critter.
 * @param {readonly string[]|string|null} [options.typeIds=null] - Type include filter.
 * @param {readonly string[]|string|null} [options.presetIds=null] - Preset include filter.
 * @param {readonly string[]|string|null} [options.populationIds=null] - Population include filter.
 * @param {readonly string[]|string|null} [options.excludeTypeIds=null] - Type exclude filter.
 * @param {readonly string[]|string|null} [options.excludePresetIds=null] - Preset exclude filter.
 * @param {readonly string[]|string|null} [options.excludePopulationIds=null] - Population exclude filter.
 * @returns {Readonly<object>} Perception snapshot.
 */
export function createCritterPerceptionSnapshot(
  sourceCritter,
  options = {}
) {
  const sourcePoint =
    normaliseCritterPoint(
      sourceCritter
    );

  const radiusPx =
    normaliseNonNegativeFiniteNumber(
      options?.radiusPx,
      DEFAULT_CRITTER_PERCEPTION_RADIUS_PX
    );

  const limit =
    normaliseNonNegativeInteger(
      options?.limit,
      DEFAULT_CRITTER_PERCEPTION_LIMIT
    );

  const currentTime =
    normaliseNullableFiniteNumber(
      options?.currentTime
    ) ??
    Date.now();

  const sameLevelOnly =
    options?.sameLevelOnly !==
      false;

  const filters =
    createPerceptionFilterState(
      options
    );

  const candidates =
    collectPerceptionCandidateCritters(
      options
    );

  if (!sourcePoint) {
    return Object.freeze({
      source:
        createCritterPerceptionSubjectSnapshot(
          sourceCritter,
          null
        ),
      currentTime,
      radiusPx,
      limit,
      sameLevelOnly,
      includeDead:
        options?.includeDead === true,
      includeHidden:
        options?.includeHidden === true,
      includeSelf:
        options?.includeSelf === true,
      filters:
        createPerceptionFilterSnapshot(
          filters
        ),
      candidatesConsidered:
        candidates.length,
      nearbyCount:
        0,
      nearestCritter:
        null,
      nearbyCritters:
        Object.freeze([])
    });
  }

  const sourceLevel =
    normalisePerceptionLevelDescriptor(
      sourceCritter,
      null
    );

  const matches = [];

  const rawCandidates = Array.isArray(options?.critters) ? options.critters :
    Array.isArray(options?.runtime?.critters) ? options.runtime.critters : [];
  const nearbyCandidates = selectNearbyCritters(rawCandidates, sourcePoint.x, sourcePoint.y, radiusPx);
  // Keep the original filtered collection for custom/mutable scan fallbacks.
  for (const candidate of nearbyCandidates === rawCandidates ? candidates : nearbyCandidates) {
    const candidateSnapshot =
      createPerceptionCandidateSnapshot({
        sourceCritter,
        sourcePoint,
        sourceLevel,
        candidate,
        radiusPx,
        sameLevelOnly,
        filters,
        includeSelf:
          options?.includeSelf === true,
        includeDead:
          options?.includeDead === true,
        includeHidden:
          options?.includeHidden === true
      });

    if (!candidateSnapshot) {
      continue;
    }

    matches.push(
      candidateSnapshot
    );
  }

  matches.sort(
    (first, second) =>
      first.distanceSquared -
      second.distanceSquared
  );

  const limitedMatches =
    matches.slice(
      0,
      limit
    );

  return Object.freeze({
    source:
      createCritterPerceptionSubjectSnapshot(
        sourceCritter,
        sourceLevel
      ),

    currentTime,

    radiusPx,

    limit,

    sameLevelOnly,

    includeDead:
      options?.includeDead === true,

    includeHidden:
      options?.includeHidden === true,

    includeSelf:
      options?.includeSelf === true,

    filters:
      createPerceptionFilterSnapshot(
        filters
      ),

    candidatesConsidered:
      candidates.length,

    nearbyCount:
      matches.length,

    nearestCritter:
      matches.length > 0
        ? matches[0]
        : null,

    nearbyCritters:
      Object.freeze(
        limitedMatches
      )
  });
}

/**
 * Return only nearby critter snapshots for one source critter.
 *
 * @param {object|null} sourceCritter - Source critter state.
 * @param {object} [options={}] - Query options.
 * @returns {ReadonlyArray<object>} Nearby critter snapshots.
 */
export function getNearbyCritterSnapshots(
  sourceCritter,
  options = {}
) {
  return createCritterPerceptionSnapshot(
    sourceCritter,
    options
  ).nearbyCritters;
}

/**
 * Return the nearest matching critter snapshot or null.
 *
 * @param {object|null} sourceCritter - Source critter state.
 * @param {object} [options={}] - Query options.
 * @returns {Readonly<object>|null} Nearest critter snapshot or null.
 */
export function getNearestCritterSnapshot(sourceCritter, options = {}) {
  const sourcePoint = normaliseCritterPoint(sourceCritter);
  if (!sourcePoint) return null;
  const sourceLevel = normalisePerceptionLevelDescriptor(sourceCritter, null);
  const radiusPx = normaliseNonNegativeFiniteNumber(options?.radiusPx, DEFAULT_CRITTER_PERCEPTION_RADIUS_PX);
  const filters = createPerceptionFilterState(options);
  // Retain the collection precedence of the complete snapshot API.
  const sources = Array.isArray(options?.critters) ? options.critters :
    Array.isArray(options?.runtime?.critters) ? options.runtime.critters : [];
  let nearest = null;
  const query = {sourceCritter, sourcePoint, sourceLevel, radiusPx, filters,
    sameLevelOnly: options?.sameLevelOnly !== false,
    includeSelf: options?.includeSelf === true, includeDead: options?.includeDead === true,
    includeHidden: options?.includeHidden === true, bestDistanceSquared: null};
  for (const candidate of selectNearbyCritters(sources, sourcePoint.x, sourcePoint.y, radiusPx)) {
    query.candidate = candidate;
    query.bestDistanceSquared = nearest?.distanceSquared ?? null;
    const match = createPerceptionCandidateSnapshot(query);
    if (match) nearest = match;
  }
  return nearest;
}

/**
 * Create a compact debug summary for a critter collection.
 *
 * The summary deliberately samples a bounded number of living critters so the
 * GM-only debug overlay can report perception health without doing unbounded
 * O(n²) work on very dense scenes.
 *
 * @param {readonly object[]} critters - Runtime critters.
 * @param {object} [options={}] - Summary options.
 * @returns {Readonly<object>} Perception collection summary.
 */
export function createCritterPerceptionCollectionSummary(
  critters,
  options = {}
) {
  const candidates =
    Array.isArray(
      critters
    )
      ? critters.filter(
          (critter) =>
            isPerceptionCandidateVisible({
              candidate:
                critter,
              includeDead:
                false,
              includeHidden:
                false
            }) &&
            normaliseCritterPoint(
              critter
            ) !== null
        )
      : [];

  const radiusPx =
    normaliseNonNegativeFiniteNumber(
      options?.radiusPx,
      DEFAULT_CRITTER_PERCEPTION_RADIUS_PX
    );

  const sampleLimit =
    normalisePositiveInteger(
      options?.sampleLimit,
      DEFAULT_CRITTER_PERCEPTION_DEBUG_SAMPLE_LIMIT
    );

  const sampledCritters =
    candidates.slice(
      0,
      sampleLimit
    );

  if (
    candidates.length <=
      1 ||
    sampledCritters.length ===
      0
  ) {
    return createEmptyCritterPerceptionCollectionSummary({
      radiusPx,
      livingCandidateCount:
        candidates.length,
      sampleLimit
    });
  }

  const snapshots =
    sampledCritters.map(
      (sourceCritter) =>
        createCritterPerceptionSnapshot(
          sourceCritter,
          {
            ...options,
            critters:
              candidates,
            radiusPx,
            limit:
              0,
            includeDead:
              false,
            includeHidden:
              false,
            includeSelf:
              false,
            sameLevelOnly:
              options?.sameLevelOnly !==
                false
          }
        )
    );

  const nearbyTotal =
    snapshots.reduce(
      (total, snapshot) =>
        total +
        snapshot.nearbyCount,
      0
    );

  const maxNearbyCount =
    snapshots.reduce(
      (maximum, snapshot) =>
        Math.max(
          maximum,
          snapshot.nearbyCount
        ),
      0
    );

  const isolatedCount =
    snapshots.filter(
      (snapshot) =>
        snapshot.nearbyCount ===
          0
    ).length;

  const averageNearbyCount =
    nearbyTotal /
    snapshots.length;

  return Object.freeze({
    visible:
      candidates.length >
        1,

    radiusPx,

    radiusLabel:
      formatPerceptionNumber(
        radiusPx,
        0
      ),

    livingCandidateCount:
      candidates.length,

    sampleLimit,

    sampleCount:
      sampledCritters.length,

    averageNearbyCount,

    averageNearbyLabel:
      formatPerceptionNumber(
        averageNearbyCount,
        1
      ),

    maxNearbyCount,

    isolatedCount
  });
}

/**
 * Create an empty perception collection summary.
 *
 * @param {object} options - Empty summary values.
 * @returns {Readonly<object>} Empty summary.
 */
export function createEmptyCritterPerceptionCollectionSummary(
  options = {}
) {
  const radiusPx =
    normaliseNonNegativeFiniteNumber(
      options?.radiusPx,
      DEFAULT_CRITTER_PERCEPTION_RADIUS_PX
    );

  return Object.freeze({
    visible:
      false,
    radiusPx,
    radiusLabel:
      formatPerceptionNumber(
        radiusPx,
        0
      ),
    livingCandidateCount:
      normaliseNonNegativeInteger(
        options?.livingCandidateCount,
        0
      ),
    sampleLimit:
      normalisePositiveInteger(
        options?.sampleLimit,
        DEFAULT_CRITTER_PERCEPTION_DEBUG_SAMPLE_LIMIT
      ),
    sampleCount:
      0,
    averageNearbyCount:
      0,
    averageNearbyLabel:
      "0.0",
    maxNearbyCount:
      0,
    isolatedCount:
      0
  });
}

/**
 * Create one candidate snapshot when it satisfies all filters.
 *
 * @param {object} options - Candidate values.
 * @returns {Readonly<object>|null} Candidate snapshot or null.
 */
function createPerceptionCandidateSnapshot(
  options
) {
  const {
    sourceCritter,
    sourcePoint,
    sourceLevel,
    candidate,
    radiusPx,
    sameLevelOnly,
    filters,
    includeSelf,
    includeDead,
    includeHidden
  } = options;

  if (
    !candidate ||
    typeof candidate !==
      "object" ||
    Array.isArray(
      candidate
    )
  ) {
    return null;
  }

  if (
    includeSelf !==
      true &&
    candidate ===
      sourceCritter
  ) {
    return null;
  }

  if (
    !isPerceptionCandidateVisible({
      candidate,
      includeDead,
      includeHidden
    })
  ) {
    return null;
  }

  if (
    !doesCritterMatchPerceptionFilters(
      candidate,
      filters
    )
  ) {
    return null;
  }

  const candidatePoint =
    normaliseCritterPoint(
      candidate
    );

  if (!candidatePoint) {
    return null;
  }

  const dx =
    candidatePoint.x -
    sourcePoint.x;

  const dy =
    candidatePoint.y -
    sourcePoint.y;

  const distanceSquared =
    dx *
      dx +
    dy *
      dy;

  if (
    distanceSquared >
    radiusPx *
      radiusPx
  ) {
    return null;
  }

  if (options.bestDistanceSquared !== undefined && options.bestDistanceSquared !== null &&
      distanceSquared >= options.bestDistanceSquared) return null;

  const candidateLevel =
    normalisePerceptionLevelDescriptor(
      candidate,
      sourceLevel
    );

  const levelCompatible =
    arePerceptionLevelsCompatible(
      sourceLevel,
      candidateLevel
    );

  if (
    sameLevelOnly ===
      true &&
    levelCompatible !==
      true
  ) {
    return null;
  }

  const distancePx =
    Math.sqrt(
      distanceSquared
    );

  return Object.freeze({
    ...createCritterPerceptionSubjectSnapshot(
      candidate,
      candidateLevel
    ),

    distancePx,

    distanceSquared,

    distanceLabel:
      formatPerceptionNumber(
        distancePx,
        1
      ),

    angleRadians:
      Math.atan2(
        dy,
        dx
      ),

    dx,

    dy,

    samePopulation:
      normaliseOptionalIdentifier(
        candidate.populationId
      ) !==
        null &&
      normaliseOptionalIdentifier(
        candidate.populationId
      ) ===
        normaliseOptionalIdentifier(
          sourceCritter?.populationId
        ),

    sameType:
      normaliseOptionalIdentifier(
        candidate.typeId
      ) !==
        null &&
      normaliseOptionalIdentifier(
        candidate.typeId
      ) ===
        normaliseOptionalIdentifier(
          sourceCritter?.typeId
        ),

    levelCompatible
  });
}

/**
 * Create a plain public subject snapshot.
 *
 * @param {object|null} critter - Critter state.
 * @param {object|null} level - Normalised level descriptor.
 * @returns {Readonly<object>} Subject snapshot.
 */
function createCritterPerceptionSubjectSnapshot(
  critter,
  level
) {
  const point =
    normaliseCritterPoint(
      critter
    );

  const levelDescriptor =
    level ??
    normalisePerceptionLevelDescriptor(
      critter,
      null
    );

  return Object.freeze({
    id:
      normaliseOptionalIdentifier(
        critter?.id
      ),

    typeId:
      normaliseOptionalIdentifier(
        critter?.typeId ??
        critter?.preset?.typeId
      ),

    presetId:
      normaliseOptionalIdentifier(
        critter?.presetId ??
        critter?.preset?.id
      ),

    populationId:
      normaliseOptionalIdentifier(
        critter?.populationId ??
        critter?.preset?.populationId ??
        critter?.presetId ??
        critter?.preset?.id
      ),

    lifecycleState:
      normaliseOptionalIdentifier(
        critter?.lifecycleState
      ) ??
      LIVING_LIFECYCLE_STATE,

    movementState:
      normaliseOptionalIdentifier(
        critter?.movementState
      ),

    x:
      point?.x ??
      null,

    y:
      point?.y ??
      null,

    levelProvider:
      levelDescriptor.provider,

    levelId:
      levelDescriptor.levelId,

    levelLabel:
      levelDescriptor.levelLabel,

    elevationBand:
      levelDescriptor.elevationBand,

    visibleByLevel:
      critter?.visibleByLevel !==
        false
  });
}

/**
 * Collect candidate critters from options/runtime.
 *
 * @param {object} options - Query options.
 * @returns {object[]} Candidate critters.
 */
function collectPerceptionCandidateCritters(
  options
) {
  const candidates = [
    options?.critters,
    options?.runtime?.critters
  ];

  for (const candidate of candidates) {
    if (
      Array.isArray(
        candidate
      )
    ) {
      return candidate.filter(
        (critter) =>
          critter &&
          typeof critter ===
            "object" &&
          !Array.isArray(
            critter
          )
      );
    }
  }

  return [];
}

/**
 * Create normalised include/exclude filters.
 *
 * @param {object} options - Query options.
 * @returns {Readonly<object>} Filter state.
 */
function createPerceptionFilterState(
  options
) {
  return Object.freeze({
    typeIds:
      createIdentifierSet(
        options?.typeIds ??
        options?.typeId
      ),
    presetIds:
      createIdentifierSet(
        options?.presetIds ??
        options?.presetId
      ),
    populationIds:
      createIdentifierSet(
        options?.populationIds ??
        options?.populationId
      ),
    excludeTypeIds:
      createIdentifierSet(
        options?.excludeTypeIds ??
        options?.excludeTypeId
      ),
    excludePresetIds:
      createIdentifierSet(
        options?.excludePresetIds ??
        options?.excludePresetId
      ),
    excludePopulationIds:
      createIdentifierSet(
        options?.excludePopulationIds ??
        options?.excludePopulationId
      )
  });
}

/**
 * Create a public plain filter snapshot.
 *
 * @param {object} filters - Filter state.
 * @returns {Readonly<object>} Filter snapshot.
 */
function createPerceptionFilterSnapshot(
  filters
) {
  return Object.freeze({
    typeIds:
      Object.freeze(
        Array.from(
          filters.typeIds
        )
      ),
    presetIds:
      Object.freeze(
        Array.from(
          filters.presetIds
        )
      ),
    populationIds:
      Object.freeze(
        Array.from(
          filters.populationIds
        )
      ),
    excludeTypeIds:
      Object.freeze(
        Array.from(
          filters.excludeTypeIds
        )
      ),
    excludePresetIds:
      Object.freeze(
        Array.from(
          filters.excludePresetIds
        )
      ),
    excludePopulationIds:
      Object.freeze(
        Array.from(
          filters.excludePopulationIds
        )
      )
  });
}

/**
 * Test whether one critter matches include/exclude filters.
 *
 * @param {object} candidate - Candidate critter.
 * @param {object} filters - Filter state.
 * @returns {boolean} True when matched.
 */
function doesCritterMatchPerceptionFilters(
  candidate,
  filters
) {
  const typeId =
    normaliseOptionalIdentifier(
      candidate?.typeId ??
      candidate?.preset?.typeId
    );

  const presetId =
    normaliseOptionalIdentifier(
      candidate?.presetId ??
      candidate?.preset?.id
    );

  const populationId =
    normaliseOptionalIdentifier(
      candidate?.populationId ??
      candidate?.preset?.populationId ??
      candidate?.presetId ??
      candidate?.preset?.id
    );

  return matchesIdentifierFilter(
    typeId,
    filters.typeIds,
    filters.excludeTypeIds
  ) &&
  matchesIdentifierFilter(
    presetId,
    filters.presetIds,
    filters.excludePresetIds
  ) &&
  matchesIdentifierFilter(
    populationId,
    filters.populationIds,
    filters.excludePopulationIds
  );
}

/**
 * Check include/exclude sets for one identifier.
 *
 * @param {string|null} value - Candidate identifier.
 * @param {Set<string>} includeSet - Include set.
 * @param {Set<string>} excludeSet - Exclude set.
 * @returns {boolean} True when matched.
 */
function matchesIdentifierFilter(
  value,
  includeSet,
  excludeSet
) {
  if (
    value &&
    excludeSet.has(
      value
    )
  ) {
    return false;
  }

  if (
    includeSet.size ===
      0
  ) {
    return true;
  }

  return Boolean(
    value &&
    includeSet.has(
      value
    )
  );
}

/**
 * Determine whether a candidate may be perceived.
 *
 * @param {object} options - Candidate options.
 * @returns {boolean} True when eligible.
 */
function isPerceptionCandidateVisible({
  candidate,
  includeDead,
  includeHidden
}) {
  if (candidate?.clientDensitySuppressed === true) return false;
  if (
    !candidate ||
    typeof candidate !==
      "object" ||
    Array.isArray(
      candidate
    )
  ) {
    return false;
  }

  if (
    includeDead !==
      true &&
    !isCritterLivingForPerception(
      candidate
    )
  ) {
    return false;
  }

  if (
    includeHidden !==
      true &&
    isCritterHiddenForPerception(
      candidate
    )
  ) {
    return false;
  }

  return true;
}

/**
 * Determine whether one critter is living enough to be perceived.
 *
 * @param {object} critter - Candidate critter.
 * @returns {boolean} True when living.
 */
function isCritterLivingForPerception(
  critter
) {
  if (
    critter?.deathRecord ||
    critter?.squashPending ===
      true
  ) {
    return false;
  }

  const lifecycleState =
    normaliseOptionalIdentifier(
      critter?.lifecycleState
    );

  if (!lifecycleState) {
    return true;
  }

  if (
    lifecycleState ===
      LIVING_LIFECYCLE_STATE
  ) {
    return true;
  }

  return !NON_LIVING_LIFECYCLE_STATES.has(
    lifecycleState
  );
}

/**
 * Determine whether one critter is hidden from ordinary perception.
 *
 * @param {object} critter - Candidate critter.
 * @returns {boolean} True when hidden.
 */
function isCritterHiddenForPerception(
  critter
) {
  if (
    critter?.hidden ===
      true ||
    critter?.timeSensitivityActive ===
      false ||
    critter?.visible ===
      false ||
    critter?.renderable ===
      false ||
    critter?.visibleByLevel ===
      false
  ) {
    return true;
  }

  return false;
}

/**
 * Compare two level descriptors for perception compatibility.
 *
 * @param {object|null} sourceLevel - Source level.
 * @param {object|null} targetLevel - Target level.
 * @returns {boolean} True when compatible.
 */
function arePerceptionLevelsCompatible(
  sourceLevel,
  targetLevel
) {
  if (
    !sourceLevel ||
    !targetLevel
  ) {
    return true;
  }

  if (
    sourceLevel.provider !==
      targetLevel.provider
  ) {
    return false;
  }

  if (
    sourceLevel.levelId !==
      targetLevel.levelId
  ) {
    return false;
  }

  return doElevationBandsOverlap(
    sourceLevel.elevationBand,
    targetLevel.elevationBand
  );
}

/**
 * Determine whether two elevation bands overlap.
 *
 * @param {object|null} first - First band.
 * @param {object|null} second - Second band.
 * @returns {boolean} True when overlapping.
 */
function doElevationBandsOverlap(
  first,
  second
) {
  if (
    !first ||
    !second
  ) {
    return true;
  }

  return first.top >=
    second.bottom &&
    second.top >=
      first.bottom;
}

/**
 * Resolve a critter's level descriptor.
 *
 * @param {object|null} critter - Candidate critter.
 * @param {object|null} fallback - Fallback descriptor.
 * @returns {Readonly<object>} Level descriptor.
 */
function normalisePerceptionLevelDescriptor(
  critter,
  fallback
) {
  const candidate =
    createLevelCandidate(
      critter
    );

  if (
    !candidate &&
    fallback
  ) {
    return fallback;
  }

  const source =
    candidate ??
    {};

  const provider =
    normaliseOptionalIdentifier(
      source.provider ??
      source.levelProvider
    ) ??
    "base";

  return Object.freeze({
    provider,
    levelProvider:
      provider,
    levelId:
      normaliseOptionalIdentifier(
        source.levelId ??
        source.id
      ) ??
      "base",
    levelLabel:
      normaliseOptionalIdentifier(
        source.levelLabel ??
        source.label ??
        source.name
      ) ??
      "Base Level",
    elevationBand:
      normalisePerceptionElevationBand(
        source.elevationBand ??
        {
          bottom:
            source.elevationBottom ??
            source.bottom,
          top:
            source.elevationTop ??
            source.top
        }
      )
  });
}

/**
 * Create a level candidate from common critter shapes.
 *
 * @param {object|null} critter - Critter state.
 * @returns {object|null} Candidate level object.
 */
function createLevelCandidate(
  critter
) {
  if (
    !critter ||
    typeof critter !==
      "object"
  ) {
    return null;
  }

  const directLevel =
    critter.level ??
    critter.populationLevel;

  if (
    directLevel &&
    typeof directLevel ===
      "object" &&
    !Array.isArray(
      directLevel
    )
  ) {
    return directLevel;
  }

  if (
    critter.levelProvider !==
      undefined ||
    critter.levelId !==
      undefined ||
    critter.levelLabel !==
      undefined ||
    critter.elevationBand !==
      undefined
  ) {
    return {
      provider:
        critter.levelProvider,
      levelId:
        critter.levelId,
      levelLabel:
        critter.levelLabel,
      elevationBand:
        critter.elevationBand
    };
  }

  return null;
}

/**
 * Normalise an elevation band.
 *
 * @param {unknown} value - Candidate band.
 * @returns {Readonly<object>} Elevation band.
 */
function normalisePerceptionElevationBand(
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
    normaliseFiniteNumber(
      candidate.bottom,
      0
    );

  const top =
    normaliseFiniteNumber(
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

/**
 * Resolve a critter's point.
 *
 * @param {object|null} critter - Candidate critter.
 * @returns {{x:number,y:number}|null} Point or null.
 */
function normaliseCritterPoint(
  critter
) {
  const x =
    Number(
      critter?.x
    );

  const y =
    Number(
      critter?.y
    );

  if (
    Number.isFinite(
      x
    ) &&
    Number.isFinite(
      y
    )
  ) {
    return {
      x,
      y
    };
  }

  return null;
}

/**
 * Create an identifier set from string/array input.
 *
 * @param {unknown} value - Candidate identifiers.
 * @returns {Set<string>} Identifier set.
 */
function createIdentifierSet(
  value
) {
  const values =
    Array.isArray(
      value
    )
      ? value
      : value ===
        null ||
        value ===
          undefined ||
        value ===
          ""
        ? []
        : [value];

  return new Set(
    values.map(
      normaliseOptionalIdentifier
    ).filter(
      Boolean
    )
  );
}

/**
 * @param {unknown} value - Candidate object.
 * @returns {boolean} True for plain objects.
 */
function isPlainObject(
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

  const prototype =
    Object.getPrototypeOf(
      value
    );

  return prototype ===
    Object.prototype ||
    prototype ===
      null;
}

/**
 * @param {unknown} value - Candidate identifier.
 * @returns {string|null} Identifier or null.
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

  const trimmed =
    value.trim();

  return trimmed.length >
    0
    ? trimmed
    : null;
}

/**
 * @param {unknown} value - Candidate number.
 * @param {number} fallback - Fallback.
 * @returns {number} Non-negative finite number.
 */
function normaliseNonNegativeFiniteNumber(
  value,
  fallback
) {
  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  ) &&
    numericValue >=
      0
    ? numericValue
    : fallback;
}

/**
 * @param {unknown} value - Candidate number.
 * @param {number} fallback - Fallback.
 * @returns {number} Finite number.
 */
function normaliseFiniteNumber(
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

/**
 * @param {unknown} value - Candidate integer.
 * @param {number} fallback - Fallback.
 * @returns {number} Non-negative integer.
 */
function normaliseNonNegativeInteger(
  value,
  fallback
) {
  const numericValue =
    Number(
      value
    );

  return Number.isInteger(
    numericValue
  ) &&
    numericValue >=
      0
    ? numericValue
    : fallback;
}

/**
 * @param {unknown} value - Candidate integer.
 * @param {number} fallback - Fallback.
 * @returns {number} Positive integer.
 */
function normalisePositiveInteger(
  value,
  fallback
) {
  const numericValue =
    Number(
      value
    );

  return Number.isInteger(
    numericValue
  ) &&
    numericValue >
      0
    ? numericValue
    : fallback;
}

/**
 * @param {unknown} value - Candidate timestamp.
 * @returns {number|null} Timestamp or null.
 */
function normaliseNullableFiniteNumber(
  value
) {
  if (
    value ===
      null ||
    value ===
      undefined ||
    value ===
      ""
  ) {
    return null;
  }

  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  )
    ? numericValue
    : null;
}

/**
 * @param {number} value - Number.
 * @param {number} digits - Fraction digits.
 * @returns {string} Formatted value.
 */
function formatPerceptionNumber(
  value,
  digits
) {
  const numericValue =
    Number(
      value
    );

  if (
    !Number.isFinite(
      numericValue
    )
  ) {
    return "n/a";
  }

  return numericValue.toFixed(
    Math.max(
      0,
      Number.isInteger(
        digits
      )
        ? digits
        : 0
    )
  );
}

// scripts/integrations/dynamicWebs/SpiderWebPreferenceService.js
// Purpose: Read and cache Dynamic Webs geometry and destruction state for local spider behavior.
import {
  resolveDynamicWebsSpatialApi
} from "./dynamicWebsAccess.js";

const PREFERRED_WEB_CATEGORIES =
  Object.freeze([
    "wall-corner",
    "wall-span"
  ]);

const WEB_TARGET_QUERY_INTERVAL_MS =
  2_000;

const WEB_TARGET_MISS_RETRY_MS =
  4_000;

const WEB_TARGET_RETENTION_MS =
  20_000;

const WEB_MUTABLE_STATE_REFRESH_MS =
  2_000;

const SPATIAL_API_REFRESH_MS =
  2_000;

const MAXIMUM_LOCAL_WEB_CANDIDATES =
  8;

const DEFAULT_WEB_SPAWN_PREFERENCE_CHANCE =
  0.8;

const DEFAULT_WEB_SPAWN_MAXIMUM_SPIDERS_PER_WEB =
  4;

const DEFAULT_WEB_SPAWN_TANGENT_SPACING_PX =
  24;

const DEFAULT_WEB_SPAWN_MAXIMUM_PERCHES =
  512;

const mutableStateCacheByApi =
  new WeakMap();

let cachedSpatialApiOwner = null;
let cachedSpatialApiGlobal = null;
let cachedSpatialApiCheckedAt = 0;

let cachedResolvedSpatialApi =
  null;

let cachedResolvedSpatialApiExpiresAt =
  0;

/**
 * Create bounded web-biased initial placements for one fresh spider population.
 *
 * Dynamic Webs is queried once for the whole population. Placements are then
 * distributed round-robin across logical web IDs with a small per-web capacity.
 * The returned assignments contain only local mutable critter references and
 * immutable public geometry snapshots; no Foundry documents are changed.
 *
 * @param {object} [options={}] - Initial placement inputs.
 * @returns {ReadonlyArray<Readonly<object>>} Spider/feature assignments.
 */
export function createSpiderWebBiasedInitialPlacements({
  critters =
    [],
  preset =
    null,
  environment =
    null,
  populationLevel =
    null,
  sceneRect =
    null,
  currentTime =
    Date.now(),
  api =
    null
} = {}) {
  const candidates =
    Array.isArray(
      critters
    )
      ? critters.filter(
          isInitialSpiderPlacementCandidate
        )
      : [];

  if (
    candidates.length ===
      0 ||
    preset?.preferWebs !==
      true
  ) {
    return Object.freeze([]);
  }

  const wallSegments =
    typeof environment?.getMovementWalls ===
      "function"
      ? environment.getMovementWalls()
      : environment?.walls?.movement;

  if (
    !Array.isArray(
      wallSegments
    ) ||
    wallSegments.length ===
      0
  ) {
    return Object.freeze([]);
  }

  const now =
    normaliseTime(
      currentTime
    );

  const spatialApi =
    resolveSpatialApi({
      api,
      currentTime:
        now
    });

  if (
    !spatialApi ||
    typeof spatialApi.findPerches !==
      "function"
  ) {
    return Object.freeze([]);
  }

  const maximumPerches =
    resolvePositiveInteger(
      preset.webSpawnMaximumPerches,
      DEFAULT_WEB_SPAWN_MAXIMUM_PERCHES
    );

  const queryOptions = {
    categories:
      PREFERRED_WEB_CATEGORIES,
    intactOnly:
      true,
    limit:
      maximumPerches
  };

  applyInitialPlacementElevationCompatibility(
    queryOptions,
    populationLevel,
    candidates[0]
  );

  const perches =
    callSpatialQuerySafely(
      spatialApi.findPerches.bind(
        spatialApi
      ),
      queryOptions
    );

  if (
    perches.length ===
      0
  ) {
    return Object.freeze([]);
  }

  const destroyedWebIds =
    resolveDestroyedWebIds({
      api:
        spatialApi,
      currentTime:
        now
    });

  const groupedWebPositions =
    groupInitialWebPositionsByWebId(
      perches,
      destroyedWebIds
    );

  if (
    groupedWebPositions.length ===
      0
  ) {
    return Object.freeze([]);
  }

  const preferenceChance =
    clamp(
      resolveFiniteNumber(
        preset.webSpawnPreferenceChance,
        DEFAULT_WEB_SPAWN_PREFERENCE_CHANCE
      ),
      0,
      1
    );

  const preferredCount =
    Math.min(
      candidates.length,
      Math.round(
        candidates.length *
        preferenceChance
      )
    );

  if (
    preferredCount <=
      0
  ) {
    return Object.freeze([]);
  }

  const maximumSpidersPerWeb =
    resolvePositiveInteger(
      preset.webSpawnMaximumSpidersPerWeb,
      DEFAULT_WEB_SPAWN_MAXIMUM_SPIDERS_PER_WEB
    );

  const tangentSpacingPx =
    resolvePositiveNumber(
      preset.webSpawnTangentSpacingPx,
      DEFAULT_WEB_SPAWN_TANGENT_SPACING_PX
    );

  const wallMaximumDistancePx =
    resolvePositiveNumber(
      preset.webWallMaximumDistancePx,
      0
    );

  const wallWaitDistancePx =
    resolvePositiveNumber(
      preset.wallWaitDistancePx,
      0
    );

  if (
    wallMaximumDistancePx <=
      0 ||
    wallWaitDistancePx <=
      0
  ) {
    return Object.freeze([]);
  }

  const placements =
    buildInitialWebPlacements({
      groupedWebPositions,
      wallSegments,
      environment,
      sceneRect,
      maximumSpidersPerWeb,
      tangentSpacingPx,
      wallMaximumDistancePx,
      wallWaitDistancePx
    });

  if (
    placements.length ===
      0
  ) {
    return Object.freeze([]);
  }

  const orderedCritters =
    [...candidates].sort(
      compareInitialSpiderCandidates
    );

  const assignmentCount =
    Math.min(
      preferredCount,
      placements.length
    );

  const assignments =
    [];

  for (
    let index = 0;
    index < assignmentCount;
    index += 1
  ) {
    assignments.push(
      Object.freeze({
        critter:
          orderedCritters[index],
        feature:
          placements[index]
      })
    );
  }

  return Object.freeze(
    assignments
  );
}

/** Clear transient web-preference targeting from one spider. */
export function clearSpiderWebPreferenceRuntimeState(
  critter
) {
  if (
    !critter ||
    typeof critter !==
      "object"
  ) {
    return;
  }

  critter.spiderWebTargetWebId =
    null;

  critter.spiderWebTargetPerchId =
    null;

  critter.spiderWebTargetPointX =
    null;

  critter.spiderWebTargetPointY =
    null;

  critter.spiderWebTargetApproachX =
    null;

  critter.spiderWebTargetApproachY =
    null;

  critter.spiderWebTargetWallX =
    null;

  critter.spiderWebTargetWallY =
    null;

  critter.spiderWebTargetWebDistanceToWallPx =
    null;

  critter.spiderWebTargetExpiresAt =
    0;

  critter.spiderWebPreferenceNextQueryAt =
    0;

  critter.spiderWaitingWebId =
    null;

  critter.spiderWaitingWebPointX =
    null;

  critter.spiderWaitingWebPointY =
    null;

  critter.spiderWebFleeSourceWebId =
    null;

  critter.spiderWebFleeSourcePointX =
    null;

  critter.spiderWebFleeSourcePointY =
    null;
}

/** Clear only the current movement target while preserving wait/flee state. */
export function clearSpiderWebTargetRuntimeState(
  critter
) {
  if (
    !critter ||
    typeof critter !==
      "object"
  ) {
    return;
  }

  clearCachedWebTarget(
    critter
  );

  critter.spiderWebPreferenceNextQueryAt =
    0;
}

/**
 * Resolve destruction of the exact Dynamic Webs web one spider is waiting at.
 *
 * Mutable-state snapshots are cached by API object so all spiders share one
 * slow destruction-state read. No web-position catalogue is retained here.
 *
 * @returns {Readonly<object>|null} Destroyed waiting-web metadata or null.
 */
export function resolveSpiderWaitingWebDestruction({
  critter,
  currentTime =
    Date.now(),
  api =
    null
} = {}) {
  const webId =
    normaliseIdentifier(
      critter?.spiderWaitingWebId
    );

  if (!webId) {
    return null;
  }

  const spatialApi =
    resolveSpatialApi({
      api,
      currentTime
    });

  if (!spatialApi) {
    return null;
  }

  const destroyedWebIds =
    resolveDestroyedWebIds({
      api:
        spatialApi,
      currentTime
    });

  if (
    !destroyedWebIds.has(
      webId
    )
  ) {
    return null;
  }

  return Object.freeze({
    webId,
    webX:
      resolveFiniteNumber(
        critter?.spiderWaitingWebPointX,
        critter?.x
      ),
    webY:
      resolveFiniteNumber(
        critter?.spiderWaitingWebPointY,
        critter?.y
      )
  });
}

/**
 * Resolve a wall-side waiting target associated with a locally detectable web.
 *
 * Dynamic Webs performs the radius-limited spatial query against its existing
 * index. Ambient Critters retains only the selected target on the spider and
 * projects that local public perch onto its current movement-wall snapshot.
 *
 * @returns {Readonly<object>|null} Web-associated wall feature or null.
 */
export function resolveSpiderWebWallPreference({
  critter,
  preset,
  wallSegments,
  currentTime =
    Date.now(),
  api =
    null
} = {}) {
  if (
    !isFinitePoint(
      critter
    ) ||
    !preset ||
    typeof preset !==
      "object" ||
    preset.preferWebs !==
      true ||
    !Array.isArray(
      wallSegments
    ) ||
    wallSegments.length ===
      0
  ) {
    clearSpiderWebPreferenceRuntimeState(
      critter
    );

    return null;
  }

  const attractionRadiusPx =
    resolvePositiveNumber(
      preset.webAttractionRadiusPx,
      0
    );

  const wallMaximumDistancePx =
    resolvePositiveNumber(
      preset.webWallMaximumDistancePx,
      0
    );

  const wallWaitDistancePx =
    resolvePositiveNumber(
      preset.wallWaitDistancePx,
      0
    );

  if (
    attractionRadiusPx <=
      0 ||
    wallMaximumDistancePx <=
      0 ||
    wallWaitDistancePx <=
      0
  ) {
    clearSpiderWebPreferenceRuntimeState(
      critter
    );

    return null;
  }

  const now =
    normaliseTime(
      currentTime
    );

  const spatialApi =
    resolveSpatialApi({
      api,
      currentTime:
        now
    });

  if (!spatialApi) {
    critter.spiderWebPreferenceNextQueryAt =
      now +
      WEB_TARGET_MISS_RETRY_MS;

    return null;
  }

  const destroyedWebIds =
    resolveDestroyedWebIds({
      api:
        spatialApi,
      currentTime:
        now
    });

  const cachedFeature =
    resolveCachedWebWallFeature({
      critter,
      attractionRadiusPx,
      wallMaximumDistancePx,
      wallWaitDistancePx,
      currentTime:
        now,
      destroyedWebIds
    });

  if (cachedFeature) {
    return cachedFeature;
  }

  const nextQueryAt =
    resolveNonNegativeNumber(
      critter.spiderWebPreferenceNextQueryAt,
      0
    );

  if (
    now <
      nextQueryAt
  ) {
    return null;
  }

  const candidates =
    queryNearbyWebPoints({
      api:
        spatialApi,
      critter,
      attractionRadiusPx,
      currentTime:
        now
    });

  const feature =
    chooseBestWebWallFeature({
      critter,
      candidates,
      wallSegments,
      attractionRadiusPx,
      wallMaximumDistancePx,
      wallWaitDistancePx,
      destroyedWebIds
    });

  critter.spiderWebPreferenceNextQueryAt =
    now +
    (
      feature
        ? WEB_TARGET_QUERY_INTERVAL_MS
        : WEB_TARGET_MISS_RETRY_MS
    );

  if (!feature) {
    clearCachedWebTarget(
      critter,
      {
        preserveNextQuery:
          true
      }
    );

    return null;
  }

  cacheResolvedWebTarget({
    critter,
    feature,
    expiresAt:
      now +
      WEB_TARGET_RETENTION_MS
  });

  return feature;
}

function resolveCachedWebWallFeature({
  critter,
  attractionRadiusPx,
  currentTime,
  destroyedWebIds
}) {
  const expiresAt =
    resolveNonNegativeNumber(
      critter.spiderWebTargetExpiresAt,
      0
    );

  const webId =
    normaliseIdentifier(
      critter.spiderWebTargetWebId
    );

  const approachPoint = {
    x:
      Number(
        critter.spiderWebTargetApproachX
      ),
    y:
      Number(
        critter.spiderWebTargetApproachY
      )
  };

  const webPoint = {
    x:
      Number(
        critter.spiderWebTargetPointX
      ),
    y:
      Number(
        critter.spiderWebTargetPointY
      )
  };

  const wallPoint = {
    x:
      Number(
        critter.spiderWebTargetWallX
      ),
    y:
      Number(
        critter.spiderWebTargetWallY
      )
  };

  if (
    currentTime >=
      expiresAt ||
    !webId ||
    !isFinitePoint(
      approachPoint
    ) ||
    !isFinitePoint(
      webPoint
    ) ||
    !isFinitePoint(
      wallPoint
    ) ||
    destroyedWebIds?.has(
      webId
    )
  ) {
    clearCachedWebTarget(
      critter,
      {
        preserveNextQuery:
          true
      }
    );

    return null;
  }

  const distance =
    distanceBetween(
      critter,
      approachPoint
    );

  if (
    distance >
      attractionRadiusPx
  ) {
    clearCachedWebTarget(
      critter,
      {
        preserveNextQuery:
          true
      }
    );

    return null;
  }

  return Object.freeze({
    kind:
      "web-wall",
    waitKind:
      "web",
    webId,
    perchId:
      normaliseIdentifier(
        critter.spiderWebTargetPerchId
      ),
    x:
      approachPoint.x,
    y:
      approachPoint.y,
    wallX:
      wallPoint.x,
    wallY:
      wallPoint.y,
    distance,
    webX:
      webPoint.x,
    webY:
      webPoint.y,
    webDistanceToWallPx:
      resolveNonNegativeNumber(
        critter.spiderWebTargetWebDistanceToWallPx,
        0
      )
  });
}

function cacheResolvedWebTarget({
  critter,
  feature,
  expiresAt
}) {
  critter.spiderWebTargetWebId =
    feature.webId;

  critter.spiderWebTargetPerchId =
    feature.perchId;

  critter.spiderWebTargetPointX =
    feature.webX;

  critter.spiderWebTargetPointY =
    feature.webY;

  critter.spiderWebTargetApproachX =
    feature.x;

  critter.spiderWebTargetApproachY =
    feature.y;

  critter.spiderWebTargetWallX =
    feature.wallX;

  critter.spiderWebTargetWallY =
    feature.wallY;

  critter.spiderWebTargetWebDistanceToWallPx =
    feature.webDistanceToWallPx;

  critter.spiderWebTargetExpiresAt =
    expiresAt;
}

function queryNearbyWebPoints({
  api,
  critter,
  attractionRadiusPx
}) {
  if (
    !api ||
    typeof api !==
      "object" ||
    typeof api.findPerches !==
      "function"
  ) {
    return [];
  }

  const options = {
    point: {
      x:
        Number(
          critter.x
        ),
      y:
        Number(
          critter.y
        )
    },
    maximumDistancePx:
      attractionRadiusPx,
    categories:
      PREFERRED_WEB_CATEGORIES,
    intactOnly:
      true,
    limit:
      MAXIMUM_LOCAL_WEB_CANDIDATES
  };

  applyElevationCompatibility(
    options,
    critter
  );

  const perches =
    callSpatialQuerySafely(
      api.findPerches.bind(
        api
      ),
      options
    );

  return deduplicateCandidates(
    perches
      .map(
        perch =>
          createLocalWebPosition(
            perch
          )
      )
      .filter(
        Boolean
      )
      .filter(
        candidate =>
          distanceBetween(
            critter,
            candidate.point
          ) <=
            attractionRadiusPx
      )
  );
}

function createLocalWebPosition(
  perch
) {
  const point =
    resolveGeometryPoint(
      perch,
      null
    );

  const webId =
    resolveWebId(
      perch
    );

  if (
    !point ||
    !webId
  ) {
    return null;
  }

  const category =
    resolveWebCategory(
      perch
    );

  if (
    category &&
    !PREFERRED_WEB_CATEGORIES.includes(
      category
    )
  ) {
    return null;
  }

  return Object.freeze({
    webId,
    perchId:
      normaliseIdentifier(
        perch?.perchId ??
        perch?.id
      ),
    category,
    point
  });
}

function callSpatialQuerySafely(
  query,
  options
) {
  try {
    const result =
      query(
        options
      );

    return Array.isArray(
      result
    )
      ? result
      : [];
  } catch (_error) {
    const fallbackOptions = {
      ...options
    };

    delete fallbackOptions.categories;
    delete fallbackOptions.intactOnly;

    try {
      const result =
        query(
          fallbackOptions
        );

      return Array.isArray(
        result
      )
        ? result
        : [];
    } catch (_fallbackError) {
      return [];
    }
  }
}

function chooseBestWebWallFeature({
  critter,
  candidates,
  wallSegments,
  attractionRadiusPx,
  wallMaximumDistancePx,
  wallWaitDistancePx,
  destroyedWebIds
}) {
  let best =
    null;

  let bestScore =
    Infinity;

  for (
    const candidate of
    candidates
  ) {
    if (
      destroyedWebIds?.has(
        candidate.webId
      )
    ) {
      continue;
    }

    if (
      candidate.category &&
      !PREFERRED_WEB_CATEGORIES.includes(
        candidate.category
      )
    ) {
      continue;
    }

    const feature =
      createWebWallFeature({
        critter,
        webPoint:
          candidate.point,
        webId:
          candidate.webId,
        perchId:
          candidate.perchId,
        wallSegments,
        attractionRadiusPx,
        wallMaximumDistancePx,
        wallWaitDistancePx
      });

    if (!feature) {
      continue;
    }

    const score =
      feature.distance +
      feature.webDistanceToWallPx *
        2;

    if (
      score >=
        bestScore
    ) {
      continue;
    }

    best =
      feature;

    bestScore =
      score;
  }

  return best;
}

function createWebWallFeature({
  critter,
  webPoint,
  webId,
  perchId,
  wallSegments,
  attractionRadiusPx,
  wallMaximumDistancePx,
  wallWaitDistancePx
}) {
  const projection =
    resolveNearestWallProjection({
      point:
        webPoint,
      wallSegments
    });

  if (
    !projection ||
    projection.distance >
      wallMaximumDistancePx
  ) {
    return null;
  }

  const distance =
    distanceBetween(
      critter,
      projection
    );

  if (
    distance >
      attractionRadiusPx
  ) {
    return null;
  }

  const approachPoint =
    resolveWallApproachPoint({
      critter,
      webPoint,
      projection,
      standOffPx:
        wallWaitDistancePx
    });

  return Object.freeze({
    kind:
      "web-wall",
    waitKind:
      "web",
    webId:
      normaliseIdentifier(
        webId
      ),
    perchId:
      normaliseIdentifier(
        perchId
      ),
    x:
      approachPoint.x,
    y:
      approachPoint.y,
    wallX:
      projection.x,
    wallY:
      projection.y,
    distance,
    webX:
      Number(
        webPoint.x
      ),
    webY:
      Number(
        webPoint.y
      ),
    webDistanceToWallPx:
      projection.distance
  });
}

function resolveNearestWallProjection({
  point,
  wallSegments
}) {
  let nearest =
    null;

  for (
    const wallSegment of
    wallSegments
  ) {
    const endpoints =
      normaliseWallSegmentEndpoints(
        wallSegment
      );

    if (!endpoints) {
      continue;
    }

    const projected =
      closestPointOnSegment({
        point,
        ...endpoints
      });

    const distance =
      distanceBetween(
        point,
        projected
      );

    if (
      nearest &&
      distance >=
        nearest.distance
    ) {
      continue;
    }

    nearest = {
      x:
        projected.x,
      y:
        projected.y,
      distance,
      x1:
        endpoints.startX,
      y1:
        endpoints.startY,
      x2:
        endpoints.endX,
      y2:
        endpoints.endY
    };
  }

  return nearest;
}

function resolveWallApproachPoint({
  critter,
  webPoint,
  projection,
  standOffPx
}) {
  const standOff =
    resolvePositiveNumber(
      standOffPx,
      1
    );

  let offsetX =
    Number(
      critter?.x
    ) -
    projection.x;

  let offsetY =
    Number(
      critter?.y
    ) -
    projection.y;

  let length =
    Math.hypot(
      offsetX,
      offsetY
    );

  if (
    length <=
      0.000001
  ) {
    offsetX =
      projection.x -
      Number(
        webPoint?.x
      );

    offsetY =
      projection.y -
      Number(
        webPoint?.y
      );

    length =
      Math.hypot(
        offsetX,
        offsetY
      );
  }

  if (
    length <=
      0.000001
  ) {
    const tangentX =
      projection.x2 -
      projection.x1;

    const tangentY =
      projection.y2 -
      projection.y1;

    offsetX =
      -tangentY;

    offsetY =
      tangentX;

    length =
      Math.hypot(
        offsetX,
        offsetY
      );
  }

  if (
    length <=
      0.000001
  ) {
    return Object.freeze({
      x:
        projection.x,
      y:
        projection.y
    });
  }

  return Object.freeze({
    x:
      projection.x +
      offsetX /
        length *
        standOff,
    y:
      projection.y +
      offsetY /
        length *
        standOff
  });
}

function resolveGeometryPoint(
  value,
  referencePoint
) {
  const directCandidates = [
    value?.nearestPoint,
    value?.closestPoint,
    value?.contactPoint,
    value?.intersectionPoint,
    value?.point,
    value?.perchPoint,
    value?.anchorPoint,
    value?.position,
    value?.location,
    value?.anchor,
    value?.centre,
    value?.center,
    value?.geometry?.nearestPoint,
    value?.geometry?.point,
    value?.geometry?.position,
    value
  ];

  for (
    const candidate of
    directCandidates
  ) {
    if (
      isFinitePoint(
        candidate
      )
    ) {
      return Object.freeze({
        x:
          Number(
            candidate.x
          ),
        y:
          Number(
            candidate.y
          )
      });
    }
  }

  const pointCollections = [
    value?.points,
    value?.polyline,
    value?.path,
    value?.geometry?.points,
    value?.geometry?.polyline,
    value?.strand?.points
  ];

  for (
    const collection of
    pointCollections
  ) {
    const point =
      chooseNearestPoint(
        collection,
        referencePoint
      );

    if (point) {
      return point;
    }
  }

  const bounds =
    value?.bounds ??
    value?.geometry?.bounds;

  if (
    Number.isFinite(
      Number(
        bounds?.x
      )
    ) &&
    Number.isFinite(
      Number(
        bounds?.y
      )
    ) &&
    Number.isFinite(
      Number(
        bounds?.width
      )
    ) &&
    Number.isFinite(
      Number(
        bounds?.height
      )
    )
  ) {
    return Object.freeze({
      x:
        Number(
          bounds.x
        ) +
        Number(
          bounds.width
        ) /
        2,
      y:
        Number(
          bounds.y
        ) +
        Number(
          bounds.height
        ) /
        2
    });
  }

  return null;
}

function chooseNearestPoint(
  values,
  referencePoint
) {
  if (
    !Array.isArray(
      values
    )
  ) {
    return null;
  }

  let nearest =
    null;

  let nearestDistance =
    Infinity;

  const hasReferencePoint =
    isFinitePoint(
      referencePoint
    );

  for (
    const value of
    values
  ) {
    if (
      !isFinitePoint(
        value
      )
    ) {
      continue;
    }

    const distance =
      hasReferencePoint
        ? distanceBetween(
            referencePoint,
            value
          )
        : 0;

    if (
      distance >=
        nearestDistance
    ) {
      continue;
    }

    nearest =
      Object.freeze({
        x:
          Number(
            value.x
          ),
        y:
          Number(
            value.y
          )
      });

    nearestDistance =
      distance;
  }

  return nearest;
}

function deduplicateCandidates(
  candidates
) {
  const byKey =
    new Map();

  for (
    const candidate of
    candidates
  ) {
    const key = [
      candidate.webId ??
        "unknown",
      candidate.point.x.toFixed(
        3
      ),
      candidate.point.y.toFixed(
        3
      )
    ].join(
      ":"
    );

    if (
      !byKey.has(
        key
      )
    ) {
      byKey.set(
        key,
        candidate
      );
    }
  }

  return Array.from(
    byKey.values()
  );
}

function groupInitialWebPositionsByWebId(
  perches,
  destroyedWebIds
) {
  const groupsByWebId =
    new Map();

  for (
    const perch of
    perches
  ) {
    const position =
      createLocalWebPosition(
        perch
      );

    if (
      !position ||
      destroyedWebIds?.has(
        position.webId
      )
    ) {
      continue;
    }

    let group =
      groupsByWebId.get(
        position.webId
      );

    if (!group) {
      group = {
        webId:
          position.webId,
        positions:
          []
      };

      groupsByWebId.set(
        position.webId,
        group
      );
    }

    const duplicate =
      group.positions.some(
        existing =>
          existing.point.x ===
            position.point.x &&
          existing.point.y ===
            position.point.y
      );

    if (!duplicate) {
      group.positions.push(
        position
      );
    }
  }

  return Array.from(
    groupsByWebId.values()
  )
    .filter(
      group =>
        group.positions.length >
          0
    )
    .sort(
      (
        first,
        second
      ) =>
        compareText(
          first.webId,
          second.webId
        )
    );
}

function buildInitialWebPlacements({
  groupedWebPositions,
  wallSegments,
  environment,
  sceneRect,
  maximumSpidersPerWeb,
  tangentSpacingPx,
  wallMaximumDistancePx,
  wallWaitDistancePx
}) {
  const placements =
    [];

  const occupiedPointKeys =
    new Set();

  /*
   * Round-robin by slot index. Every usable web receives one spider before any
   * web receives a second, which prevents the initial population collapsing
   * onto the first stable query result.
   */
  for (
    let slotIndex = 0;
    slotIndex < maximumSpidersPerWeb;
    slotIndex += 1
  ) {
    for (
      const group of
      groupedWebPositions
    ) {
      const position =
        group.positions[
          slotIndex %
          group.positions.length
        ];

      const placement =
        createInitialWebPlacement({
          webPosition:
            position,
          slotIndex,
          wallSegments,
          environment,
          sceneRect,
          tangentSpacingPx,
          wallMaximumDistancePx,
          wallWaitDistancePx
        });

      if (placement) {
        const pointKey =
          `${placement.x.toFixed(3)}:${placement.y.toFixed(3)}`;

        if (
          occupiedPointKeys.has(
            pointKey
          )
        ) {
          continue;
        }

        occupiedPointKeys.add(
          pointKey
        );

        placements.push(
          placement
        );
      }
    }
  }

  return placements;
}

function createInitialWebPlacement({
  webPosition,
  slotIndex,
  wallSegments,
  environment,
  sceneRect,
  tangentSpacingPx,
  wallMaximumDistancePx,
  wallWaitDistancePx
}) {
  const projection =
    resolveNearestWallProjection({
      point:
        webPosition.point,
      wallSegments
    });

  if (
    !projection ||
    projection.distance >
      wallMaximumDistancePx
  ) {
    return null;
  }

  const tangentX =
    projection.x2 -
    projection.x1;

  const tangentY =
    projection.y2 -
    projection.y1;

  const tangentLength =
    Math.hypot(
      tangentX,
      tangentY
    );

  if (
    tangentLength <=
      0.000001
  ) {
    return null;
  }

  const unitTangentX =
    tangentX /
    tangentLength;

  const unitTangentY =
    tangentY /
    tangentLength;

  const unitNormalX =
    -unitTangentY;

  const unitNormalY =
    unitTangentX;

  const tangentOffset =
    resolveInitialTangentOffset(
      slotIndex,
      tangentSpacingPx
    );

  const sideOrder =
    stableHash(
      `${webPosition.webId}:${slotIndex}`
    ) %
      2 ===
      0
      ? [
          1,
          -1
        ]
      : [
          -1,
          1
        ];

  const wallPoint =
    closestPointOnSegment({
      point: {
        x:
          projection.x +
          unitTangentX *
            tangentOffset,
        y:
          projection.y +
          unitTangentY *
            tangentOffset
      },
      startX:
        projection.x1,
      startY:
        projection.y1,
      endX:
        projection.x2,
      endY:
        projection.y2
    });

  for (
    const side of
    sideOrder
  ) {
    const point = {
      x:
        wallPoint.x +
        unitNormalX *
          wallWaitDistancePx *
          side,
      y:
        wallPoint.y +
        unitNormalY *
          wallWaitDistancePx *
          side
    };

    if (
      !isInitialWebSpawnPointAllowed({
        point,
        environment,
        sceneRect
      })
    ) {
      continue;
    }

    return Object.freeze({
      kind:
        "web-wall",
      waitKind:
        "web",
      webId:
        webPosition.webId,
      perchId:
        webPosition.perchId,
      x:
        point.x,
      y:
        point.y,
      wallX:
        wallPoint.x,
      wallY:
        wallPoint.y,
      webX:
        webPosition.point.x,
      webY:
        webPosition.point.y,
      webDistanceToWallPx:
        projection.distance,
      distance:
        0,
      rotation:
        Math.atan2(
          point.y -
            wallPoint.y,
          point.x -
            wallPoint.x
        ),
      initialPlacement:
        true
    });
  }

  return null;
}

function resolveInitialTangentOffset(
  slotIndex,
  spacingPx
) {
  if (
    slotIndex <=
      0
  ) {
    return 0;
  }

  const magnitude =
    Math.ceil(
      slotIndex /
      2
    ) *
    spacingPx;

  return slotIndex %
    2 ===
      1
      ? magnitude
      : -magnitude;
}

function isInitialWebSpawnPointAllowed({
  point,
  environment,
  sceneRect
}) {
  if (
    !isFinitePoint(
      point
    ) ||
    !isPointInsideSceneRect(
      point,
      sceneRect ??
      environment?.bounds ??
      environment?.sceneRect
    )
  ) {
    return false;
  }

  if (
    typeof environment?.isSpawnPointAllowed ===
      "function" &&
    environment.isSpawnPointAllowed(
      point
    ) !==
      true
  ) {
    return false;
  }

  if (
    typeof environment?.isMovementPointAllowed ===
      "function" &&
    environment.isMovementPointAllowed(
      point
    ) !==
      true
  ) {
    return false;
  }

  return true;
}

function isPointInsideSceneRect(
  point,
  sceneRect
) {
  if (
    !sceneRect ||
    typeof sceneRect !==
      "object"
  ) {
    return true;
  }

  const left =
    Number(
      sceneRect.left ??
      sceneRect.x
    );

  const top =
    Number(
      sceneRect.top ??
      sceneRect.y
    );

  const right =
    Number(
      sceneRect.right ??
      (
        Number.isFinite(
          left
        )
          ? left +
            Number(
              sceneRect.width
            )
          : NaN
      )
    );

  const bottom =
    Number(
      sceneRect.bottom ??
      (
        Number.isFinite(
          top
        )
          ? top +
            Number(
              sceneRect.height
            )
          : NaN
      )
    );

  if (
    !Number.isFinite(
      left
    ) ||
    !Number.isFinite(
      top
    ) ||
    !Number.isFinite(
      right
    ) ||
    !Number.isFinite(
      bottom
    )
  ) {
    return true;
  }

  return point.x >=
      left &&
    point.x <=
      right &&
    point.y >=
      top &&
    point.y <=
      bottom;
}

function applyInitialPlacementElevationCompatibility(
  options,
  populationLevel,
  fallbackCritter
) {
  const elevationBand =
    normaliseElevationBand(
      populationLevel?.elevationBand
    );

  if (elevationBand) {
    options.elevationBand =
      elevationBand;

    return;
  }

  applyElevationCompatibility(
    options,
    fallbackCritter
  );
}

function isInitialSpiderPlacementCandidate(
  critter
) {
  return Boolean(
    critter &&
    typeof critter ===
      "object" &&
    !critter.deathRecord &&
    critter.squashPending !==
      true &&
    (
      !critter.lifecycleState ||
      critter.lifecycleState ===
        "alive"
    ) &&
    isFinitePoint(
      critter
    )
  );
}

function compareInitialSpiderCandidates(
  first,
  second
) {
  const firstHash =
    stableHash(
      `${normaliseIdentifier(first?.id) ?? "spider"}:${resolveNonNegativeNumber(first?.lifecycle, 0)}`
    );

  const secondHash =
    stableHash(
      `${normaliseIdentifier(second?.id) ?? "spider"}:${resolveNonNegativeNumber(second?.lifecycle, 0)}`
    );

  if (
    firstHash !==
      secondHash
  ) {
    return firstHash -
      secondHash;
  }

  return compareText(
    normaliseIdentifier(
      first?.id
    ) ??
      "",
    normaliseIdentifier(
      second?.id
    ) ??
      ""
  );
}

function stableHash(
  value
) {
  const text =
    String(
      value
    );

  let hash =
    2166136261;

  for (
    let index = 0;
    index < text.length;
    index += 1
  ) {
    hash ^=
      text.charCodeAt(
        index
      );

    hash =
      Math.imul(
        hash,
        16777619
      );
  }

  return hash >>>
    0;
}

function compareText(
  first,
  second
) {
  return String(
    first
  ).localeCompare(
    String(
      second
    )
  );
}

function resolvePositiveInteger(
  value,
  fallback
) {
  const number =
    Number(
      value
    );

  if (
    Number.isInteger(
      number
    ) &&
    number >
      0
  ) {
    return number;
  }

  return Math.max(
    1,
    Math.floor(
      resolvePositiveNumber(
        fallback,
        1
      )
    )
  );
}

function resolveSpatialApi({
  api,
  currentTime
}) {
  if (
    api &&
    typeof api ===
      "object"
  ) {
    return api;
  }

  const now =
    normaliseTime(
      currentTime
    );

  if (
    cachedSpatialApiOwner === globalThis.game?.modules &&
    cachedSpatialApiGlobal === globalThis.dynamicWebs?.api &&
    now >= cachedSpatialApiCheckedAt &&
    now <
      cachedResolvedSpatialApiExpiresAt
  ) {
    return cachedResolvedSpatialApi;
  }

  cachedSpatialApiOwner = globalThis.game?.modules;
  cachedSpatialApiGlobal = globalThis.dynamicWebs?.api;
  cachedSpatialApiCheckedAt = now;
  cachedResolvedSpatialApi =
    resolveDynamicWebsSpatialApi();

  cachedResolvedSpatialApiExpiresAt =
    now +
    SPATIAL_API_REFRESH_MS;

  return cachedResolvedSpatialApi;
}

function resolveDestroyedWebIds({
  api,
  currentTime
}) {
  if (
    !api ||
    typeof api !==
      "object" ||
    typeof api.interactions?.getState !==
      "function"
  ) {
    return new Set();
  }

  const now =
    normaliseTime(
      currentTime
    );

  const cached =
    mutableStateCacheByApi.get(
      api
    );

  if (
    cached &&
    now >= cached.checkedAt &&
    now <
      cached.expiresAt
  ) {
    return cached.destroyedWebIds;
  }

  let snapshot;

  try {
    snapshot =
      api.interactions.getState();
  } catch (_error) {
    snapshot =
      null;
  }

  const destroyedWebIds =
    new Set(
      normaliseIdentifierArray(
        snapshot?.destroyedWebIds ??
        snapshot?.state?.destroyedWebIds ??
        snapshot?.mutableState?.destroyedWebIds
      )
    );

  mutableStateCacheByApi.set(
    api,
    {
      checkedAt: now,
      expiresAt:
        now +
        WEB_MUTABLE_STATE_REFRESH_MS,
      destroyedWebIds
    }
  );

  return destroyedWebIds;
}

function normaliseIdentifierArray(
  values
) {
  return (
    Array.isArray(
      values
    )
      ? values
      : []
  )
    .map(
      normaliseIdentifier
    )
    .filter(
      Boolean
    );
}

function applyElevationCompatibility(
  options,
  critter
) {
  const elevation =
    resolveCritterElevation(
      critter
    );

  if (
    elevation !==
      null
  ) {
    options.elevation =
      elevation;

    return;
  }

  const elevationBand =
    normaliseElevationBand(
      critter?.elevationBand
    );

  if (elevationBand) {
    options.elevationBand =
      elevationBand;
  }
}

function resolveCritterElevation(
  critter
) {
  for (
    const candidate of
    [
      critter?.elevation,
      critter?.elevationBand?.bottom,
      critter?.populationLevel?.elevationBand?.bottom,
      critter?.sprite?.elevation
    ]
  ) {
    const value =
      Number(
        candidate
      );

    if (
      Number.isFinite(
        value
      )
    ) {
      return value;
    }
  }

  return null;
}

function normaliseElevationBand(
  value
) {
  const bottom =
    Number(
      value?.bottom
    );

  const top =
    Number(
      value?.top
    );

  if (
    !Number.isFinite(
      bottom
    ) &&
    !Number.isFinite(
      top
    )
  ) {
    return null;
  }

  const safeBottom =
    Number.isFinite(
      bottom
    )
      ? bottom
      : top;

  const safeTop =
    Number.isFinite(
      top
    )
      ? top
      : safeBottom;

  return Object.freeze({
    bottom:
      Math.min(
        safeBottom,
        safeTop
      ),
    top:
      Math.max(
        safeBottom,
        safeTop
      )
  });
}

function resolveWebId(
  value
) {
  return normaliseIdentifier(
    value?.webId ??
    value?.web?.id ??
    value?.web?.webId ??
    value?.id
  );
}

function resolveWebCategory(
  value
) {
  return normaliseIdentifier(
    value?.webKind ??
    value?.category ??
    value?.categoryId ??
    value?.web?.kind ??
    value?.web?.category
  );
}

function normaliseWallSegmentEndpoints(
  wallSegment
) {
  if (
    !wallSegment ||
    typeof wallSegment !==
      "object"
  ) {
    return null;
  }

  const x1 =
    Number(
      wallSegment.x1 ??
      wallSegment.startX ??
      wallSegment.a?.x ??
      wallSegment.from?.x ??
      wallSegment.start?.x ??
      wallSegment.c?.[0]
    );

  const y1 =
    Number(
      wallSegment.y1 ??
      wallSegment.startY ??
      wallSegment.a?.y ??
      wallSegment.from?.y ??
      wallSegment.start?.y ??
      wallSegment.c?.[1]
    );

  const x2 =
    Number(
      wallSegment.x2 ??
      wallSegment.endX ??
      wallSegment.b?.x ??
      wallSegment.to?.x ??
      wallSegment.end?.x ??
      wallSegment.c?.[2]
    );

  const y2 =
    Number(
      wallSegment.y2 ??
      wallSegment.endY ??
      wallSegment.b?.y ??
      wallSegment.to?.y ??
      wallSegment.end?.y ??
      wallSegment.c?.[3]
    );

  if (
    !Number.isFinite(
      x1
    ) ||
    !Number.isFinite(
      y1
    ) ||
    !Number.isFinite(
      x2
    ) ||
    !Number.isFinite(
      y2
    ) ||
    (
      x1 ===
        x2 &&
      y1 ===
        y2
    )
  ) {
    return null;
  }

  return {
    startX:
      x1,
    startY:
      y1,
    endX:
      x2,
    endY:
      y2
  };
}

function closestPointOnSegment({
  point,
  startX,
  startY,
  endX,
  endY
}) {
  const dx =
    endX -
    startX;

  const dy =
    endY -
    startY;

  const lengthSquared =
    dx *
      dx +
    dy *
      dy;

  if (
    lengthSquared <=
      0
  ) {
    return {
      x:
        endX,
      y:
        endY
    };
  }

  const progress =
    clamp(
      (
        (
          Number(
            point.x
          ) -
          startX
        ) *
          dx +
        (
          Number(
            point.y
          ) -
          startY
        ) *
          dy
      ) /
        lengthSquared,
      0,
      1
    );

  return {
    x:
      startX +
      dx *
        progress,
    y:
      startY +
      dy *
        progress
  };
}

function clearCachedWebTarget(
  critter,
  {
    preserveNextQuery =
      false
  } = {}
) {
  const nextQueryAt =
    critter.spiderWebPreferenceNextQueryAt;

  critter.spiderWebTargetWebId =
    null;

  critter.spiderWebTargetPerchId =
    null;

  critter.spiderWebTargetPointX =
    null;

  critter.spiderWebTargetPointY =
    null;

  critter.spiderWebTargetApproachX =
    null;

  critter.spiderWebTargetApproachY =
    null;

  critter.spiderWebTargetWallX =
    null;

  critter.spiderWebTargetWallY =
    null;

  critter.spiderWebTargetWebDistanceToWallPx =
    null;

  critter.spiderWebTargetExpiresAt =
    0;

  if (
    preserveNextQuery
  ) {
    critter.spiderWebPreferenceNextQueryAt =
      nextQueryAt;
  }
}

function isFinitePoint(
  value
) {
  return Boolean(
    value &&
    Number.isFinite(
      Number(
        value.x
      )
    ) &&
    Number.isFinite(
      Number(
        value.y
      )
    )
  );
}

function distanceBetween(
  first,
  second
) {
  return Math.hypot(
    Number(
      second?.x
    ) -
    Number(
      first?.x
    ),
    Number(
      second?.y
    ) -
    Number(
      first?.y
    )
  );
}

function normaliseIdentifier(
  value
) {
  if (
    value ===
      null ||
    value ===
      undefined
  ) {
    return null;
  }

  const identifier =
    String(
      value
    ).trim();

  return identifier ||
    null;
}

function normaliseTime(
  value
) {
  const number =
    Number(
      value
    );

  return Number.isFinite(
    number
  )
    ? number
    : Date.now();
}

function resolveFiniteNumber(
  value,
  fallback
) {
  const number =
    Number(
      value
    );

  return Number.isFinite(
    number
  )
    ? number
    : fallback;
}

function resolvePositiveNumber(
  value,
  fallback
) {
  const number =
    Number(
      value
    );

  return Number.isFinite(
    number
  ) &&
    number >
      0
    ? number
    : fallback;
}

function resolveNonNegativeNumber(
  value,
  fallback
) {
  const number =
    Number(
      value
    );

  return Number.isFinite(
    number
  ) &&
    number >=
      0
    ? number
    : fallback;
}

function clamp(
  value,
  minimum,
  maximum
) {
  return Math.min(
    maximum,
    Math.max(
      minimum,
      value
    )
  );
}



// scripts/simulation/perception/lightSourceDetection.js
// Purpose: Resolve reusable level-aware source targets and diagnostics; attraction and orbit decisions remain with consumers.
import {collectLightCandidates, buildLightTargetSnapshot, resolveLightPerceptionSnapshot} from "./lightPerceptionSnapshots.js";
import {isTokenCompatibleWithObserverLevel} from "./tokenSources.js";
import {
  isDocumentInElevationBand
} from "../../foundry/foundryCompatibility.js";

import {
  elevationBandsOverlap,
  matchesNativeFloorMembership
} from "../../spatial/levelAwareness.js";

import {
  firstElevationBand,
  firstIdentifier,
  firstPlainObject,
  isPointLike,
  normaliseOptionalIdentifier
} from "./lightPerceptionValues.js";

const LIGHT_SOURCE_SNAPSHOT_CACHE_PREFIX =
  "perception.light-targets";

const MAX_PROVENANCE_DIAGNOSTICS_PER_SNAPSHOT =
  16;

const LIGHT_SOURCE_SNAPSHOT_MAXIMUM_AGE_MS =
  250;

let lightTargetRevision = 0;

export function getLightTargetRevision() {
  return lightTargetRevision;
}

/** Invalidate light candidates only when source data changes. */
export function registerLightTargetRefreshHooks(hooks) {
  const invalidate = () => { lightTargetRevision += 1; };
  hooks.on("createAmbientLight", invalidate);
  hooks.on("updateAmbientLight", invalidate);
  hooks.on("deleteAmbientLight", invalidate);
  hooks.on("createToken", token => {
    if (hasPositiveTokenLightEmission(token)) invalidate();
  });
  hooks.on("deleteToken", token => {
    if (hasPositiveTokenLightEmission(token)) invalidate();
  });
  hooks.on("updateToken", (token, changes) => {
    if (!changes) return;
    if (Object.hasOwn(changes, "light") || (hasPositiveTokenLightEmission(token) &&
      (Object.hasOwn(changes, "elevation") || Object.hasOwn(changes, "level") || Object.hasOwn(changes, "hidden")))) invalidate();
  });
}

/**
 * Resolve the ordered light targets compatible with one observer.
 *
 * The public array contract is retained for direct callers. Runtime callers
 * share the underlying snapshot through speciesFrameCache for the lifetime of
 * one population fixed-step context.
 *
 * @param {object} context - Critter update context.
 * @param {object} critter - Observer position and level metadata.
 * @returns {ReadonlyArray<object>} Compatible light targets.
 */
export function resolvePerceivedLightSources(
  context,
  critter
) {
  return resolvePerceivedLightSnapshot(
    context,
    critter
  ).targets;
}

/**
 * Resolve one fixed-step light-target snapshot.
 *
 * Source enumeration, classification, level filtering, and normalisation are
 * identical for observers sharing one population level during a fixed step. The
 * snapshot therefore belongs in the generic speciesFrameCache rather than
 * being rebuilt for every observer update.
 *
 * @param {object} context - Critter update context.
 * @param {object} critter - Observer position and level metadata.
 * @param {object|null} [speciesProfiler=null] - Optional species profiler.
 * @returns {Readonly<object>} Target array and id lookup.
 */
export function resolvePerceivedLightSnapshot(context, critter, speciesProfiler = context?.speciesProfiler ?? null) {
  const levelContext = resolvePerceivedLevelContext(critter, context);
  const cacheKey = createPerceivedLightSnapshotCacheKey(levelContext);
  return resolveLightPerceptionSnapshot({context, cacheKey,
    resourceId: LIGHT_SOURCE_SNAPSHOT_CACHE_PREFIX,
    revision: resolvePerceivedLightSnapshotRevision(context),
    maximumAgeMs: LIGHT_SOURCE_SNAPSHOT_MAXIMUM_AGE_MS,
    currentTime: resolvePerceivedLightSnapshotTime(context),
    build: () => buildPerceivedLightTargetSnapshot({context, levelContext, speciesProfiler, cacheKey})});
}

function buildPerceivedLightTargetSnapshot({context, levelContext, speciesProfiler, cacheKey}) {
  const candidates = collectLightCandidates(collectLightCandidateRoots(context), {isPotentialSource: isPotentialLightSource});
  const diagnosticsEnabled = typeof speciesProfiler?.recordDiagnostic === 'function';
  const provenanceById = new Map();
  const {targets: frozenTargets, targetsById} = buildLightTargetSnapshot({candidates,
    normaliseTarget: (source, index) => normaliseLightTarget(source, index, levelContext),
    priority: resolveLightSourcePriority,
    onAccepted: diagnosticsEnabled ? (candidate, target) => provenanceById.set(target.id,
      createAcceptedLightTargetProvenance({source: candidate.source, target, origin: candidate.origin})) : null});
  const provenanceEntries =
    diagnosticsEnabled
      ? Array.from(
          provenanceById.values()
        ).slice(
          0,
          MAX_PROVENANCE_DIAGNOSTICS_PER_SNAPSHOT
        )
      : [];

  if (
    diagnosticsEnabled
  ) {
    speciesProfiler.recordDiagnostic(
      "lightTargetSnapshot",
      {
        cacheKey,
        candidateCount:
          candidates.length,
        targetCount:
          frozenTargets.length
      }
    );

    for (
      const provenance of
      provenanceEntries
    ) {
      speciesProfiler.recordDiagnostic(
        "acceptedLightTarget",
        provenance
      );
    }
  }

  return Object.freeze({
    targets:
      frozenTargets,
    targetsById
  });
}

function collectLightCandidateRoots(
  context
) {
  if (
    context &&
    Object.prototype.hasOwnProperty.call(
      context,
      "lightSources"
    )
  ) {
    return [
      Object.freeze({
        origin:
          "context.lightSources",
        value:
          context.lightSources
      })
    ];
  }

  const roots = [
    [
      "context.lights",
      context?.lights
    ],
    [
      "context.frame.lightSources",
      context?.frame?.lightSources
    ],
    [
      "context.frame.lights",
      context?.frame?.lights
    ],
    [
      "context.environment.lightSources",
      context?.environment?.lightSources
    ],
    [
      "context.environment.lights",
      context?.environment?.lights
    ],
    [
      "context.environment.getLightSources",
      typeof context?.environment?.getLightSources ===
        "function"
        ? context.environment.getLightSources()
        : null
    ],
    [
      "context.population.lightSources",
      context?.population?.lightSources
    ],
    [
      "context.population.lights",
      context?.population?.lights
    ],
    [
      "context.population.environment.lightSources",
      context?.population?.environment?.lightSources
    ],
    [
      "context.population.environment.getLightSources",
      typeof context?.population?.environment?.getLightSources ===
        "function"
        ? context.population.environment.getLightSources()
        : null
    ],
    [
      "context.runtime.lightSources",
      context?.runtime?.lightSources
    ],
    [
      "context.runtime.lights",
      context?.runtime?.lights
    ],
    [
      "context.runtime.lighting.sources",
      context?.runtime?.lighting?.sources
    ],
    [
      "context.runtime.canvas.effects.lightSources",
      context?.runtime?.canvas?.effects?.lightSources
    ],
    [
      "context.runtime.canvas.lighting.sources",
      context?.runtime?.canvas?.lighting?.sources
    ],
    [
      "context.canvas.effects.lightSources",
      context?.canvas?.effects?.lightSources
    ],
    [
      "context.canvas.lighting.sources",
      context?.canvas?.lighting?.sources
    ],
    [
      "canvas.effects.lightSources",
      globalThis.canvas?.effects?.lightSources
    ],
    [
      "canvas.lighting.sources",
      globalThis.canvas?.lighting?.sources
    ],
    [
      "canvas.lighting.placeables",
      globalThis.canvas?.lighting?.placeables
    ],
    [
      "canvas.lights.placeables",
      globalThis.canvas?.lights?.placeables
    ],
    [
      "canvas.scene.lights",
      globalThis.canvas?.scene?.lights
    ]
  ];

  return roots.map(
    ([
      origin,
      value
    ]) =>
      Object.freeze({
        origin,
        value
      })
  );
}

export function createPerceivedLightSnapshotCacheKey(
  levelContext
) {
  const elevationBand =
    levelContext?.elevationBand;

  return [
    LIGHT_SOURCE_SNAPSHOT_CACHE_PREFIX,
    normaliseOptionalIdentifier(
      levelContext?.levelProvider
    ) ??
      "unknown-provider",
    normaliseOptionalIdentifier(
      levelContext?.levelId
    ) ??
      "unknown-level",
    normaliseCacheBoundary(
      elevationBand?.bottom
    ),
    normaliseCacheBoundary(
      elevationBand?.top
    )
  ].join(
    "|"
  );
}

function normaliseCacheBoundary(
  value
) {
  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  )
    ? String(
        numericValue
      )
    : "none";
}



function normaliseLightTarget(
  source,
  index,
  levelContext
) {
  if (
    !source ||
    typeof source !==
      "object" ||
    isLightSourceDisabled(
      source
    )
  ) {
    return null;
  }

  if (
    !isLightSourceCompatibleWithPerceivedLevel(
      source,
      levelContext
    )
  ) {
    return null;
  }

  const levelMetadata =
    resolveLightLevelMetadata(
      source
    );

  const point =
    resolveLightPoint(
      source
    );

  if (
    !point
  ) {
    return null;
  }

  const id =
    resolveCanonicalLightTargetId(
      source,
      index,
      point
    );

  return Object.freeze({
    id,
    x:
      point.x,
    y:
      point.y,
    radiusPx:
      resolveLightRadiusPx(
        source
      ),
    levelId:
      levelMetadata.levelId,
    elevationBand:
      levelMetadata.elevationBand
  });
}

export function isLightSourceCompatibleWithPerceivedLevel(
  source,
  levelContext
) {
  if (
    !levelContext ||
    (
      !levelContext.levelId &&
      !levelContext.elevationBand
    )
  ) {
    return true;
  }

  if (isTokenOwnedSource(source)) {
    return isTokenCompatibleWithObserverLevel(
      source.object?.document ?? source.document ?? source,
      levelContext
    );
  }

  const document = source.object?.document ?? source.document ?? source;
  const levels = document.documentName === "AmbientLight" ? document.levels : null;
  const membership = matchesNativeFloorMembership(levelContext, levels, document.parent?.levels ? document.parent : undefined);
  if (membership !== null) return membership;

  const lightLevelMetadata =
    resolveLightLevelMetadata(
      source
    );

  if (
    levelContext.levelId &&
    lightLevelMetadata.levelId &&
    levelContext.levelId !==
      lightLevelMetadata.levelId
  ) {
    return false;
  }

  if (
    levelContext.elevationBand
  ) {
    const providerResult =
      resolveProviderLightLevelCompatibility(
        source,
        levelContext.elevationBand
      );

    if (
      providerResult !==
        null
    ) {
      return providerResult;
    }

    if (
      lightLevelMetadata.elevationBand
    ) {
      return elevationBandsOverlap(
        lightLevelMetadata.elevationBand,
        levelContext.elevationBand
      );
    }
  }

  return true;
}

function resolveProviderLightLevelCompatibility(
  source,
  elevationBand
) {
  for (
    const candidate of
    [
      source.document,
      source.object?.document,
      source
    ]
  ) {
    const result =
      isDocumentInElevationBand(
        candidate,
        elevationBand
      );

    if (
      result !==
        null
    ) {
      return result;
    }
  }

  return null;
}

export function resolvePerceivedLevelContext(
  critter,
  context
) {
  const populationLevel =
    firstPlainObject(
      critter?.populationLevel,
      critter?.level,
      context?.populationLevel,
      context?.level,
      context?.frame?.populationLevel,
      context?.population?.populationLevel,
      context?.population?.level,
      context?.environment?.populationLevel,
      context?.sharedPopulationState?.metadata?.populationLevel,
      context?.sharedPopulationState?.metadata
    );

  return Object.freeze({
    levelId:
      firstIdentifier(
        critter?.levelId,
        populationLevel?.levelId,
        context?.levelId,
        context?.frame?.populationLevel?.levelId,
        context?.population?.levelId,
        context?.population?.populationLevel?.levelId,
        context?.sharedPopulationState?.metadata?.levelId
      ),

    levelProvider:
      firstIdentifier(
        critter?.levelProvider,
        populationLevel?.provider,
        populationLevel?.levelProvider,
        context?.levelProvider,
        context?.frame?.levelProvider,
        context?.population?.levelProvider,
        context?.sharedPopulationState?.metadata?.levelProvider
      ),

    elevationBand:
      firstElevationBand(
        critter?.elevationBand,
        populationLevel?.elevationBand,
        context?.elevationBand,
        context?.frame?.populationLevel?.elevationBand,
        context?.population?.elevationBand,
        context?.population?.populationLevel?.elevationBand,
        context?.environment?.elevationBand,
        context?.sharedPopulationState?.metadata?.elevationBand
      )
  });
}

function resolveLightLevelMetadata(
  source
) {
  const containers =
    collectLightLevelContainers(
      source
    );

  return Object.freeze({
    levelId:
      firstIdentifier(
        ...containers.flatMap(
          (container) => [
            container.levelId,
            container.level?.levelId,
            container.level?.id,
            typeof container.level ===
              "string"
              ? container.level
              : null,
            container === source?.level
              ? container.id
              : null
          ]
        )
      ),

    levelProvider:
      firstIdentifier(
        ...containers.flatMap(
          (container) => [
            container.levelProvider,
            container.provider,
            container.level?.levelProvider,
            container.level?.provider
          ]
        )
      ),

    elevationBand:
      firstElevationBand(
        ...containers.flatMap(
          (container) => [
            container.elevationBand,
            container.level?.elevationBand,
            container
          ]
        )
      )
  });
}

function collectLightLevelContainers(
  source
) {
  return [
    source,
    source?.level,
    source?.document,
    source?.object?.document,
    source?.document?._source,
    source?.object?.document?._source,
    source?.data,
    source?._source,
    source?.flags?.levels,
    source?.flags?.["levels-3d-preview"],
    source?.document?.flags?.levels,
    source?.document?.flags?.["levels-3d-preview"],
    source?.object?.document?.flags?.levels,
    source?.object?.document?.flags?.["levels-3d-preview"],
    source?.data?.flags?.levels,
    source?._source?.flags?.levels
  ].filter(
    (candidate) =>
      candidate &&
      typeof candidate ===
        "object"
  );
}

function isPotentialLightSource(
  value
) {
  return Boolean(
    value &&
    typeof value ===
      "object" &&
    !isVisionOnlySource(
      value
    ) &&
    (
      isPointLike(
        value
      ) ||
      isPointLike(
        value.center
      ) ||
      isPointLike(
        value.position
      ) ||
      isPointLike(
        value.object?.center
      ) ||
      isPointLike(
        value.document
      ) ||
      isPointLike(
        value.object?.document
      )
    )
  );
}

function isLightSourceDisabled(
  source
) {
  if (
    source.disabled ===
      true ||
    source.hidden ===
      true ||
    source.active ===
      false ||
    source.emitsLight ===
      false ||
    source.object?.visible ===
      false ||
    source.document?.hidden ===
      true ||
    source.object?.document?.hidden ===
      true ||
    isVisionOnlySource(
      source
    )
  ) {
    return true;
  }

  const configuredEmissionState =
    resolveConfiguredLightEmissionState(
      source
    );

  if (
    configuredEmissionState.explicit &&
    !configuredEmissionState.positive
  ) {
    return true;
  }

  /*
   * Foundry may retain token-owned point-source objects even when that token
   * emits no light. A token position alone is not a light source: token-owned
   * candidates must provide positive light-emission evidence.
   */
  if (
    isTokenOwnedSource(
      source
    ) &&
    !hasPositiveTokenLightEmission(
      source
    )
  ) {
    return true;
  }

  return false;
}

function resolveConfiguredLightEmissionState(
  source
) {
  let explicit =
    false;

  let positive =
    false;

  for (
    const container of
    [
      source?.config,
      source?.light,
      source?.data?.config,
      source?.data?.light,
      source?._source?.config,
      source?._source?.light,
      source?.document?.config,
      source?.document?.light,
      source?.document?._source?.config,
      source?.document?._source?.light,
      source?.object?.document?.config,
      source?.object?.document?.light,
      source?.object?.document?._source?.config,
      source?.object?.document?._source?.light
    ]
  ) {
    if (
      !container ||
      typeof container !==
        "object"
    ) {
      continue;
    }

    for (
      const key of
      [
        "radiusPx",
        "radius",
        "dim",
        "bright"
      ]
    ) {
      if (
        container[key] ===
          undefined ||
        container[key] ===
          null
      ) {
        continue;
      }

      const numericValue =
        Number(
          container[key]
        );

      if (
        !Number.isFinite(
          numericValue
        )
      ) {
        continue;
      }

      explicit =
        true;

      if (
        numericValue >
          0
      ) {
        positive =
          true;
      }
    }
  }

  return {
    explicit,
    positive
  };
}

function hasPositiveTokenLightEmission(
  source
) {
  const tokenDocument =
    resolveTokenDocument(
      source
    );

  for (
    const container of
    [
      tokenDocument?.light,
      tokenDocument?._source?.light,
      source?.light,
      source?.data?.light,
      source?._source?.light,
      source?.document?.light,
      source?.document?._source?.light,
      source?.object?.document?.light,
      source?.object?.document?._source?.light
    ]
  ) {
    if (
      !container ||
      typeof container !==
        "object"
    ) {
      continue;
    }

    const hasDim =
      container.dim !==
        undefined &&
      container.dim !==
        null;

    const hasBright =
      container.bright !==
        undefined &&
      container.bright !==
        null;

    if (
      !hasDim &&
      !hasBright
    ) {
      continue;
    }

    if (
      Number(
        container.dim ?? 0
      ) >
        0 ||
      Number(
        container.bright ?? 0
      ) >
        0
    ) {
      return true;
    }
  }

  /*
   * Token ownership changes the burden of proof. Runtime PointLightSource
   * geometry may remain alive after emission is disabled, so a positive radius
   * is never sufficient by itself. A token source must be backed by an
   * explicit positive token-light configuration; missing or zero configuration
   * fails closed.
   */
  return false;
}

function isTokenOwnedSource(
  source
) {
  if (
    collectSourceKindLabels(
      source
    ).some(
      (label) =>
        /token/i.test(
          label
        )
    )
  ) {
    return true;
  }

  const sourceId =
    normaliseOptionalIdentifier(
      source?.sourceId
    );

  return Boolean(
    sourceId &&
    /^token(?:[.:]|$)/i.test(
      sourceId
    )
  );
}

function isVisionOnlySource(
  source
) {
  return collectSourceKindLabels(
    source
  ).some(
    (label) =>
      /vision|sight/i.test(
        label
      ) &&
      !/light/i.test(
        label
      )
  );
}

function collectSourceKindLabels(
  source
) {
  return [
    source?.constructor?.name,
    source?.sourceType,
    source?.type,
    source?.documentName,
    source?.document?.documentName,
    source?.document?.constructor?.name,
    source?.object?.documentName,
    source?.object?.constructor?.name,
    source?.object?.document?.documentName,
    source?.object?.document?.constructor?.name
  ].filter(
    (candidate) =>
      typeof candidate ===
        "string" &&
      candidate.trim().length >
        0
  );
}

function createAcceptedLightTargetProvenance({
  source,
  target,
  origin
}) {
  const tokenDocument =
    resolveTokenDocument(
      source
    );

  const tokenLight =
    firstPlainObject(
      tokenDocument?.light,
      tokenDocument?._source?.light
    );

  return Object.freeze({
    targetId:
      target.id,
    targetX:
      target.x,
    targetY:
      target.y,
    discoveredFrom:
      normaliseOptionalIdentifier(
        origin
      ) ??
      "unknown",
    candidateConstructor:
      normaliseOptionalIdentifier(
        source?.constructor?.name
      ),
    sourceId:
      normaliseOptionalIdentifier(
        source?.sourceId
      ),
    sourceObjectId:
      normaliseOptionalIdentifier(
        source?.id
      ),
    sourceKindLabels:
      Object.freeze(
        Array.from(
          new Set(
            collectSourceKindLabels(
              source
            )
          )
        )
      ),
    documentType:
      normaliseOptionalIdentifier(
        source?.document?.documentName ??
        source?.document?.constructor?.name
      ),
    documentId:
      normaliseOptionalIdentifier(
        source?.document?.id
      ),
    ownerConstructor:
      normaliseOptionalIdentifier(
        source?.object?.constructor?.name
      ),
    ownerId:
      normaliseOptionalIdentifier(
        source?.object?.id ??
        source?.object?.document?.id
      ),
    tokenDocumentId:
      normaliseOptionalIdentifier(
        tokenDocument?.id
      ),
    tokenLightDim:
      normaliseNullableFiniteNumber(
        tokenLight?.dim
      ),
    tokenLightBright:
      normaliseNullableFiniteNumber(
        tokenLight?.bright
      ),
    sourceRadiusPx:
      resolveLightRadiusPx(
        source
      ),
    sourceActive:
      normaliseNullableBoolean(
        source?.active
      ),
    sourceDisabled:
      normaliseNullableBoolean(
        source?.disabled
      ),
    sourceHidden:
      normaliseNullableBoolean(
        source?.hidden ??
        source?.document?.hidden ??
        source?.object?.document?.hidden
      ),
    sourceEmitsLight:
      normaliseNullableBoolean(
        source?.emitsLight
      ),
    ownerVisible:
      normaliseNullableBoolean(
        source?.object?.visible
      )
  });
}

function resolveTokenDocument(
  source
) {
  for (
    const candidate of
    [
      source?.object?.document,
      source?.document,
      source?.object,
      source
    ]
  ) {
    if (
      !candidate ||
      typeof candidate !==
        "object"
    ) {
      continue;
    }

    const labels = [
      candidate.documentName,
      candidate.constructor?.name,
      candidate.document?.documentName,
      candidate.document?.constructor?.name
    ].filter(
      (label) =>
        typeof label ===
          "string"
    );

    if (
      labels.some(
        (label) =>
          /token/i.test(
            label
          )
      )
    ) {
      return candidate.document ??
        candidate;
    }
  }

  const tokenId =
    resolveTokenIdFromSource(
      source
    );

  if (!tokenId) {
    return null;
  }

  try {
    const placeable =
      globalThis.canvas?.tokens?.get?.(
        tokenId
      ) ??
      globalThis.canvas?.tokens?.placeables?.find?.(
        (candidate) =>
          normaliseOptionalIdentifier(
            candidate?.id ??
            candidate?.document?.id
          ) ===
            tokenId
      ) ??
      null;

    const document =
      placeable?.document ??
      globalThis.canvas?.scene?.tokens?.get?.(
        tokenId
      ) ??
      null;

    return document &&
      typeof document ===
        "object"
      ? document
      : null;
  } catch (_error) {
    return null;
  }
}

function resolveTokenIdFromSource(
  source
) {
  const sourceId =
    normaliseOptionalIdentifier(
      source?.sourceId
    );

  if (!sourceId) {
    return null;
  }

  const matched =
    /^token(?:[.:])([^.:]+)/i.exec(
      sourceId
    );

  return normaliseOptionalIdentifier(
    matched?.[1]
  );
}

function normaliseNullableFiniteNumber(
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

function normaliseNullableBoolean(
  value
) {
  return typeof value ===
    "boolean"
    ? value
    : null;
}

function resolveLightPoint(
  source
) {
  for (
    const candidate of
    [
      source,
      source.center,
      source.position,
      source.object?.center,
      source.document,
      source.object?.document,
      source.document?._source,
      source.object?.document?._source,
      source.data,
      source._source
    ]
  ) {
    if (
      isPointLike(
        candidate
      )
    ) {
      return {
        x:
          Number(
            candidate.x
          ),
        y:
          Number(
            candidate.y
          )
      };
    }
  }

  return null;
}

function resolveLightRadiusPx(
  source
) {
  for (
    const candidate of
    [
      source?.radiusPx,
      source?.radius,
      source?.data?.radiusPx,
      source?.data?.radius
    ]
  ) {
    const radius =
      Number(
        candidate
      );

    if (
      Number.isFinite(
        radius
      ) &&
      radius >
        0
    ) {
      return radius;
    }
  }

  const configuredDistance =
    resolveConfiguredLightDistance(
      source
    );

  return configuredDistance >
    0
    ? convertSceneDistanceToPixels(
        configuredDistance
      )
    : 0;
}

function resolveConfiguredLightDistance(
  source
) {
  for (
    const container of
    [
      source?.config,
      source?.light,
      source?.data?.config,
      source?.data?.light,
      source?._source?.config,
      source?._source?.light,
      source?.document?.config,
      source?.document?.light,
      source?.document?._source?.config,
      source?.document?._source?.light,
      source?.object?.document?.config,
      source?.object?.document?.light,
      source?.object?.document?._source?.config,
      source?.object?.document?._source?.light
    ]
  ) {
    if (
      !container ||
      typeof container !==
        "object"
    ) {
      continue;
    }

    const dim =
      Number(
        container.dim
      );

    const bright =
      Number(
        container.bright
      );

    const distance =
      Math.max(
        Number.isFinite(
          dim
        )
          ? dim
          : 0,
        Number.isFinite(
          bright
        )
          ? bright
          : 0
      );

    if (
      distance >
        0
    ) {
      return distance;
    }
  }

  return 0;
}

function convertSceneDistanceToPixels(
  distance
) {
  const gridSize =
    firstPositiveFiniteNumber(
      globalThis.canvas?.dimensions?.size,
      globalThis.canvas?.scene?.grid?.size,
      globalThis.canvas?.grid?.size,
      100
    );

  const gridDistance =
    firstPositiveFiniteNumber(
      globalThis.canvas?.dimensions?.distance,
      globalThis.canvas?.scene?.grid?.distance,
      5
    );

  return distance *
    gridSize /
    gridDistance;
}

function firstPositiveFiniteNumber(
  ...values
) {
  for (
    const value of
    values
  ) {
    const numericValue =
      Number(
        value
      );

    if (
      Number.isFinite(
        numericValue
      ) &&
      numericValue >
        0
    ) {
      return numericValue;
    }
  }

  return 1;
}

function resolveLightSourcePriority(
  source
) {
  const labels =
    collectSourceKindLabels(
      source
    );

  if (
    labels.some(
      (label) =>
        /pointlightsource/i.test(
          label
        )
    )
  ) {
    return 3;
  }

  if (
    source?.object ||
    labels.some(
      (label) =>
        /ambientlight/i.test(
          label
        ) &&
        !/document/i.test(
          label
        )
    )
  ) {
    return 2;
  }

  return 1;
}

function resolveCanonicalLightTargetId(
  source,
  index,
  point
) {
  const tokenOwned =
    isTokenOwnedSource(
      source
    );

  const tokenDocument =
    tokenOwned
      ? resolveTokenDocument(
          source
        )
      : null;

  const tokenId =
    tokenOwned
      ? normaliseOptionalIdentifier(
          tokenDocument?.id ??
          resolveTokenIdFromSource(
            source
          )
        )
      : null;

  if (tokenId) {
    return `Token.${tokenId}`;
  }

  const sourceId =
    normaliseOptionalIdentifier(
      source?.sourceId
    );

  const sourceDocument =
    source?.document ??
    source?.object?.document ??
    source ??
    null;

  const documentId =
    normaliseOptionalIdentifier(
      sourceDocument?.id
    );

  const documentLabels =
    collectSourceKindLabels(
      source
    );

  if (
    documentId &&
    documentLabels.some(
      (label) =>
        /ambientlight|lightdocument/i.test(
          label
        )
    )
  ) {
    return `AmbientLight.${documentId}`;
  }

  const sourceIdMatch =
    /^(AmbientLight|Token)(?:[.:])([^.:]+)/i.exec(
      sourceId ??
      ""
    );

  if (sourceIdMatch) {
    const prefix =
      /^token$/i.test(
        sourceIdMatch[1]
      )
        ? "Token"
        : "AmbientLight";

    return `${prefix}.${sourceIdMatch[2]}`;
  }

  return normaliseOptionalIdentifier(
    source?.id ??
    sourceId ??
    documentId ??
    source?.object?.id
  ) ??
    `light-${index}-${point.x}-${point.y}`;
}

function resolvePerceivedLightSnapshotRevision(
  context
) {
  for (
    const value of
    [
      context?.lightingRevision,
      context?.frame?.lightingRevision,
      context?.environment?.lightingRevision,
      context?.runtime?.lighting?.revision,
      context?.runtime?.lightRevision,
      globalThis.canvas?.lighting?.revision,
      globalThis.canvas?.effects?.lightingRevision
    ]
  ) {
    if (
      value !==
        null &&
      value !==
        undefined
    ) {
      return `${lightTargetRevision}:${String(value)}`;
    }
  }

  return String(lightTargetRevision);
}

function resolvePerceivedLightSnapshotTime(
  context
) {
  for (
    const value of
    [
      context?.currentTime,
      context?.frame?.currentTime
    ]
  ) {
    const numericValue =
      Number(
        value
      );

    if (
      Number.isFinite(
        numericValue
      )
    ) {
      return numericValue;
    }
  }

  return Date.now();
}


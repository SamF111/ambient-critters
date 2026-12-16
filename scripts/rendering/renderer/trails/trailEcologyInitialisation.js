// scripts/rendering/renderer/trails/trailEcologyInitialisation.js

/**
 * Purpose
 *
 * This renderer helper creates the initial trail ecology state for a freshly
 * rendered population and records the runtime cache metadata used by
 * diagnostics. It exists at the renderer boundary because CritterType shared
 * state provides the trail data, while runtime trail ecology state is owned by
 * TrailEcologyRuntimeService and behaviour services own scoring, decay, and
 * influence updates after construction.
 */

import {
  clearRuntimeDebugTrailSnapshot,
  setRuntimeDebugTrailSnapshot
} from "../../../runtime/debug/debugOverlayRuntimeApi.js";

import {
  resolveAmbientCrittersRuntime
} from "../../../runtime/runtimeRegistry.js";

import {
  createTrailEcologyDebugSummary,
  createTrailEcologyStateFromTrails
} from "../../../simulation/trails/trailEcology.js";

import {
  clearTrailCacheMetadata
} from "./trailEcologyCacheMetadata.js";

import {
  createTrailEcologyOptionsFromPreset,
  createTrailEcologySignature
} from "./trailEcologyStateConfiguration.js";

import {getPopulationTrailEcologyService} from '../../../runtime/trails/populationTrailEcologyBindings.js';

/**
 * Create or preserve the generic trail ecology state for the current trail set.
 *
 * The renderer owns initialisation only. It does not tick decay, add danger
 * influences, score trails, or make critter-specific decisions. Those belong
 * to behaviour-level systems.
 *
 * @param {object} options - Trail ecology initialisation values.
 * @param {object} options.runtime - Ambient Critters runtime.
 * @param {object} options.preset - Active preset.
 * @param {object} options.sharedPopulationState - Shared population state.
 * @returns {object|null} Trail ecology state or null.
 */
export function createRuntimeTrailEcologyState({
  runtime,
  preset,
  sharedPopulationState
}) {
  const rootTrailEcologyService =
    resolveRuntimeTrailEcologyService(
      runtime
    );
  const trailEcologyService = rootTrailEcologyService.bindPopulationState?.(sharedPopulationState) ?? rootTrailEcologyService;

  const trails =
    resolveLevelFilteredTrails(
      sharedPopulationState
    );

  const levelMetadata =
    createTrailEcologyLevelMetadata(
      sharedPopulationState
    );

  if (
    trails.length ===
      0
  ) {
    trailEcologyService.setSignature(
      null
    );

    trailEcologyService.setSummary(
      null
    );

    return null;
  }

  const trailEcologySignature =
    createLevelAwareTrailEcologySignature({
      signature:
        createTrailEcologySignature({
          runtime,
          preset,
          trails
        }),
      levelMetadata
    });

  const existingTrailEcology =
    typeof trailEcologyService.getExistingState === 'function' ? trailEcologyService.getExistingState() :
      resolveExistingTrailEcologyState(runtime);

  if (
    existingTrailEcology &&
    trailEcologyService.getSignature() ===
      trailEcologySignature &&
    Array.isArray(
      existingTrailEcology.trails
    )
  ) {
    const reusableTrailEcology =
      enrichTrailEcologyWithLevelMetadata({
        trailEcology:
          existingTrailEcology,
        levelMetadata
      });

    trailEcologyService.setSummary(
      createLevelAwareTrailEcologyDebugSummary(
        reusableTrailEcology
      )
    );

    return reusableTrailEcology;
  }

  const trailEcology =
    enrichTrailEcologyWithLevelMetadata({
      trailEcology:
        createTrailEcologyStateFromTrails(
          trails,
          {
            currentTime:
              Date.now(),

            options:
              createTrailEcologyOptionsFromPreset(
                preset
              )
          }
        ),
      levelMetadata
    });

  trailEcologyService.setSignature(
    trailEcologySignature
  );

  trailEcologyService.setSummary(
    createLevelAwareTrailEcologyDebugSummary(
      trailEcology
    )
  );

  return trailEcology;
}

/**
 * Create and store the runtime trail ecology state for one population.
 *
 * @param {object} options - Trail ecology initialisation values.
 * @returns {object} Stored trail ecology runtime state.
 */
export function installRuntimeTrailEcologyState(
  options
) {
  const trailEcologyService =
    resolveRuntimeTrailEcologyService(
      options?.runtime
    );

  trailEcologyService.selectPopulationState?.(options?.sharedPopulationState);

  return trailEcologyService.setState(
    createRuntimeTrailEcologyState(
      options
    )
  );
}

/**
 * Publish repaired geometry and current level metadata while retaining the
 * ecology records for unchanged trails. Initial rendering still uses install;
 * wall maintenance reconciles the existing runtime cache in place.
 */
export function reconcileRuntimeTrailEcologyState({runtime, preset, previousSharedPopulationState, sharedPopulationState}) {
  const rootService = resolveRuntimeTrailEcologyService(runtime);
  const scoped = getPopulationTrailEcologyService(previousSharedPopulationState, runtime);
  const service = scoped ? rootService.bindPopulationState(sharedPopulationState, previousSharedPopulationState) : rootService;
  const trails = resolveLevelFilteredTrails(sharedPopulationState);
  const levelMetadata = createTrailEcologyLevelMetadata(sharedPopulationState);
  service.setSignature(trails.length ? createLevelAwareTrailEcologySignature({
    signature: createTrailEcologySignature({runtime, preset, trails}), levelMetadata
  }) : null);
  return service.reconcileTrails({previousTrails: previousSharedPopulationState?.trails, trails, levelMetadata});
}

/**
 * Refresh the debug trail snapshot after trail ecology initialisation.
 *
 * The debug overlay still draws the same generated trail geometry, but the
 * runtime also keeps a generic ecology summary for later overlay expansion.
 *
 * @param {object} runtime - Ambient Critters runtime.
 */
export function refreshRuntimeDebugTrailSnapshot(
  runtime
) {
  const trailEcologyService =
    resolveRuntimeTrailEcologyService(
      runtime
    );

  const trailEcology =
    resolveExistingTrailEcologyState(
      runtime
    );

  setRuntimeDebugTrailSnapshot(
    runtime,
    resolveDebugTrailSnapshot({
      runtime,
      trailEcology
    })
  );

  trailEcologyService.setSummary(
    trailEcology
      ? createLevelAwareTrailEcologyDebugSummary(
          trailEcology
        )
      : null
  );
}

/**
 * Clear trail ecology state, cache metadata, and optionally debug geometry.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {object} [options={}] - Cleanup options.
 * @param {boolean} [options.clearDebugSnapshot=false]
 *   Whether to clear the debug trail geometry snapshot.
 * @returns {object|null} Stored empty ecology state or null.
 */
export function clearRuntimeTrailEcologyCache(
  runtime,
  {
    clearDebugSnapshot = false
  } = {}
) {
  if (
    !runtime ||
    typeof runtime !==
      "object"
  ) {
    return null;
  }

  clearTrailCacheMetadata(
    runtime
  );

  const trailEcology =
    resolveRuntimeTrailEcologyService(
      runtime
    ).clear();

  if (clearDebugSnapshot) {
    clearRuntimeDebugTrailSnapshot(
      runtime
    );
  }

  return trailEcology;
}



/**
 * Resolve the already level-filtered trail collection from shared population
 * state. Level filtering happens before this renderer boundary. This helper
 * deliberately refuses fallback trail generation so trail ecology cannot
 * accidentally reintroduce cross-level data.
 *
 * @param {object|null} sharedPopulationState - Shared population state.
 * @returns {object[]} Level-filtered trail collection.
 */
function resolveLevelFilteredTrails(
  sharedPopulationState
) {
  return Array.isArray(
    sharedPopulationState?.trails
  )
    ? sharedPopulationState.trails
    : [];
}

/**
 * Create plain level metadata for the trail ecology state.
 *
 * @param {object|null} sharedPopulationState - Shared population state.
 * @returns {Readonly<object>} Trail ecology level metadata.
 */
function createTrailEcologyLevelMetadata(
  sharedPopulationState
) {
  const metadata =
    sharedPopulationState?.metadata &&
    typeof sharedPopulationState.metadata ===
      "object" &&
    !Array.isArray(
      sharedPopulationState.metadata
    )
      ? sharedPopulationState.metadata
      : {};

  const populationLevel =
    normalisePopulationLevel(
      metadata.populationLevel ??
      sharedPopulationState?.populationLevel ??
      null
    );

  return Object.freeze({
    populationLevel,

    levelProvider:
      populationLevel?.provider ??
      populationLevel?.levelProvider ??
      metadata.levelProvider ??
      null,

    levelId:
      populationLevel?.levelId ??
      metadata.levelId ??
      null,

    levelLabel:
      populationLevel?.levelLabel ??
      metadata.levelLabel ??
      null,

    elevationBand:
      populationLevel?.elevationBand ??
      metadata.elevationBand ??
      null,

    levelRevision:
      metadata.levelRevision ??
      null,

    wallGeometryRevision:
      metadata.wallGeometryRevision ??
      null
  });
}

/**
 * Add level metadata to one ecology state.
 *
 * @param {object} options - Enrichment values.
 * @returns {Readonly<object>|object|null} Enriched ecology state.
 */
function enrichTrailEcologyWithLevelMetadata({
  trailEcology,
  levelMetadata
}) {
  if (
    !trailEcology ||
    typeof trailEcology !==
      "object" ||
    Array.isArray(
      trailEcology
    )
  ) {
    return trailEcology ??
      null;
  }

  const existingMetadata =
    trailEcology.metadata &&
    typeof trailEcology.metadata ===
      "object" &&
    !Array.isArray(
      trailEcology.metadata
    )
      ? trailEcology.metadata
      : {};

  return Object.freeze({
    ...trailEcology,

    metadata:
      Object.freeze({
        ...existingMetadata,
        ...levelMetadata
      }),

    populationLevel:
      levelMetadata.populationLevel,

    levelProvider:
      levelMetadata.levelProvider,

    levelId:
      levelMetadata.levelId,

    levelLabel:
      levelMetadata.levelLabel,

    elevationBand:
      levelMetadata.elevationBand,

    levelRevision:
      levelMetadata.levelRevision,

    wallGeometryRevision:
      levelMetadata.wallGeometryRevision
  });
}

/**
 * Create a cache signature that changes when level eligibility changes, even
 * if the trail geometry itself has the same count and shape.
 *
 * @param {object} options - Signature values.
 * @returns {string} Level-aware trail ecology signature.
 */
function createLevelAwareTrailEcologySignature({
  signature,
  levelMetadata
}) {
  return [
    String(
      signature ??
      "trail-ecology"
    ),
    "level",
    levelMetadata.levelProvider ??
      "base",
    levelMetadata.levelId ??
      "base",
    String(
      levelMetadata.levelRevision ??
      "none"
    ),
    "walls",
    String(
      levelMetadata.wallGeometryRevision ??
      "none"
    )
  ].join(
    ":"
  );
}

/**
 * Add level metadata to the existing trail debug summary.
 *
 * @param {object} trailEcology - Trail ecology state.
 * @returns {Readonly<object>|object|null} Debug summary.
 */
function createLevelAwareTrailEcologyDebugSummary(
  trailEcology
) {
  const summary =
    createTrailEcologyDebugSummary(
      trailEcology
    );

  if (
    !summary ||
    typeof summary !==
      "object" ||
    Array.isArray(
      summary
    )
  ) {
    return summary;
  }

  return Object.freeze({
    ...summary,

    levelProvider:
      trailEcology?.levelProvider ??
      trailEcology?.metadata?.levelProvider ??
      null,

    levelId:
      trailEcology?.levelId ??
      trailEcology?.metadata?.levelId ??
      null,

    levelLabel:
      trailEcology?.levelLabel ??
      trailEcology?.metadata?.levelLabel ??
      null,

    elevationBand:
      trailEcology?.elevationBand ??
      trailEcology?.metadata?.elevationBand ??
      null,

    levelRevision:
      trailEcology?.levelRevision ??
      trailEcology?.metadata?.levelRevision ??
      null,

    wallGeometryRevision:
      trailEcology?.wallGeometryRevision ??
      trailEcology?.metadata?.wallGeometryRevision ??
      null
  });
}

/**
 * Resolve the debug trail collection without falling back to stale unfiltered
 * trails when a filtered ecology state is available.
 *
 * @param {object} options - Runtime/ecology values.
 * @returns {object[]} Trail collection for debug rendering.
 */
function resolveDebugTrailSnapshot({
  runtime,
  trailEcology
}) {
  if (
    Array.isArray(
      trailEcology?.trails
    )
  ) {
    return trailEcology.trails;
  }

  const sharedTrails =
    runtime?.sharedPopulationState?.trails ??
    null;

  return Array.isArray(
    sharedTrails
  )
    ? sharedTrails
    : runtime?.trails;
}

/**
 * Normalise one population-level descriptor.
 *
 * @param {unknown} value - Candidate level descriptor.
 * @returns {Readonly<object>|null} Normalised descriptor or null.
 */
function normalisePopulationLevel(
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
    return null;
  }

  return Object.freeze({
    provider:
      value.provider ??
      value.levelProvider ??
      "base",

    levelProvider:
      value.levelProvider ??
      value.provider ??
      "base",

    levelId:
      value.levelId ??
      "base",

    levelLabel:
      value.levelLabel ??
      "Base Level",

    elevationBand:
      value.elevationBand ??
      Object.freeze({
        bottom:
          -Infinity,
        top:
          Infinity
      })
  });
}

/**
 * Resolve the runtime-owned trail ecology service for renderer initialisation.
 *
 * @param {object|null} [targetRuntime=null] - Runtime or runtime-like owner.
 * @returns {object} Runtime trail ecology service.
 */
function resolveRuntimeTrailEcologyService(
  targetRuntime = null
) {
  const currentRuntime =
    resolveAmbientCrittersRuntime(
      targetRuntime
    );

  const trailEcologyService =
    typeof currentRuntime?.getTrailEcologyService ===
      "function"
      ? currentRuntime.getTrailEcologyService()
      : currentRuntime?.trailEcologyService ??
        null;

  if (
    !isTrailEcologyInitialisationServiceCandidate(
      trailEcologyService
    )
  ) {
    throw new TypeError(
      "Ambient Critters | Runtime trail ecology service is not available."
    );
  }

  return trailEcologyService;
}

/**
 * Determine whether a candidate exposes the renderer initialisation service
 * surface.
 *
 * @param {unknown} candidate - Candidate service.
 * @returns {boolean} True when the candidate can initialise renderer state.
 */
function isTrailEcologyInitialisationServiceCandidate(
  candidate
) {
  return Boolean(
    candidate &&
    typeof candidate ===
      "object" &&
    typeof candidate.setState ===
      "function" &&
    typeof candidate.clear ===
      "function" &&
    typeof candidate.setSummary ===
      "function" &&
    typeof candidate.getSignature ===
      "function" &&
    typeof candidate.setSignature ===
      "function"
  );
}

/**
 * Resolve the currently stored ecology state without creating a replacement.
 *
 * Creation and mutation belong to TrailEcologyRuntimeService. This helper is
 * intentionally read-only so renderer initialisation can preserve existing
 * state only when a matching signature is already present.
 *
 * @param {object|null} runtime - Runtime owner.
 * @returns {object|null} Existing trail ecology state or null.
 */
function resolveExistingTrailEcologyState(
  runtime
) {
  return runtime?.trailEcology &&
    typeof runtime.trailEcology ===
      "object" &&
    !Array.isArray(
      runtime.trailEcology
    )
    ? runtime.trailEcology
    : null;
}

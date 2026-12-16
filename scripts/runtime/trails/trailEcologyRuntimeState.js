// scripts/runtime/trails/trailEcologyRuntimeState.js

import {
  MODULE_TITLE
} from "../../module/moduleConstants.js";

import {
  createTrailEcologyDebugSummary
} from "../../simulation/trails/trailEcology.js";

import {
  normaliseNonNegativeIntegerForRuntime,
  normaliseNullableTimestampForDiagnostics,
  normaliseOptionalIdentifier
} from "../state/runtimeStateShared.js";

// Ownership is private: serialized state and foreign watcher flags cannot
// impersonate a live runtime watcher or carry callbacks between runtimes.
const revisionWatchers = new WeakMap();
const revisionBridges = new WeakMap();

/**
 * Purpose
 *
 * This module defines the plain trail ecology runtime state shape and the
 * validation helpers used by TrailEcologyRuntimeService. The service owns
 * access to runtime.trailEcology, while this module remains a focused data
 * normalisation layer below that runtime-owned boundary.
 */

/**
 * Create empty generic trail ecology runtime state.
 *
 * @returns {object} Mutable trail ecology runtime state.
 */
export function createTrailEcologyRuntimeState() {
  return {
    revision:
      0,

    trails:
      [],

    influences:
      [],

    createdAt:
      Date.now(),

    lastUpdatedAt:
      null,

    options:
      Object.create(
        null
      )
  };
}

/**
 * Ensure the runtime has a valid generic trail ecology state.
 *
 * @param {object} currentRuntime - Runtime to update.
 * @param {Function|null} [incrementDebugRevision=null] - Debug revision hook.
 * @returns {object} Mutable trail ecology state.
 */
export function ensureTrailEcologyRuntimeState(
  currentRuntime,
  incrementDebugRevision = null
) {
  if (
    !currentRuntime ||
    typeof currentRuntime !==
      "object"
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | A valid runtime is required for trail ecology state.`
    );
  }

  if (!isOwnedMutableTrailEcologyState(currentRuntime, currentRuntime.trailEcology)) {
    currentRuntime.trailEcology =
      createMutableTrailEcologyRuntimeStateFrom(
        currentRuntime.trailEcology
      );
  }

  normaliseTrailEcologyRuntimeStateInPlace(
    currentRuntime.trailEcology
  );

  attachTrailEcologyRevisionWatcher(
    currentRuntime,
    currentRuntime.trailEcology,
    incrementDebugRevision
  );

  refreshTrailEcologyRuntimeSummary(
    currentRuntime
  );

  return currentRuntime.trailEcology;
}

/**
 * Refresh the runtime's trail ecology summary from the live ecology state.
 *
 * This is deliberately a small runtime-adjacent bridge. Generic ecology code
 * owns trail strength, lifecycle, influence, and revision mutation. Runtime
 * owns the cached summary consumed by diagnostics and the GM debug overlay.
 *
 * The helper uses its supplied runtime and does not mutate Foundry documents,
 * PIXI objects, Tokens, Scenes, Walls, Tiles, Drawings, or Regions.
 *
 * @param {object} currentRuntime - Runtime to update.
 * @param {Function|null} [incrementDebugRevision=null] - Debug revision hook.
 * @returns {object|null} Stored summary or null.
 */
export function refreshTrailEcologyRuntimeSummary(
  currentRuntime,
  incrementDebugRevision = null
) {
  if (
    !currentRuntime ||
    typeof currentRuntime !==
      "object"
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | A valid runtime is required to refresh trail ecology summary.`
    );
  }

  const trailEcology =
    currentRuntime.trailEcology &&
    typeof currentRuntime.trailEcology ===
      "object" &&
    !Array.isArray(
      currentRuntime.trailEcology
    )
      ? currentRuntime.trailEcology
      : null;

  if (!trailEcology) {
    currentRuntime.trailEcologySummary =
      null;

    callDebugRevisionHook(
      incrementDebugRevision,
      currentRuntime
    );

    return null;
  }

  normaliseTrailEcologyRuntimeStateInPlace(
    trailEcology
  );

  const summary =
    createTrailEcologyDebugSummary(
      trailEcology
    );

  const {populationLevel: _populationLevel, ...levelSummary} =
    copyTrailEcologyLevelMetadata(trailEcology) ?? {};

  currentRuntime.trailEcologySummary =
    summary &&
    typeof summary ===
      "object"
      ? {
          ...summary,
          ...levelSummary
        }
      : null;

  callDebugRevisionHook(
    incrementDebugRevision,
    currentRuntime
  );

  return currentRuntime.trailEcologySummary;
}

/**
 * Install a runtime-level property bridge for trail ecology assignment.
 *
 * Renderer.js may replace runtime.trailEcology after procedural trail
 * generation. This bridge ensures replacement states are normalised and their
 * revision property is watched for debug overlay invalidation.
 *
 * @param {object} currentRuntime - Runtime to update.
 * @param {Function|null} [incrementDebugRevision=null] - Debug revision hook.
 */
export function installRuntimeTrailEcologyRevisionBridge(
  currentRuntime,
  incrementDebugRevision = null
) {
  const existingBridge = revisionBridges.get(currentRuntime);
  if (existingBridge) {
    existingBridge.incrementDebugRevision = incrementDebugRevision;
    if (isOwnedMutableTrailEcologyState(currentRuntime, currentRuntime.trailEcology)) {
      revisionWatchers.get(currentRuntime.trailEcology).incrementDebugRevision = incrementDebugRevision;
    }
    return;
  }

  if (
    !currentRuntime ||
    typeof currentRuntime !==
      "object" ||
    currentRuntime.__ambientCrittersTrailEcologyBridgeInstalled ===
      true
  ) {
    return;
  }

  let storedTrailEcology =
    createMutableTrailEcologyRuntimeStateFrom(
      currentRuntime.trailEcology
    );

  const bridge = {incrementDebugRevision};

  Object.defineProperty(
    currentRuntime,
    "trailEcology",
    {
      configurable:
        true,

      enumerable:
        true,

      get() {
        return storedTrailEcology;
      },

      set(value) {
        storedTrailEcology =
          createMutableTrailEcologyRuntimeStateFrom(
            value
          );

        normaliseTrailEcologyRuntimeStateInPlace(
          storedTrailEcology
        );

        attachTrailEcologyRevisionWatcher(
          currentRuntime,
          storedTrailEcology,
          bridge.incrementDebugRevision
        );

        refreshTrailEcologyRuntimeSummary(
          currentRuntime
        );

        callDebugRevisionHook(
          bridge.incrementDebugRevision,
          currentRuntime
        );
      }
    }
  );

  Object.defineProperty(
    currentRuntime,
    "__ambientCrittersTrailEcologyBridgeInstalled",
    {
      configurable:
        true,

      enumerable:
        false,

      value:
        true,

      writable:
        true
    }
  );

  revisionBridges.set(currentRuntime, bridge);

  currentRuntime.trailEcology =
    storedTrailEcology;
}

/**
 * Replace the runtime's generic trail ecology state.
 *
 * @param {object} currentRuntime - Runtime to update.
 * @param {object|null} trailEcologyState - New trail ecology state.
 * @param {Function|null} [incrementDebugRevision=null] - Debug revision hook.
 * @returns {object} Stored trail ecology state.
 */
export function setTrailEcologyStateForRuntime(
  currentRuntime,
  trailEcologyState,
  incrementDebugRevision = null
) {
  currentRuntime.trailEcology =
    trailEcologyState;

  ensureTrailEcologyRuntimeState(
    currentRuntime,
    incrementDebugRevision
  );

  return currentRuntime.trailEcology;
}

/**
 * Clear the generic trail ecology runtime state.
 *
 * @param {object} currentRuntime - Runtime to update.
 * @returns {object} Empty trail ecology state.
 */
export function clearTrailEcologyStateForRuntime(
  currentRuntime
) {
  currentRuntime.trailEcology =
    createTrailEcologyRuntimeState();

  currentRuntime.trailEcologySummary =
    null;

  currentRuntime.trailEcologySignature =
    null;

  return currentRuntime.trailEcology;
}

/**
 * Increment the generic trail ecology revision.
 *
 * @param {object} currentRuntime - Runtime to update.
 * @param {Function|null} [incrementDebugRevision=null] - Debug revision hook.
 * @returns {number} New trail ecology revision.
 */
export function incrementTrailEcologyRevisionForRuntime(
  currentRuntime,
  incrementDebugRevision = null
) {
  const trailEcology =
    ensureTrailEcologyRuntimeState(
      currentRuntime,
      incrementDebugRevision
    );

  trailEcology.revision =
    normaliseNonNegativeIntegerForRuntime(
      trailEcology.revision
    ) +
    1;

  return trailEcology.revision;
}

/**
 * Store a generic trail ecology debug summary on runtime.
 *
 * @param {object} currentRuntime - Runtime to update.
 * @param {object|null} summary - Plain summary object or null.
 * @returns {object|null} Stored summary.
 */
export function setTrailEcologySummaryForRuntime(
  currentRuntime,
  summary
) {
  currentRuntime.trailEcologySummary =
    summary &&
    typeof summary ===
      "object" &&
    !Array.isArray(
      summary
    )
      ? {
          ...summary
        }
      : null;

  return currentRuntime.trailEcologySummary;
}

/**
 * Create plain trail ecology diagnostics for runtime reporting.
 *
 * @param {object} currentRuntime - Runtime to summarise.
 * @returns {object} Plain trail ecology diagnostics.
 */
export function createTrailEcologyRuntimeDiagnostics(
  currentRuntime
) {
  const trailEcology =
    currentRuntime?.trailEcology &&
    typeof currentRuntime.trailEcology ===
      "object"
      ? currentRuntime.trailEcology
      : createTrailEcologyRuntimeState();

  const trails =
    Array.isArray(
      trailEcology.trails
    )
      ? trailEcology.trails
      : [];

  const influences =
    Array.isArray(
      trailEcology.influences
    )
      ? trailEcology.influences
      : [];

  return {
    revision:
      normaliseNonNegativeIntegerForRuntime(
        trailEcology.revision
      ),

    trailCount:
      trails.length,

    influenceCount:
      influences.length,

    lastUpdatedAt:
      normaliseNullableTimestampForDiagnostics(
        trailEcology.lastUpdatedAt
      ),

    summary:
      currentRuntime?.trailEcologySummary &&
      typeof currentRuntime.trailEcologySummary ===
        "object"
        ? {
            ...currentRuntime.trailEcologySummary
          }
        : null,

    signature:
      normaliseOptionalIdentifier(
        currentRuntime?.trailEcologySignature
      )
  };
}

/**
 * Create a mutable runtime-owned trail ecology state from any candidate value.
 *
 * Procedural trail generation and diagnostics code may hand runtime a frozen,
 * sealed, or revision-watched object. Runtime owns the live trail ecology
 * reference, so assignment through the runtime bridge must always store a fresh
 * mutable object before normalisation and revision watching are applied. Reads
 * retain an already owned mutable state so populations keep its live arrays.
 *
 * @param {object|null} candidate - Candidate trail ecology state.
 * @returns {object} Mutable trail ecology runtime state.
 */
function createMutableTrailEcologyRuntimeStateFrom(
  candidate
) {
  const trailEcology =
    createTrailEcologyRuntimeState();

  if (
    !candidate ||
    typeof candidate !==
      "object" ||
    Array.isArray(
      candidate
    )
  ) {
    return trailEcology;
  }

  trailEcology.revision =
    normaliseNonNegativeIntegerForRuntime(
      candidate.revision
    );

  trailEcology.trails =
    Array.isArray(
      candidate.trails
    )
      ? [
          ...candidate.trails
        ]
      : [];

  trailEcology.influences =
    Array.isArray(
      candidate.influences
    )
      ? [
          ...candidate.influences
        ]
      : [];

  trailEcology.createdAt =
    candidate.createdAt;

  trailEcology.lastUpdatedAt =
    candidate.lastUpdatedAt ??
    null;

  trailEcology.options =
    cloneTrailEcologyOptions(
      candidate.options
    );

  const levelMetadata = copyTrailEcologyLevelMetadata(candidate);
  if (levelMetadata) {
    Object.assign(trailEcology, levelMetadata, {metadata: levelMetadata});
  }

  normaliseTrailEcologyRuntimeStateInPlace(
    trailEcology
  );

  return trailEcology;
}

/**
 * Preserve renderer-owned level diagnostics across runtime copies and summary
 * refreshes. Only known plain fields cross this boundary; documents and other
 * population metadata remain with their owner. Unannotated state keeps its
 * historical shape. Nested snapshots are independent of caller-owned objects.
 */
export function copyTrailEcologyLevelMetadata(candidate) {
  const metadata = candidate?.metadata && typeof candidate.metadata === 'object' && !Array.isArray(candidate.metadata)
    ? candidate.metadata : null;
  const keys = ['populationLevel', 'levelProvider', 'levelId', 'levelLabel', 'elevationBand', 'levelRevision', 'wallGeometryRevision'];
  if (!keys.some(key => Object.hasOwn(candidate, key) || (metadata && Object.hasOwn(metadata, key)))) return null;
  const read = key => candidate[key] ?? metadata?.[key] ?? null;
  const populationLevel = copyTrailPopulationLevel(read('populationLevel'));
  return Object.freeze({
    populationLevel,
    levelProvider: copyTrailMetadataScalar(read('levelProvider') ?? populationLevel?.provider),
    levelId: copyTrailMetadataScalar(read('levelId') ?? populationLevel?.levelId),
    levelLabel: copyTrailMetadataScalar(read('levelLabel') ?? populationLevel?.levelLabel),
    elevationBand: copyTrailElevationBand(read('elevationBand') ?? populationLevel?.elevationBand),
    levelRevision: copyTrailMetadataScalar(read('levelRevision')),
    wallGeometryRevision: copyTrailMetadataScalar(read('wallGeometryRevision'))
  });
}

/** Copy only the plain fields used by the renderer's population-level contract. */
function copyTrailPopulationLevel(candidate) {
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) return null;
  return Object.freeze({
    provider: copyTrailMetadataScalar(candidate.provider ?? candidate.levelProvider),
    levelProvider: copyTrailMetadataScalar(candidate.levelProvider ?? candidate.provider),
    levelId: copyTrailMetadataScalar(candidate.levelId),
    levelLabel: copyTrailMetadataScalar(candidate.levelLabel),
    elevationBand: copyTrailElevationBand(candidate.elevationBand)
  });
}

/** Preserve finite and unbounded bands without retaining the source object. */
function copyTrailElevationBand(candidate) {
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) return null;
  return Object.freeze({
    bottom: typeof candidate.bottom === 'number' && !Number.isNaN(candidate.bottom) ? candidate.bottom : null,
    top: typeof candidate.top === 'number' && !Number.isNaN(candidate.top) ? candidate.top : null
  });
}

/** Keep diagnostic values verbatim when they are plain scalar data. */
function copyTrailMetadataScalar(candidate) {
  return ['string', 'number', 'boolean'].includes(typeof candidate) ? candidate : null;
}

/**
 * Clone trail ecology options onto a mutable null-prototype object.
 *
 * @param {object|null} options - Candidate options object.
 * @returns {object} Mutable options object.
 */
function cloneTrailEcologyOptions(
  options
) {
  const clonedOptions =
    Object.create(
      null
    );

  if (
    !options ||
    typeof options !==
      "object" ||
    Array.isArray(
      options
    )
  ) {
    return clonedOptions;
  }

  for (
    const [
      key,
      value
    ] of Object.entries(
      options
    )
  ) {
    clonedOptions[key] =
      value;
  }

  return clonedOptions;
}

/**
 * Normalise a trail ecology state in place.
 *
 * @param {object} trailEcology - Candidate trail ecology state.
 */
function normaliseTrailEcologyRuntimeStateInPlace(
  trailEcology
) {
  trailEcology.revision =
    normaliseNonNegativeIntegerForRuntime(
      trailEcology.revision
    );

  if (
    !Array.isArray(
      trailEcology.trails
    )
  ) {
    trailEcology.trails =
      [];
  }

  if (
    !Array.isArray(
      trailEcology.influences
    )
  ) {
    trailEcology.influences =
      [];
  }

  if (
    !Number.isFinite(
      Number(
        trailEcology.createdAt
      )
    )
  ) {
    trailEcology.createdAt =
      Date.now();
  }

  if (
    trailEcology.lastUpdatedAt !==
      null &&
    trailEcology.lastUpdatedAt !==
      undefined &&
    !Number.isFinite(
      Number(
        trailEcology.lastUpdatedAt
      )
    )
  ) {
    trailEcology.lastUpdatedAt =
      null;
  }

  if (
    !trailEcology.options ||
    typeof trailEcology.options !==
      "object" ||
    Array.isArray(
      trailEcology.options
    )
  ) {
    trailEcology.options =
      Object.create(
        null
      );
  }
}

/**
 * Attach a revision watcher to one trail ecology state.
 *
 * trailEcology.js increments state.revision when trail lifecycle or influence
 * state changes. Watching that property here lets runtime bump the GM debug
 * overlay revision through the callback installed by TrailEcologyRuntimeService.
 *
 * The watcher also refreshes runtime.trailEcologySummary immediately, so a
 * squash disturbance, resource change, or future ecology event is visible to
 * runtime diagnostics and the debug overlay without waiting for the 1 Hz
 * ecology maintenance tick.
 *
 * @param {object} currentRuntime - Runtime that owns the state.
 * @param {object} trailEcology - Trail ecology state.
 * @param {Function|null} [incrementDebugRevision=null] - Debug revision hook.
 */
function attachTrailEcologyRevisionWatcher(
  currentRuntime,
  trailEcology,
  incrementDebugRevision = null
) {
  if (
    !trailEcology ||
    typeof trailEcology !==
      "object" ||
    Array.isArray(
      trailEcology
    )
  ) {
    return;
  }

  if (isOwnedMutableTrailEcologyState(currentRuntime, trailEcology)) {
    revisionWatchers.get(trailEcology).incrementDebugRevision = incrementDebugRevision;
    return;
  }

  let revision =
    normaliseNonNegativeIntegerForRuntime(
      trailEcology.revision
    );

  const watcher = {
    runtime: currentRuntime,
    incrementDebugRevision,
    descriptor: {
      configurable:
        true,

      enumerable:
        true,

      get() {
        return revision;
      },

      set(value) {
        const nextRevision =
          normaliseNonNegativeIntegerForRuntime(
            value
          );

        if (
          nextRevision ===
          revision
        ) {
          return;
        }

        revision =
          nextRevision;

        // A retired population may still hold its old state. Its mutations
        // must not refresh or invalidate the replacement runtime state.
        if (currentRuntime.trailEcology !== trailEcology) {
          return;
        }

        refreshTrailEcologyRuntimeSummary(
          currentRuntime
        );

        callDebugRevisionHook(
          watcher.incrementDebugRevision,
          currentRuntime
        );
      }
    }
  };

  Object.defineProperty(
    trailEcology,
    "revision",
    watcher.descriptor
  );

  Object.defineProperty(
    trailEcology,
    "__ambientCrittersRevisionWatched",
    {
      configurable:
        true,

      enumerable:
        false,

      value:
        true,

      writable:
        true
    }
  );

  revisionWatchers.set(trailEcology, watcher);
}

/** Keep only an ordinary, writable state still watched by its runtime owner. */
function isOwnedMutableTrailEcologyState(currentRuntime, trailEcology) {
  const watcher = revisionWatchers.get(trailEcology);
  if (!watcher || watcher.runtime !== currentRuntime ||
    Object.getPrototypeOf(trailEcology) !== Object.prototype || !Object.isExtensible(trailEcology)) {
    return false;
  }
  const revision = Object.getOwnPropertyDescriptor(trailEcology, 'revision');
  return revision?.get === watcher.descriptor.get && revision?.set === watcher.descriptor.set &&
    revision.configurable === true && revision.enumerable === true &&
    ['trails', 'influences', 'createdAt', 'lastUpdatedAt', 'options'].every(key => {
      const descriptor = Object.getOwnPropertyDescriptor(trailEcology, key);
      return descriptor?.writable === true && descriptor.enumerable === true;
    }) && ['trails', 'influences', 'options'].every(key => {
      const value = trailEcology[key];
      if (!value || typeof value !== 'object') return true; // Normalization repairs invalid fields.
      return Object.isExtensible(value) &&
        Object.values(Object.getOwnPropertyDescriptors(value)).every(descriptor => descriptor.writable === true);
    });
}

/**
 * Safely call the debug revision hook.
 *
 * @param {Function|null} incrementDebugRevision - Debug revision hook.
 * @param {object} currentRuntime - Runtime to update.
 */
function callDebugRevisionHook(
  incrementDebugRevision,
  currentRuntime
) {
  if (
    typeof incrementDebugRevision !==
      "function"
  ) {
    return;
  }

  incrementDebugRevision(
    currentRuntime
  );
}

// scripts/runtime/runtimeRegistry.js

/**
 * Purpose
 *
 * This module owns the module-local runtime singleton reference and the
 * bootstrap path that creates that singleton.
 *
 * The singleton stored here is always an AmbientCrittersRuntime owner instance,
 * not the raw state object created by runtimeInitialState.js. Runtime-owned
 * services configure their own low-level provider bridges through the runtime
 * owner, keeping this registry focused on singleton ownership.
 */

import {
  MODULE_TITLE
} from "../module/moduleConstants.js";

import {
  incrementRuntimeDebugRevision
} from "./debug/debugOverlayRuntimeApi.js";

import {
  createAmbientCrittersRuntimeState
} from "./state/runtimeInitialState.js";

import {
  AmbientCrittersRuntime
} from "./AmbientCrittersRuntime.js";

let runtimeReference =
  null;

/**
 * Create and return the Ambient Critters runtime singleton.
 *
 * This is the ordinary module bootstrap path. Repeated calls return the
 * existing runtime owner instead of creating duplicate texture caches, ticker
 * callbacks, populations, lifecycle state, or service wrappers.
 *
 * @returns {object} Shared Ambient Critters runtime owner.
 */
export function initialiseRuntime() {
  const existingRuntime =
    getAmbientCrittersRuntime();

  if (existingRuntime) {
    return existingRuntime;
  }

  const currentRuntime =
    setAmbientCrittersRuntime(
      new AmbientCrittersRuntime({
        initialState:
          createAmbientCrittersRuntimeState()
      })
    );

  installRuntimeRevisionBridges(
    currentRuntime
  );

  return currentRuntime;
}

/**
 * Store the active Ambient Critters runtime singleton.
 *
 * Passing null clears the registry. Invalid values are treated as null so bad
 * bootstrap state cannot leave an arbitrary primitive in the runtime registry.
 *
 * @param {object|null} runtime - Runtime owner or null.
 * @returns {object|null} Stored runtime owner reference.
 */
export function setAmbientCrittersRuntime(
  runtime
) {
  runtimeReference =
    isAmbientCrittersRuntimeOwner(
      runtime
    )
      ? runtime
      : null;

  return runtimeReference;
}

/**
 * Return the current Ambient Critters runtime singleton.
 *
 * @returns {object|null} Runtime owner or null.
 */
export function getAmbientCrittersRuntime() {
  return runtimeReference;
}

/**
 * Return the current runtime or throw a clear development error.
 *
 * @returns {object} Initialised runtime owner.
 */
export function requireAmbientCrittersRuntime() {
  const runtime =
    getAmbientCrittersRuntime();

  if (runtime) {
    return runtime;
  }

  throw new Error(
    `${MODULE_TITLE} | Runtime has not been initialised.`
  );
}

/**
 * Resolve an explicit runtime argument or fall back to the singleton.
 *
 * @param {object|null} targetRuntime - Candidate runtime.
 * @returns {object} Runtime owner object.
 */
export function resolveAmbientCrittersRuntime(
  targetRuntime = null
) {
  if (
    isAmbientCrittersRuntimeOwner(
      targetRuntime
    )
  ) {
    return targetRuntime;
  }

  return requireAmbientCrittersRuntime();
}

/**
 * Install runtime bridges that require both the final singleton and runtime
 * API callbacks.
 *
 * The registry deliberately delegates bridge details to the runtime owner. This
 * keeps runtimeRegistry.js away from low-level trailEcologyRuntimeState.js internals
 * while preserving the existing debug-overlay revision behaviour.
 *
 * @param {object|null} runtime - Runtime owner.
 */
function installRuntimeRevisionBridges(
  runtime
) {
  if (
    !runtime ||
    typeof runtime.installRevisionBridges !==
      "function"
  ) {
    return;
  }

  runtime.installRevisionBridges({
    incrementDebugRevision:
      incrementRuntimeDebugRevision
  });
}

/**
 * Determine whether a value already exposes the runtime-owner surface.
 *
 * The type marker is preferred, while the method checks keep this tolerant of
 * hot-reload or cache-boundary cases where instanceof may be unreliable.
 *
 * @param {unknown} runtime - Candidate runtime.
 * @returns {boolean} True when runtime is already the owner.
 */
function isAmbientCrittersRuntimeOwner(
  runtime
) {
  if (
    runtime instanceof
      AmbientCrittersRuntime
  ) {
    return true;
  }

  return Boolean(
    runtime &&
    typeof runtime ===
      "object" &&
    runtime.runtimeOwnerType ===
      "AmbientCrittersRuntime" &&
    typeof runtime.advanceGeneration ===
      "function" &&
    typeof runtime.isGenerationCurrent ===
      "function" &&
    typeof runtime.getSquashingStateService ===
      "function"
  );
}


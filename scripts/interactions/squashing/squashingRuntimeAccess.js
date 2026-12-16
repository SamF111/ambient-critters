// scripts/interactions/squashing/squashingRuntimeAccess.js

import {
  getAmbientCrittersRuntime
} from "../../runtime/runtimeRegistry.js";

/**
 * Return the class-shaped runtime owner.
 *
 * runtimeRegistry.js supplies the owner and SquashingRuntimeStateService
 * supplies local and authoritative state. The interaction loop owns contact
 * detection; the composed service owns the state mutations it requests.
 *
 * @returns {object|null} Runtime owner or null.
 */
export function getRuntime() {
  return getAmbientCrittersRuntime();
}

/**
 * Resolve the runtime-owned squashing state service.
 *
 * @param {object|null} [runtime=null] - Optional already-resolved runtime.
 * @returns {object|null} Squashing state service or null.
 */
export function getSquashingStateService(
  runtime = null
) {
  const runtimeOwner =
    runtime ??
    getRuntime();

  const service =
    typeof runtimeOwner?.getSquashingStateService ===
      "function"
      ? runtimeOwner.getSquashingStateService()
      : null;

  return service &&
    typeof service ===
      "object"
    ? service
    : null;
}

/** @param {string} contactKey - Contact key. @returns {string|null} Stored key. */
export function addActiveCritterContact(
  contactKey
) {
  return getSquashingStateService()
    ?.addActiveCritterContact?.(
      contactKey
    ) ??
    null;
}

/** @param {string} sceneId - Scene identifier. */
export function clearActiveCritterContactsForScene(
  sceneId
) {
  getSquashingStateService()
    ?.clearActiveCritterContactsForScene?.(
      sceneId
    );
}

/** Clear every active critter contact. */
export function clearAllActiveCritterContacts() {
  getSquashingStateService()
    ?.clearAllActiveCritterContacts?.();
}

/**
 * @param {string} sceneId - Scene identifier.
 * @param {string} critterId - Critter identifier.
 * @returns {string|null} Respawn seed or null.
 */
export function getLocalCritterRespawnSeed(
  sceneId,
  critterId
) {
  return getSquashingStateService()
    ?.getLocalCritterRespawnSeed?.(
      sceneId,
      critterId
    ) ??
    null;
}

/**
 * @param {string} sceneId - Scene identifier.
 * @param {string} critterId - Critter identifier.
 * @returns {object|null} Death record or null.
 */
export function getLocalCritterDeathRecord(
  sceneId,
  critterId
) {
  return getSquashingStateService()
    ?.getLocalCritterDeathRecord?.(
      sceneId,
      critterId
    ) ??
    null;
}

/**
 * @param {string} sceneId - Scene identifier.
 * @param {string} critterId - Critter identifier.
 * @returns {number} Lifecycle number.
 */
export function getLocalCritterLifecycle(
  sceneId,
  critterId
) {
  return getSquashingStateService()
    ?.getLocalCritterLifecycle?.(
      sceneId,
      critterId
    ) ??
    0;
}

/**
 * @param {string} sceneId - Scene identifier.
 * @param {string} critterId - Critter identifier.
 * @returns {object|null} Progress record or null.
 */
export function getLocalCritterSquishProgressRecord(
  sceneId,
  critterId
) {
  return getSquashingStateService()
    ?.getLocalCritterSquishProgressRecord?.(
      sceneId,
      critterId
    ) ??
    null;
}

/** @param {string} contactKey - Contact key. @returns {boolean} True when active. */
export function hasActiveCritterContact(
  contactKey
) {
  return getSquashingStateService()
    ?.hasActiveCritterContact?.(
      contactKey
    ) === true;
}

/**
 * @param {string} sceneId - Scene identifier.
 * @param {string} critterId - Critter identifier.
 * @returns {boolean} True when dead.
 */
export function isLocalCritterLifecycleDead(
  sceneId,
  critterId
) {
  return getSquashingStateService()
    ?.isLocalCritterLifecycleDead?.(
      sceneId,
      critterId
    ) === true;
}

/** @param {string} contactKey - Contact key. @returns {boolean} True when removed. */
export function removeActiveCritterContact(
  contactKey
) {
  return getSquashingStateService()
    ?.removeActiveCritterContact?.(
      contactKey
    ) === true;
}

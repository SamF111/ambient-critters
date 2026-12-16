import {
  MODULE_ID
} from "../../module/moduleConstants.js";

const DYNAMIC_WEBS_MODULE_ID =
  "dynamic-webs";

const DYNAMIC_WEBS_UNREADY_RETRY_MS =
  1000;

let cachedModuleRecord =
  null;

let cachedApi =
  null;

let cachedReady =
  false;

let nextUnreadyRetryAt =
  0;

/**
 * Resolve the optional Dynamic Webs capture/interaction API without importing
 * module internals.
 *
 * @returns {Readonly<object>|null} Ready public API or null.
 */
export function resolveDynamicWebsApi() {
  const api =
    resolveReadyDynamicWebsApi();

  return hasRequiredDynamicWebsApi(
    api
  )
    ? api
    : null;
}

/**
 * Resolve the optional read-only Dynamic Webs spatial API.
 *
 * Spatial web preference is deliberately independent from capture support so a
 * future compatible API can expose one capability without forcing Ambient
 * Critters to import Dynamic Webs internals or disable its other integrations.
 *
 * @returns {Readonly<object>|null} Ready spatial API or null.
 */
export function resolveDynamicWebsSpatialApi() {
  const api =
    resolveReadyDynamicWebsApi();

  return hasDynamicWebsSpatialApi(
    api
  )
    ? api
    : null;
}

/** Determine whether a candidate provides capture and movement integration. */
export function hasRequiredDynamicWebsApi(
  api
) {
  return Boolean(
    api &&
    typeof api ===
      "object" &&
    typeof api.getState ===
      "function" &&
    typeof api.interactions?.queryMovement ===
      "function" &&
    typeof api.captures?.show ===
      "function" &&
    typeof api.captures?.getState ===
      "function" &&
    typeof api.captures?.remove ===
      "function" &&
    typeof api.captures?.clearByEntity ===
      "function"
  );
}

/** Determine whether a candidate provides the read-only web queries used by spiders. */
export function hasDynamicWebsSpatialApi(
  api
) {
  return Boolean(
    api &&
    typeof api ===
      "object" &&
    typeof api.getState ===
      "function" &&
    (
      typeof api.findPerches ===
        "function" ||
      typeof api.queryNearby ===
        "function"
    )
  );
}

/**
 * Invalidate the cached Dynamic Webs readiness result.
 *
 * Passing an API reference prevents an old failing service from invalidating a
 * newer replacement API installed during a module lifecycle transition.
 *
 * @param {object|null} [api=null] - API reference that failed.
 */
export function invalidateDynamicWebsApiCache(
  api = null
) {
  if (
    api &&
    cachedApi &&
    api !==
      cachedApi
  ) {
    return false;
  }

  cachedModuleRecord =
    null;

  cachedApi =
    null;

  cachedReady =
    false;

  nextUnreadyRetryAt =
    0;

  return true;
}

/**
 * Create the stable entity metadata supplied to Dynamic Webs.
 *
 * @param {object} critter - Runtime critter state.
 * @returns {Readonly<object>} Public entity metadata.
 */
export function createDynamicWebsCritterEntity(
  critter
) {
  return Object.freeze({
    sourceModuleId:
      MODULE_ID,

    entityType:
      "critter",

    entityId:
      String(
        critter?.id ??
        ""
      ).trim()
  });
}

function resolveReadyDynamicWebsApi() {
  const moduleRecord =
    globalThis.game
      ?.modules
      ?.get?.(
        DYNAMIC_WEBS_MODULE_ID
      ) ??
      null;

  if (
    moduleRecord &&
    moduleRecord.active ===
      false
  ) {
    invalidateDynamicWebsApiCache();

    return null;
  }

  const api =
    moduleRecord?.api ??
    globalThis.dynamicWebs?.api ??
    null;

  if (
    !api ||
    typeof api !==
      "object" ||
    typeof api.getState !==
      "function"
  ) {
    invalidateDynamicWebsApiCache();

    return null;
  }

  const currentTime =
    Date.now();

  const cacheMatches =
    cachedApi ===
      api &&
    cachedModuleRecord ===
      moduleRecord;

  /*
   * A successfully validated public API remains valid until its object or
   * owning module record changes, or an integration operation explicitly
   * invalidates it. Re-reading getState() on a timer previously introduced a
   * recurring main-thread hitch even though the API reference was unchanged.
   */
  if (
    cacheMatches &&
    cachedReady
  ) {
    return api;
  }

  /*
   * An unavailable or not-yet-ready API is retried slowly so Ambient Critters
   * can recover when Dynamic Webs finishes initialising after this module.
   */
  if (
    cacheMatches &&
    currentTime <
      nextUnreadyRetryAt
  ) {
    return null;
  }

  let ready;

  try {
    ready =
      api.getState()?.ready ===
        true;
  } catch (_error) {
    ready =
      false;
  }

  cachedModuleRecord =
    moduleRecord;

  cachedApi =
    api;

  cachedReady =
    ready;

  nextUnreadyRetryAt =
    ready
      ? 0
      : currentTime +
        DYNAMIC_WEBS_UNREADY_RETRY_MS;

  return ready
    ? api
    : null;
}

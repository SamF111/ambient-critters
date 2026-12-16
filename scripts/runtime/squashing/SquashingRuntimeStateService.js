// scripts/runtime/squashing/SquashingRuntimeStateService.js

import {
  MODULE_TITLE
} from "../../module/moduleConstants.js";

import {
  isPlainObjectCandidate
} from "../runtimeReferences.js";

import {
  addActiveCritterContact,
  addPendingSquashRequest,
  applyLocalSquashingSceneSnapshot,
  clearActiveCritterContactsForScene,
  clearAllActiveCritterContacts,
  clearAllPendingSquashRequests,
  clearPendingSquashRequestsForScene,
  clearSquashingRuntimeStateForRuntime,
  consumePendingSquashRequest,
  configureSquashingRuntimeProvider,
  createSquashingRuntimeState,
  createSquashingSceneSnapshot,
  getAuthoritativeCritterDeathRecord,
  getAuthoritativeCritterLifecycle,
  getAuthoritativeCritterSquishProgressRecord,
  getAuthoritativeSquashedCritterIds,
  getAuthoritativeSquashingSceneState,
  getAuthoritativeSquashingStatistics,
  getCritterLifecycle,
  getCritterRespawnSeed,
  getLocalCritterDeathRecord,
  getLocalCritterLifecycle,
  getLocalCritterSquishProgressRecord,
  getLocalSquashedCritterIds,
  getLocalSquashingSceneState,
  getOrCreateAuthoritativeSquashingSceneState,
  getOrCreateLocalSquashingSceneState,
  getPendingSquashRequest,
  hasActiveCritterContact,
  hasProcessedAuthoritativeSquashRequest,
  incrementAuthoritativeSquashingRevision,
  isCritterLifecycleDead,
  markAuthoritativeSquashRequestProcessed,
  markLocalSquashingSceneSynchronised,
  removeActiveCritterContact,
  removeAuthoritativeCritterDeathRecord,
  removeAuthoritativeCritterSquishProgressRecord,
  removeLocalCritterDeathRecord,
  removeLocalCritterSquishProgressRecord,
  setAuthoritativeCritterDeathRecord,
  setAuthoritativeCritterSquishProgressRecord,
  setCritterLifecycle,
  setCritterRespawnSeed,
  setLocalCritterDeathRecord,
  setLocalCritterSquishProgressRecord,
  takeNextSquashRequestSequence
} from "./squashingRuntimeState.js";

/**
 * Object-oriented owner for runtime squashing, lifecycle, durability,
 * request, respawn-seed, death-record, and contact-latch state.
 *
 * This service delegates Map and Set mutation to squashingRuntimeState.js.
 * Interaction, socket, API, lifecycle, and respawn code access that state
 * through this runtime-owned service.
 *
 * runtime.squashing holds the mutable store; runtime.squashingStateService
 * holds this service. The provider callback selects the service's runtime
 * before low-level operations so separate runtime owners use their own store.
 */
export class SquashingRuntimeStateService {
  /**
   * @param {object} options - Service construction values.
   * @param {object} options.runtime - AmbientCrittersRuntime instance.
   */
  constructor({
    runtime
  } = {}) {
    if (
      !runtime ||
      typeof runtime !==
        "object"
    ) {
      throw new TypeError(
        `${MODULE_TITLE} | SquashingRuntimeStateService requires a runtime owner.`
      );
    }

    this.runtime =
      runtime;

    this.serviceType =
      "SquashingRuntimeStateService";

    this.configureRuntimeProvider();

    this.ensureState();
  }

  /**
   * Point the low-level squashingRuntimeState.js helpers at this service's runtime.
   *
   * Low-level helpers resolve their runtime through the shared
   * provider bridge. Refreshing the bridge before service-backed operations
   * keeps this object safe even when tests or hot-reload code create more than
   * one runtime-like owner during the same browser session.
   */
  configureRuntimeProvider() {
    const currentRuntime =
      this.runtime;

    configureSquashingRuntimeProvider(
      () => currentRuntime
    );
  }

  /**
   * Return the raw runtime squashing state, creating it when absent.
   *
   * @returns {object} Raw squashing runtime state.
   */
  getState() {
    return this.ensureState();
  }

  /**
   * Ensure the runtime has the raw squashing state shape expected by the
   * low-level squashingRuntimeState.js helpers.
   *
   * @returns {object} Raw squashing runtime state.
   */
  ensureState() {
    if (
      !isPlainObjectCandidate(
        this.runtime.squashing
      ) ||
      !isPlainObjectCandidate(
        this.runtime.squashing.local
      ) ||
      !isPlainObjectCandidate(
        this.runtime.squashing.authoritative
      )
    ) {
      this.runtime.squashing =
        createSquashingRuntimeState();
    }

    return this.runtime.squashing;
  }

  /**
   * Replace all squashing/lifecycle/durability runtime state with an empty
   * state object.
   *
   * @returns {object} New raw squashing runtime state.
   */
  resetState() {
    return clearSquashingRuntimeStateForRuntime(
      this.runtime
    );
  }

  /**
   * Clear every local and authoritative squashing-runtime state bucket.
   *
   * This name is intentionally reset-facing. It lets socket/reset.js request a
   * full squashing-state wipe without importing the low-level runtime facade or
   * knowing which Maps, Sets, lifecycles, death records, progress records,
   * request latches, and respawn seeds are involved.
   *
   * @returns {object} New raw squashing runtime state.
   */
  clearAllSquashingRuntimeState() {
    return this.resetState();
  }

  /**
   * Return authoritative Scene-state entries for respawn scanning.
   *
   * The service hides the raw authoritative state bucket shape from respawn
   * scanning. Runtime construction and state helpers use the sceneStates Map.
   *
   * @returns {Array<[string, object]>} Authoritative Scene-state entries.
   */
  getAuthoritativeSceneStateEntries() {
    const sceneStates =
      this.getAuthoritativeSceneStateMap();

    if (!(sceneStates instanceof Map)) {
      return [];
    }

    return Array.from(
      sceneStates.entries()
    );
  }

  /**
   * Return the authoritative Scene-state Map used by low-level state helpers.
   *
   * @returns {Map<string, object>|null} Authoritative Scene-state Map.
   */
  getAuthoritativeSceneStateMap() {
    const state =
      this.ensureState();

    const authoritativeState =
      state.authoritative;

    if (
      authoritativeState?.sceneStates instanceof
        Map
    ) {
      return authoritativeState
        .sceneStates;
    }

    return null;
  }

  /**
   * Remove a stale authoritative death lifecycle during respawn scanning.
   *
   * This removes only records belonging to the supplied lifecycle, then bumps
   * the authoritative Scene revision. Respawn scanning owns the decision that a
   * death is stale; this service owns the actual state mutation.
   *
   * @param {object} options - Stale death values.
   * @param {string} options.sceneId - Scene identifier.
   * @param {string} options.critterId - Stable critter identifier.
   * @param {number} options.lifecycle - Lifecycle being removed.
   * @param {number|null} [options.updatedAt=null] - Update timestamp.
   * @returns {Readonly<object>} Stale removal summary.
   */
  removeStaleAuthoritativeDeathForRespawn({
    sceneId,
    critterId,
    lifecycle,
    updatedAt = null
  } = {}) {
    return this.withState(() => {
      const removedDeathRecord =
        removeAuthoritativeCritterDeathRecord(
          sceneId,
          critterId,
          lifecycle
        );

      const removedProgressRecord =
        removeAuthoritativeCritterSquishProgressRecord(
          sceneId,
          critterId,
          lifecycle
        );

      const revision =
        incrementAuthoritativeSquashingRevision(
          sceneId,
          updatedAt
        );

      return Object.freeze({
        removedDeathRecord,
        removedProgressRecord,
        revision
      });
    });
  }

  /**
   * Commit one authoritative respawn transition.
   *
   * The caller decides that an expired death should respawn and builds the
   * respawn record. This service performs the authoritative state mutation:
   * remove the old death, remove old-lifecycle durability progress, store the
   * new lifecycle, store the respawn seed, increment the Scene revision, and
   * return the socket confirmation payload.
   *
   * @param {object} options - Commit values.
   * @param {object} options.respawnRecord - Normalised respawn record.
   * @param {number|null} [options.updatedAt=null] - Update timestamp.
   * @returns {Readonly<object>} Respawn confirmation payload.
   */
  commitAuthoritativeRespawn({
    respawnRecord,
    updatedAt = null
  } = {}) {
    return this.withState(() => {
      if (
        !respawnRecord ||
        typeof respawnRecord !==
          "object"
      ) {
        throw new TypeError(
          `${MODULE_TITLE} | Respawn record is required for authoritative respawn commit.`
        );
      }

      const sceneId =
        respawnRecord.sceneId;

      const critterId =
        respawnRecord.critterId;

      const previousLifecycle =
        respawnRecord.previousLifecycle;

      removeAuthoritativeCritterDeathRecord(
        sceneId,
        critterId,
        previousLifecycle
      );

      removeAuthoritativeCritterSquishProgressRecord(
        sceneId,
        critterId,
        previousLifecycle
      );

      setCritterLifecycle(
        sceneId,
        critterId,
        respawnRecord.lifecycle,
        "authoritative"
      );

      setCritterRespawnSeed(
        sceneId,
        critterId,
        respawnRecord.respawnSeed,
        "authoritative"
      );

      const revision =
        incrementAuthoritativeSquashingRevision(
          sceneId,
          updatedAt
        );

      return Object.freeze({
        ...respawnRecord,
        revision
      });
    });
  }

  /**
   * Execute a state operation after guaranteeing the raw state exists.
   *
   * @param {Function} operation - Operation to execute.
   * @returns {unknown} Operation result.
   */
  withState(
    operation
  ) {
    this.configureRuntimeProvider();

    this.ensureState();

    return operation();
  }

  /**
   * Clear local request/contact latches that belong to one Scene.
   *
   * Confirmed lifecycle, progress, death, respawn, and statistics records are
   * intentionally retained.
   *
   * @param {string} sceneId - Scene identifier.
   */
  clearTransientSceneState(
    sceneId
  ) {
    this.clearActiveCritterContactsForScene(
      sceneId
    );

    this.clearPendingSquashRequestsForScene(
      sceneId
    );
  }

  /**
   * Return or create the local Scene state used by lifecycle reapply hooks,
   * renderer refreshes, interaction confirmation, and socket synchronisation.
   *
   * @param {string} sceneId - Scene identifier.
   * @returns {object} Local Scene state.
   */
  getOrCreateLocalSquashingSceneState(sceneId) {
    return this.withState(() =>
      getOrCreateLocalSquashingSceneState(
        sceneId
      )
    );
  }

  /** @param {string} sceneId - Scene identifier. @returns {object} Scene state. */
  getOrCreateAuthoritativeSquashingSceneState(sceneId) {
    return this.withState(() =>
      getOrCreateAuthoritativeSquashingSceneState(
        sceneId
      )
    );
  }

  /** @param {string} sceneId - Scene identifier. @returns {object|null} Scene state. */
  getLocalSquashingSceneState(sceneId) {
    return this.withState(() =>
      getLocalSquashingSceneState(
        sceneId
      )
    );
  }

  /** @param {string} sceneId - Scene identifier. @returns {object|null} Scene state. */
  getAuthoritativeSquashingSceneState(sceneId) {
    return this.withState(() =>
      getAuthoritativeSquashingSceneState(
        sceneId
      )
    );
  }

  getCritterLifecycle(sceneId, critterId, scope = "local") {
    return this.withState(() =>
      getCritterLifecycle(
        sceneId,
        critterId,
        scope
      )
    );
  }

  setCritterLifecycle(sceneId, critterId, lifecycle, scope = "local", options) {
    return this.withState(() =>
      setCritterLifecycle(
        sceneId,
        critterId,
        lifecycle,
        scope,
        options
      )
    );
  }

  setLocalCritterLifecycle(sceneId, critterId, lifecycle, options) {
    return this.setCritterLifecycle(
      sceneId,
      critterId,
      lifecycle,
      "local",
      options
    );
  }

  setAuthoritativeCritterLifecycle(sceneId, critterId, lifecycle, options) {
    return this.setCritterLifecycle(
      sceneId,
      critterId,
      lifecycle,
      "authoritative",
      options
    );
  }

  getLocalCritterLifecycle(sceneId, critterId) {
    return this.withState(() =>
      getLocalCritterLifecycle(
        sceneId,
        critterId
      )
    );
  }

  getAuthoritativeCritterLifecycle(sceneId, critterId) {
    return this.withState(() =>
      getAuthoritativeCritterLifecycle(
        sceneId,
        critterId
      )
    );
  }

  getLocalCritterDeathRecord(sceneId, critterId) {
    return this.withState(() =>
      getLocalCritterDeathRecord(
        sceneId,
        critterId
      )
    );
  }

  getAuthoritativeCritterDeathRecord(sceneId, critterId) {
    return this.withState(() =>
      getAuthoritativeCritterDeathRecord(
        sceneId,
        critterId
      )
    );
  }

  setLocalCritterDeathRecord(sceneId, deathRecord, options) {
    return this.withState(() =>
      setLocalCritterDeathRecord(
        sceneId,
        deathRecord,
        options
      )
    );
  }

  setAuthoritativeCritterDeathRecord(sceneId, deathRecord) {
    return this.withState(() =>
      setAuthoritativeCritterDeathRecord(
        sceneId,
        deathRecord
      )
    );
  }

  removeLocalCritterDeathRecord(sceneId, critterId, lifecycle = null) {
    return this.withState(() =>
      removeLocalCritterDeathRecord(
        sceneId,
        critterId,
        lifecycle
      )
    );
  }

  removeAuthoritativeCritterDeathRecord(sceneId, critterId, lifecycle = null) {
    return this.withState(() =>
      removeAuthoritativeCritterDeathRecord(
        sceneId,
        critterId,
        lifecycle
      )
    );
  }

  getLocalCritterSquishProgressRecord(sceneId, critterId) {
    return this.withState(() =>
      getLocalCritterSquishProgressRecord(
        sceneId,
        critterId
      )
    );
  }

  getAuthoritativeCritterSquishProgressRecord(sceneId, critterId) {
    return this.withState(() =>
      getAuthoritativeCritterSquishProgressRecord(
        sceneId,
        critterId
      )
    );
  }

  setLocalCritterSquishProgressRecord(sceneId, progressRecord, options) {
    return this.withState(() =>
      setLocalCritterSquishProgressRecord(
        sceneId,
        progressRecord,
        options
      )
    );
  }

  setAuthoritativeCritterSquishProgressRecord(sceneId, progressRecord) {
    return this.withState(() =>
      setAuthoritativeCritterSquishProgressRecord(
        sceneId,
        progressRecord
      )
    );
  }

  removeLocalCritterSquishProgressRecord(sceneId, critterId, lifecycle = null) {
    return this.withState(() =>
      removeLocalCritterSquishProgressRecord(
        sceneId,
        critterId,
        lifecycle
      )
    );
  }

  removeAuthoritativeCritterSquishProgressRecord(sceneId, critterId, lifecycle = null) {
    return this.withState(() =>
      removeAuthoritativeCritterSquishProgressRecord(
        sceneId,
        critterId,
        lifecycle
      )
    );
  }

  getCritterRespawnSeed(sceneId, critterId, scope = "local") {
    return this.withState(() =>
      getCritterRespawnSeed(
        sceneId,
        critterId,
        scope
      )
    );
  }

  setCritterRespawnSeed(sceneId, critterId, respawnSeed, scope = "local") {
    return this.withState(() =>
      setCritterRespawnSeed(
        sceneId,
        critterId,
        respawnSeed,
        scope
      )
    );
  }

  setLocalCritterRespawnSeed(sceneId, critterId, respawnSeed) {
    return this.setCritterRespawnSeed(
      sceneId,
      critterId,
      respawnSeed,
      "local"
    );
  }

  setAuthoritativeCritterRespawnSeed(sceneId, critterId, respawnSeed) {
    return this.setCritterRespawnSeed(
      sceneId,
      critterId,
      respawnSeed,
      "authoritative"
    );
  }

  getLocalCritterRespawnSeed(sceneId, critterId) {
    return this.getCritterRespawnSeed(
      sceneId,
      critterId,
      "local"
    );
  }

  getAuthoritativeCritterRespawnSeed(sceneId, critterId) {
    return this.getCritterRespawnSeed(
      sceneId,
      critterId,
      "authoritative"
    );
  }

  isCritterLifecycleDead(sceneId, critterId, scope = "local") {
    return this.withState(() =>
      isCritterLifecycleDead(
        sceneId,
        critterId,
        scope
      )
    );
  }

  isLocalCritterLifecycleDead(sceneId, critterId) {
    return this.isCritterLifecycleDead(
      sceneId,
      critterId,
      "local"
    );
  }

  isAuthoritativeCritterLifecycleDead(sceneId, critterId) {
    return this.isCritterLifecycleDead(
      sceneId,
      critterId,
      "authoritative"
    );
  }

  addPendingSquashRequest(request) {
    return this.withState(() =>
      addPendingSquashRequest(
        request
      )
    );
  }

  getPendingSquashRequest(requestId) {
    return this.withState(() =>
      getPendingSquashRequest(
        requestId
      )
    );
  }

  getLocalPendingSquashRequests() {
    const state =
      this.ensureState();

    const pendingRequests =
      state
        .local
        .pendingRequests;

    if (!(pendingRequests instanceof Map)) {
      return [];
    }

    return Array.from(
      pendingRequests.values()
    );
  }

  /** Whether a local request still owns this Scene/critter/lifecycle slot. */
  hasLocalPendingSquashRequest(sceneId, critterId, lifecycle) {
    return this.getLocalPendingSquashRequests().some(request =>
      request.sceneId === sceneId &&
      request.critterId === critterId &&
      request.lifecycle === lifecycle
    );
  }

  consumePendingSquashRequest(requestId) {
    return this.withState(() =>
      consumePendingSquashRequest(
        requestId
      )
    );
  }

  clearPendingSquashRequestsForScene(sceneId) {
    return this.withState(() =>
      clearPendingSquashRequestsForScene(
        sceneId
      )
    );
  }

  clearAllPendingSquashRequests() {
    return this.withState(() =>
      clearAllPendingSquashRequests()
    );
  }

  clearPendingSquashRequestsForCritterLifecycle(sceneId, critterId, lifecycle) {
    const state =
      this.ensureState();

    const pendingRequests =
      state
        .local
        .pendingRequests;

    if (!(pendingRequests instanceof Map)) {
      return 0;
    }

    let removedCount =
      0;

    for (
      const [
        requestId,
        request
      ] of pendingRequests
    ) {
      if (
        request?.sceneId ===
          sceneId &&
        request?.critterId ===
          critterId &&
        request?.lifecycle ===
          lifecycle
      ) {
        pendingRequests.delete(
          requestId
        );

        removedCount +=
          1;
      }
    }

    return removedCount;
  }

  clearPendingRequestsForCritterLifecycle(sceneId, critterId, lifecycle) {
    return this.clearPendingSquashRequestsForCritterLifecycle(
      sceneId,
      critterId,
      lifecycle
    );
  }

  hasProcessedAuthoritativeSquashRequest(requestId) {
    return this.withState(() =>
      hasProcessedAuthoritativeSquashRequest(
        requestId
      )
    );
  }

  markAuthoritativeSquashRequestProcessed(requestId) {
    return this.withState(() =>
      markAuthoritativeSquashRequestProcessed(
        requestId
      )
    );
  }

  takeNextSquashRequestSequence() {
    return this.withState(() =>
      takeNextSquashRequestSequence()
    );
  }

  addActiveCritterContact(contactKey) {
    return this.withState(() =>
      addActiveCritterContact(
        contactKey
      )
    );
  }

  hasActiveCritterContact(contactKey) {
    return this.withState(() =>
      hasActiveCritterContact(
        contactKey
      )
    );
  }

  removeActiveCritterContact(contactKey) {
    return this.withState(() =>
      removeActiveCritterContact(
        contactKey
      )
    );
  }

  /**
   * Clear every active local token/critter contact latch for one Scene.
   *
   * lifecycle.js calls this during local render teardown so rebuilt populations
   * cannot inherit stale collision latches from discarded sprites.
   *
   * @param {string} sceneId - Scene identifier.
   * @returns {number} Number of contacts cleared.
   */
  clearActiveCritterContactsForScene(sceneId) {
    return this.withState(() =>
      clearActiveCritterContactsForScene(
        sceneId
      )
    );
  }

  clearActiveCritterContactsForToken(sceneId, tokenId) {
    return this.clearActiveCritterContactsMatching((contactKey) =>
      contactKey.startsWith(
        `${sceneId}:${tokenId}:`
      )
    );
  }

  clearActiveCritterContactsForCritter(sceneId, critterId) {
    const scenePrefix =
      `${sceneId}:`;

    const critterFragment =
      `:${critterId}:`;

    return this.clearActiveCritterContactsMatching((contactKey) =>
      contactKey.startsWith(
        scenePrefix
      ) &&
      contactKey.includes(
        critterFragment
      )
    );
  }

  clearActiveCritterContactsMatching(predicate) {
    if (
      typeof predicate !==
        "function"
    ) {
      return 0;
    }

    const state =
      this.ensureState();

    const activeContacts =
      state
        .local
        .activeCritterContacts;

    if (!(activeContacts instanceof Set)) {
      return 0;
    }

    let removedCount =
      0;

    for (
      const contactKey of
      activeContacts
    ) {
      if (
        predicate(
          contactKey
        ) === true
      ) {
        activeContacts.delete(
          contactKey
        );

        removedCount +=
          1;
      }
    }

    return removedCount;
  }

  clearAllActiveCritterContacts() {
    return this.withState(() =>
      clearAllActiveCritterContacts()
    );
  }

  markLocalSquashingSceneSynchronised(sceneId, revision, synchronisedAt = null) {
    return this.withState(() =>
      markLocalSquashingSceneSynchronised(
        sceneId,
        revision,
        synchronisedAt
      )
    );
  }

  incrementAuthoritativeSquashingRevision(sceneId, updatedAt = null) {
    return this.withState(() =>
      incrementAuthoritativeSquashingRevision(
        sceneId,
        updatedAt
      )
    );
  }

  markAuthoritativeSquashingSceneUpdated(sceneId, revision, updatedAt = null) {
    return this.withState(() => {
      const sceneState =
        getOrCreateAuthoritativeSquashingSceneState(
          sceneId
        );

      const numericRevision =
        Number(
          revision
        );

      if (
        Number.isFinite(
          numericRevision
        )
      ) {
        sceneState.revision =
          Math.max(
            sceneState.revision,
            Math.max(
              0,
              Math.floor(
                numericRevision
              )
            )
          );
      }

      const numericUpdatedAt =
        Number(
          updatedAt
        );

      if (
        Number.isFinite(
          numericUpdatedAt
        ) &&
        numericUpdatedAt >=
          0
      ) {
        sceneState.lastUpdatedAt =
          Math.floor(
            numericUpdatedAt
          );
      }

      return sceneState;
    });
  }

  markLocalSquashingSceneUnsynchronised(sceneId) {
    return this.withState(() => {
      const sceneState =
        getOrCreateLocalSquashingSceneState(
          sceneId
        );

      sceneState.synchronised =
        false;

      return sceneState;
    });
  }

  clearResolvedPendingRequestsForSceneState(sceneId, sceneState) {
    const state =
      this.ensureState();

    const pendingRequests =
      state
        .local
        .pendingRequests;

    if (!(pendingRequests instanceof Map)) {
      return 0;
    }

    const lifecycles =
      sceneState?.critterLifecycles instanceof Map
        ? sceneState.critterLifecycles
        : new Map();

    const deaths =
      sceneState?.critterDeaths instanceof Map
        ? sceneState.critterDeaths
        : new Map();

    let removedCount =
      0;

    for (
      const [
        requestId,
        request
      ] of pendingRequests
    ) {
      if (
        request?.sceneId !==
          sceneId
      ) {
        continue;
      }

      const currentLifecycle =
        lifecycles.get(
          request.critterId
        ) ??
        0;

      const deathRecord =
        deaths.get(
          request.critterId
        );

      if (
        request.lifecycle !==
          currentLifecycle ||
        (
          deathRecord &&
          deathRecord.lifecycle ===
            request.lifecycle
        )
      ) {
        pendingRequests.delete(
          requestId
        );

        removedCount +=
          1;
      }
    }

    return removedCount;
  }

  mirrorLocalSceneStateIntoAuthoritativeState(snapshot, localSceneState) {
    return this.withState(() => {
      const sceneId =
        snapshot?.sceneId;

      if (!sceneId) {
        return false;
      }

      const authoritativeSceneState =
        getOrCreateAuthoritativeSquashingSceneState(
          sceneId
        );

      const snapshotRevision =
        Number(
          snapshot?.revision
        );

      const revision =
        Number.isFinite(
          snapshotRevision
        )
          ? Math.max(
              0,
              Math.floor(
                snapshotRevision
              )
            )
          : 0;

      if (
        revision <
        authoritativeSceneState.revision
      ) {
        return false;
      }

      authoritativeSceneState.critterDeaths =
        new Map(
          localSceneState?.critterDeaths instanceof Map
            ? localSceneState.critterDeaths
            : []
        );

      authoritativeSceneState.critterLifecycles =
        new Map(
          localSceneState?.critterLifecycles instanceof Map
            ? localSceneState.critterLifecycles
            : []
        );

      authoritativeSceneState.critterRespawnSeeds =
        new Map(
          localSceneState?.critterRespawnSeeds instanceof Map
            ? localSceneState.critterRespawnSeeds
            : []
        );

      authoritativeSceneState.critterSquishProgress =
        new Map(
          localSceneState?.critterSquishProgress instanceof Map
            ? localSceneState.critterSquishProgress
            : []
        );

      authoritativeSceneState.revision =
        revision;

      const synchronisedAt =
        Number(
          snapshot?.synchronisedAt
        );

      authoritativeSceneState.lastUpdatedAt =
        Number.isFinite(
          synchronisedAt
        ) &&
        synchronisedAt >=
          0
          ? Math.floor(
              synchronisedAt
            )
          : Date.now();

      return true;
    });
  }

  createSquashingSceneSnapshot(sceneId, scope = "authoritative") {
    return this.withState(() =>
      createSquashingSceneSnapshot(
        sceneId,
        scope
      )
    );
  }

  applyLocalSquashingSceneSnapshot(snapshot, options) {
    return this.withState(() =>
      applyLocalSquashingSceneSnapshot(
        snapshot,
        options
      )
    );
  }

  getAuthoritativeSquashingStatistics() {
    return this.withState(() =>
      getAuthoritativeSquashingStatistics()
    );
  }

  getLocalSquashedCritterIds(sceneId) {
    return this.withState(() =>
      getLocalSquashedCritterIds(
        sceneId
      )
    );
  }

  getAuthoritativeSquashedCritterIds(sceneId) {
    return this.withState(() =>
      getAuthoritativeSquashedCritterIds(
        sceneId
      )
    );
  }
}

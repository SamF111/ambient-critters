// scripts/api.js

import {
  validateRuntime
} from "./api/publicData.js";

import {
  getPublicCritterType,
  getPublicCritterTypes,
  getPublicRegisteredPresets
} from "./api/registryApi.js";

import {
  requireCurrentCanvasScene
} from "./api/foundryAccess.js";

import {
  getPublicCritterDeathRecords,
  getPublicCritterLifecycle,
  getPublicCritterSquishProgress,
  getPublicSquashingStatistics,
  requestManualCritterRespawn,
  requestPublicSquashingReset
} from "./api/squashingApi.js";

import {
  getPublicWallState,
  requestPublicWallGeometryRebuild,
} from "./api/wallApi.js";

import {
  getPublicSceneConfiguration
} from "./api/sceneConfigurationApi.js";

import {
  addPublicEcologyNode,
  addPublicTemporaryEcologyNode,
  clearPublicEcologyNodes,
  configurePublicNaturalFoodSources,
  disablePublicNaturalFoodSources,
  enablePublicNaturalFoodSources,
  getPublicEcologyNodes,
  getPublicEcologyState,
  getPublicNaturalFoodSourceState,
  prunePublicExpiredEcologyNodes,
  removePublicEcologyNode,
  setPublicEcologyNodes,
  spawnPublicNaturalFoodSource
} from "./api/ecologyApi.js";

import {
  addPublicCritterFatigue,
  addPublicCritterFear,
  getPublicCritterMotivation,
  getPublicCritterMotivationDecisions,
  getPublicCritterPerception,
  markPublicCritterFed,
  recoverPublicCritterFatigue,
  reducePublicCritterFear,
  setPublicCritterMotivation
} from "./api/motivationApi.js";

import {
  getPublicState
} from "./api/runtimeStateApi.js";

import {
  createPublicProfilerApi
} from "./api/profilerApi.js";

import {
  destroyCritterPopulation,
  renderConfiguredSceneCritters
} from "./lifecycle/sceneLifecycle.js";

/**
 * Create the public Ambient Critters API.
 *
 * The API exposes Scene-owned configuration, registered critter definitions,
 * read-only diagnostics, lifecycle inspection, statistics, and protected
 * administrative actions.
 *
 * It never exposes PIXI containers, sprites, textures, ticker callbacks,
 * mutable runtime Maps, mutable registered presets, or mutable CritterType
 * instances.
 *
 * The API is assigned to:
 *
 *     globalThis.ambientCritters.api
 *
 * @param {object} runtime - Initialised Ambient Critters runtime.
 * @returns {Readonly<object>} Frozen public API object.
 */
export function createPublicApi(
  runtime
) {
  validateRuntime(
    runtime
  );

  return Object.freeze({
    /**
     * Rebuild the active Scene from its persisted Scene flags.
     *
     * No preset, intensity, count, or variant argument is accepted.
     */
    refreshCurrentScene:
      async () =>
        refreshCurrentScene(
          runtime
        ),

    /**
     * Stop only the locally rendered population.
     */
    stop:
      () =>
        stopCurrentPopulation(
          runtime
        ),

    /**
     * Return a read-only runtime diagnostic snapshot.
     */
    getState:
      () =>
        getPublicState(
          runtime
        ),

    /**
     * Start, stop, inspect, and export a bounded local performance capture.
     */
    profiler:
      createPublicProfilerApi(
        runtime
      ),

    /**
     * Return one critter's generic motivation snapshot.
     */
    getCritterMotivation:
      (
        target
      ) =>
        getPublicCritterMotivation(
          runtime,
          target
        ),

    /**
     * Return one critter's read-only motivation decision snapshot.
     */
    getCritterMotivationDecisions:
      (
        target
      ) =>
        getPublicCritterMotivationDecisions(
          runtime,
          target
        ),

    /**
     * Return one critter's read-only perception snapshot.
     */
    getCritterPerception:
      (
        target,
        options = {}
      ) =>
        getPublicCritterPerception(
          runtime,
          target,
          options
        ),

    /**
     * Set one critter's generic motivation values for testing.
     */
    setCritterMotivation:
      (
        target,
        options = {}
      ) =>
        setPublicCritterMotivation(
          runtime,
          target,
          options
        ),

    /**
     * Mark one critter as fed and optionally satiated.
     */
    markCritterFed:
      (
        target,
        options = {}
      ) =>
        markPublicCritterFed(
          runtime,
          target,
          options
        ),

    /**
     * Add fear to one critter.
     */
    addCritterFear:
      (
        target,
        options = {}
      ) =>
        addPublicCritterFear(
          runtime,
          target,
          options
        ),

    /**
     * Reduce fear on one critter.
     */
    reduceCritterFear:
      (
        target,
        options = {}
      ) =>
        reducePublicCritterFear(
          runtime,
          target,
          options
        ),

    /**
     * Add fatigue to one critter.
     */
    addCritterFatigue:
      (
        target,
        options = {}
      ) =>
        addPublicCritterFatigue(
          runtime,
          target,
          options
        ),

    /**
     * Recover fatigue on one critter.
     */
    recoverCritterFatigue:
      (
        target,
        options = {}
      ) =>
        recoverPublicCritterFatigue(
          runtime,
          target,
          options
        ),

    /**
     * Return a read-only wall diagnostic snapshot.
     */
    getWallState:
      () =>
        getPublicWallState(
          runtime
        ),

    /**
     * Return the generic invisible ecology runtime state.
     */
    getEcologyState:
      () =>
        getPublicEcologyState(
          runtime
        ),

    /**
     * Return generic invisible ecology node snapshots.
     */
    getEcologyNodes:
      () =>
        getPublicEcologyNodes(
          runtime
        ),

    /**
     * Return natural temporary ant food-source generator diagnostics.
     */
    getNaturalFoodSourceState:
      () =>
        getPublicNaturalFoodSourceState(
          runtime
        ),

    /**
     * Configure natural temporary ant food-source generation.
     */
    configureNaturalFoodSources:
      (
        options = {}
      ) =>
        configurePublicNaturalFoodSources(
          runtime,
          options
        ),

    /**
     * Enable natural temporary ant food-source generation.
     */
    enableNaturalFoodSources:
      (
        options = {}
      ) =>
        enablePublicNaturalFoodSources(
          runtime,
          options
        ),

    /**
     * Disable natural temporary ant food-source generation.
     */
    disableNaturalFoodSources:
      () =>
        disablePublicNaturalFoodSources(
          runtime
        ),

    /**
     * Spawn one natural temporary ant food source immediately.
     */
    spawnNaturalFoodSource:
      (
        options = {}
      ) =>
        spawnPublicNaturalFoodSource(
          runtime,
          options
        ),

    /**
     * Add one GM-only local ecology node for diagnostics and testing.
     */
    addEcologyNode:
      (
        node
      ) =>
        addPublicEcologyNode(
          runtime,
          node
        ),

    /**
     * Add one GM-only local ecology node with an automatic expiry time.
     */
    addTemporaryEcologyNode:
      (
        node,
        durationMs = 60000
      ) =>
        addPublicTemporaryEcologyNode(
          runtime,
          node,
          durationMs
        ),

    /**
     * Replace all GM-only local ecology nodes.
     */
    setEcologyNodes:
      (
        nodes
      ) =>
        setPublicEcologyNodes(
          runtime,
          nodes
        ),

    /**
     * Remove one GM-only local ecology node by id.
     */
    removeEcologyNode:
      (
        nodeId
      ) =>
        removePublicEcologyNode(
          runtime,
          nodeId
        ),

    /**
     * Clear every GM-only local ecology node.
     */
    clearEcologyNodes:
      () =>
        clearPublicEcologyNodes(
          runtime
        ),

    /**
     * Remove expired GM-only local ecology nodes.
     */
    pruneExpiredEcologyNodes:
      () =>
        prunePublicExpiredEcologyNodes(
          runtime
        ),

    /**
     * Rebuild wall geometry diagnostics when the wall subsystem exposes a
     * runtime rebuild hook.
     */
    rebuildWallGeometry:
      async () =>
        requestPublicWallGeometryRebuild(
          runtime
        ),

    /**
     * Return one resolved Scene-owned critter configuration snapshot.
     */
    getSceneConfiguration:
      (
        sceneId = null
      ) =>
        getPublicSceneConfiguration(
          runtime,
          sceneId
        ),

    /**
     * Return immutable snapshots of every registered preset.
     */
    getRegisteredPresets:
      () =>
        getPublicRegisteredPresets(),

    /**
     * Return immutable snapshots of every registered CritterType.
     */
    getCritterTypes:
      () =>
        getPublicCritterTypes(),

    /**
     * Return one immutable registered CritterType snapshot.
     */
    getCritterType:
      (
        typeId
      ) =>
        getPublicCritterType(
          typeId
        ),

    /**
     * Return locally synchronised active death records for one Scene.
     */
    getCritterDeathRecords:
      (
        sceneId = null
      ) =>
        getPublicCritterDeathRecords(
          runtime,
          sceneId
        ),

    /**
     * Return the locally synchronised lifecycle number for one stable slot.
     */
    getCritterLifecycle:
      (
        sceneId,
        critterId
      ) =>
        getPublicCritterLifecycle(
          runtime,
          sceneId,
          critterId
        ),

    /**
     * Return locally synchronised durability progress for one stable slot.
     */
    getCritterSquishProgress:
      (
        sceneId,
        critterId
      ) =>
        getPublicCritterSquishProgress(
          runtime,
          sceneId,
          critterId
        ),

    /**
     * Return the authoritative fatal-squash statistics snapshot.
     */
    getSquashingStatistics:
      () =>
        getPublicSquashingStatistics(),

    /**
     * Force one authoritative dead lifecycle to respawn immediately.
     */
    requestCritterRespawn:
      async (
        sceneId,
        critterId
      ) =>
        requestManualCritterRespawn(
          sceneId,
          critterId
        ),

    /**
     * Request the protected destructive squashing reset.
     */
    resetSquashing:
      async () =>
        requestPublicSquashingReset()
  });
}


/**
 * Rebuild the active Scene from its persisted Scene configuration.
 *
 * renderConfiguredSceneCritters() always rereads the current Scene document
 * flags before resolving the registered preset and semantic intensity. This
 * API deliberately accepts no temporary configuration argument.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {Promise<boolean>} True when an enabled population starts.
 */
async function refreshCurrentScene(
  runtime
) {
  validateRuntime(
    runtime
  );

  requireCurrentCanvasScene();

  return renderConfiguredSceneCritters();
}

/**
 * Stop and remove the active local population.
 *
 * Authoritative and locally synchronised lifecycle, durability, death,
 * respawn, statistics, and milestone state remain intact.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @returns {boolean} True after local cleanup was requested.
 */
function stopCurrentPopulation(
  runtime
) {
  validateRuntime(
    runtime
  );

  destroyCritterPopulation();

  return true;
}



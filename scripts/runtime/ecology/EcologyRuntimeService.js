// scripts/runtime/ecology/EcologyRuntimeService.js

import {
  createEcologyNode,
  createEcologyNodeDebugSnapshot,
  createEcologyNodeCollectionSummary,
  doesEcologyNodeMatchLevel,
  isEcologyNodeActive,
  normaliseEcologyNodeCollection
} from "../../simulation/ecology/ecologyNodes.js";

import {
  createEcologyRuntimeState,
  createNaturalFoodSourceRuntimeState,
  ensureEcologyRuntimeState,
  incrementEcologyRuntimeRevision,
  refreshEcologyRuntimeSummary
} from "./ecologyRuntimeState.js";

import {
  CRITTER_ECOLOGY_NODE_KINDS,
  CRITTER_ECOLOGY_NODE_POLARITIES,
  DEFAULT_CRITTER_FOOD_SOURCE_DEPLETION_PER_ANT_PER_SECOND,
  DEFAULT_CRITTER_FOOD_SOURCE_DEPLETION_RADIUS_PX,
  DEFAULT_CRITTER_FOOD_SOURCE_MAX_HEALTH,
  DEFAULT_CRITTER_NATURAL_FOOD_SOURCE_MODE,
  CRITTER_NATURAL_FOOD_SOURCE_MODE_PROFILES,
  CRITTER_NATURAL_FOOD_SOURCE_MODES,
  CRITTER_NATURAL_FOOD_SOURCE_SPAWN_AREAS
} from "../../module/moduleConstants.js";

/**
 * Purpose
 *
 * EcologyRuntimeService owns the long-lived runtime state for generic invisible
 * ecology. It stores and exposes plain ecology nodes, revision counters, and
 * debug snapshots. It does not decide species behaviour, read Scene UI flags,
 * inspect Foundry documents, or draw the debug overlay.
 */
export class EcologyRuntimeService {
  /**
   * @param {object} [options={}] - Service options.
   * @param {object|null} [options.runtime=null] - Runtime owner.
   */
  constructor(
    options = {}
  ) {
    this.runtime =
      options?.runtime ??
      null;

    this.incrementDebugRevision =
      null;

    if (this.runtime) {
      ensureEcologyRuntimeState(
        this.runtime
      );
    }

    Object.seal(
      this
    );
  }

  /**
   * Attach the debug revision bridge used by the runtime owner.
   *
   * @param {Function|null} callback - Revision increment callback.
   */
  installRevisionBridge(
    callback
  ) {
    this.incrementDebugRevision =
      typeof callback ===
        "function"
        ? callback
        : null;
  }

  /** @returns {object} Mutable ecology runtime state. */
  getState() {
    return ensureEcologyRuntimeState(
      this.requireRuntime()
    );
  }

  /**
   * Clear all ecology nodes for the current local runtime.
   *
   * @returns {object} New ecology runtime state.
   */
  clear() {
    const runtime =
      this.requireRuntime();

    runtime.ecology =
      createEcologyRuntimeState();

    this.notifyChanged();

    return runtime.ecology;
  }

  /**
   * Replace the complete ecology node list.
   *
   * @param {readonly object[]} nodes - Candidate nodes.
   * @returns {ReadonlyArray<object>} Stored nodes.
   */
  setNodes(
    nodes
  ) {
    const state =
      this.getState();

    state.nodes =
      Array.from(
        normaliseEcologyNodeCollection(
          nodes
        )
      );

    this.incrementRevision();

    return Object.freeze(
      state.nodes.slice()
    );
  }

  /**
   * Add one ecology node.
   *
   * @param {object} node - Candidate node.
   * @returns {Readonly<object>|null} Stored node or null.
   */
  addNode(
    node
  ) {
    const normalisedNode =
      createEcologyNode(
        node
      );

    if (!normalisedNode) {
      return null;
    }

    const state =
      this.getState();

    state.nodes.push(
      normalisedNode
    );

    this.incrementRevision();

    return normalisedNode;
  }

  /**
   * Add one temporary ecology node with an expiry time.
   *
   * @param {object} node - Candidate node.
   * @param {object|number} [options={}] - Duration options or duration ms.
   * @param {number} [options.durationMs=60000] - Lifetime in milliseconds.
   * @param {number|null} [options.currentTime=null] - Timestamp.
   * @returns {Readonly<object>|null} Stored node or null.
   */
  addTemporaryNode(
    node,
    options = {}
  ) {
    const safeOptions =
      typeof options ===
        "number"
        ? {
            durationMs:
              options
          }
        : options &&
          typeof options ===
            "object" &&
          !Array.isArray(
            options
          )
          ? options
          : {};

    const currentTime =
      normaliseTimestamp(
        safeOptions.currentTime,
        Date.now()
      );

    const durationMs =
      normalisePositiveFiniteNumber(
        safeOptions.durationMs,
        60000
      );

    return this.addNode({
      ...(
        node &&
        typeof node ===
          "object" &&
        !Array.isArray(
          node
        )
          ? node
          : {}
      ),

      createdAt:
        node?.createdAt ??
        currentTime,

      expiresAt:
        currentTime +
        durationMs
    });
  }

  /**
   * Remove one ecology node by id.
   *
   * @param {string} nodeId - Node id.
   * @returns {boolean} True when removed.
   */
  removeNode(
    nodeId
  ) {
    const id =
      normaliseOptionalIdentifier(
        nodeId
      );

    if (!id) {
      return false;
    }

    const state =
      this.getState();

    const previousLength =
      state.nodes.length;

    state.nodes =
      state.nodes.filter(
        (node) =>
          node?.id !==
            id
      );

    const removed =
      state.nodes.length !==
        previousLength;

    if (removed) {
      this.incrementRevision();
    }

    return removed;
  }

  /**
   * Remove expired nodes from the runtime state.
   *
   * @param {number|null} [currentTime=null] - Timestamp.
   * @returns {number} Removed node count.
   */
  pruneExpiredNodes(
    currentTime = null
  ) {
    const state =
      this.getState();

    const now =
      normaliseTimestamp(
        currentTime,
        Date.now()
      );

    const previousLength =
      state.nodes.length;

    state.nodes =
      state.nodes.filter(
        (node) =>
          isEcologyNodeActive(
            node,
            now
          )
      );

    const removedCount =
      Math.max(
        0,
        previousLength -
          state.nodes.length
      );

    if (removedCount > 0) {
      this.incrementRevision(
        now
      );
    }

    return removedCount;
  }

  /**
   * Return the mutable natural food-source generator state.
   *
   * @returns {object} Natural food-source state.
   */
  getNaturalFoodSourceState() {
    return this.getState().naturalFoodSources;
  }

  /**
   * Configure natural temporary food-source generation.
   *
   * @param {object} [options={}] - Generator configuration overrides.
   * @returns {Readonly<object>} Diagnostic snapshot.
   */
  configureNaturalFoodSources(
    options = {}
  ) {
    const state =
      this.getState();

    const existingState =
      this.getNaturalFoodSourceState();

    state.naturalFoodSources =
      createNaturalFoodSourceRuntimeState({
        ...existingState,
        configurationSource:
          options?.configurationSource ??
          "api",
        ...normalisePlainObject(
          options
        )
      });

    this.incrementNaturalFoodSourceRevision();

    return this.createNaturalFoodSourceDiagnosticSnapshot();
  }

  /**
   * Enable automatic temporary food-source generation.
   *
   * @param {object} [options={}] - Generator configuration and scheduling.
   * @returns {Readonly<object>} Diagnostic snapshot.
   */
  enableNaturalFoodSources(
    options = {}
  ) {
    const currentTime =
      normaliseTimestamp(
        options?.currentTime,
        Date.now()
      );

    this.configureNaturalFoodSources({
      ...normalisePlainObject(
        options
      ),
      enabled:
        true
    });

    const generatorState =
      this.getNaturalFoodSourceState();

    if (
      options?.spawnImmediately !==
        false
    ) {
      this.spawnNaturalFoodSource({
        ...normalisePlainObject(
          options
        ),
        currentTime,
        force:
          false
      });
    } else if (
      generatorState.nextSpawnAt ===
        null
    ) {
      scheduleNextNaturalFoodSourceSpawn(
        generatorState,
        currentTime
      );

      this.incrementNaturalFoodSourceRevision();
    }

    return this.createNaturalFoodSourceDiagnosticSnapshot({
      currentTime
    });
  }

  /**
   * Disable automatic temporary food-source generation.
   *
   * Existing temporary nodes are left alone and will expire/prune normally.
   *
   * @returns {Readonly<object>} Diagnostic snapshot.
   */
  disableNaturalFoodSources() {
    const generatorState =
      this.getNaturalFoodSourceState();

    generatorState.enabled =
      false;

    generatorState.nextSpawnAt =
      null;

    this.incrementNaturalFoodSourceRevision();

    return this.createNaturalFoodSourceDiagnosticSnapshot();
  }

  /**
   * Synchronise the runtime generator from persisted Scene configuration.
   *
   * The Scene UI is intentionally coarse: Off, Subtle, or Active. API-created
   * manual generator settings are not disabled by an ordinary default-off Scene;
   * only a previous Scene-owned generator is stopped when the Scene now resolves
   * to Off. This keeps console diagnostics useful while making persisted UI
   * configuration authoritative for ordinary Scene use.
   *
   * @param {object} [options={}] - Synchronisation context.
   * @returns {Readonly<object>} Diagnostic snapshot.
   */
  syncNaturalFoodSourcesFromSceneConfiguration(
    options = {}
  ) {
    const currentTime =
      normaliseTimestamp(
        options?.currentTime,
        Date.now()
      );

    const sceneConfiguration =
      options?.sceneConfiguration ??
      options?.configuration ??
      null;

    const resolvedConfiguration =
      resolveSceneNaturalFoodSourceGeneratorConfiguration(
        sceneConfiguration
      );

    const generatorState =
      this.getNaturalFoodSourceState();

    if (
      resolvedConfiguration.enabled !==
        true &&
      generatorState.configurationSource !==
        "scene"
    ) {
      return this.createNaturalFoodSourceDiagnosticSnapshot({
        currentTime
      });
    }

    const signature =
      createNaturalFoodSourceConfigurationSignature(
        resolvedConfiguration
      );

    if (
      generatorState.configurationSource ===
        "scene" &&
      generatorState.configurationSignature ===
        signature
    ) {
      return this.createNaturalFoodSourceDiagnosticSnapshot({
        currentTime
      });
    }

    if (
      resolvedConfiguration.enabled !==
        true
    ) {
      generatorState.enabled =
        false;

      generatorState.mode =
        CRITTER_NATURAL_FOOD_SOURCE_MODES.OFF;

      generatorState.nextSpawnAt =
        null;

      generatorState.configurationSource =
        "scene";

      generatorState.configurationSignature =
        signature;

      generatorState.populationIds =
        Object.freeze([]);

      generatorState.typeIds =
        Object.freeze([
          "ant"
        ]);

      generatorState.densitySourceCount =
        0;

      this.incrementNaturalFoodSourceRevision();

      return this.createNaturalFoodSourceDiagnosticSnapshot({
        currentTime
      });
    }

    const state =
      this.getState();

    state.naturalFoodSources =
      createNaturalFoodSourceRuntimeState({
        ...generatorState,
        ...resolvedConfiguration,
        enabled:
          true,
        configurationSource:
          "scene",
        configurationSignature:
          signature
      });

    const activeGeneratorState =
      this.getNaturalFoodSourceState();

    if (
      activeGeneratorState.nextSpawnAt ===
        null
    ) {
      scheduleNextNaturalFoodSourceSpawn(
        activeGeneratorState,
        currentTime
      );
    }

    this.incrementNaturalFoodSourceRevision();

    return this.createNaturalFoodSourceDiagnosticSnapshot({
      currentTime
    });
  }

  /**
   * Update natural food-source lifecycle and automatic expiry.
   *
   * This method is safe to call from a scheduled animation cadence. It prunes expired ecology
   * nodes for the whole runtime and only spawns natural food nodes when the
   * generator is enabled, due, has at least one target ant, and is below its
   * active-node cap. The spawned count is diagnostic only; it is not a finite
   * Scene budget.
   *
   * @param {object} [options={}] - Update context.
   * @returns {Readonly<object>} Update result.
   */
  updateNaturalFoodSources(
    options = {}
  ) {
    const currentTime =
      normaliseTimestamp(
        options?.currentTime,
        Date.now()
      );

    const includeDiagnostics =
      options?.includeDiagnostics !==
        false;

    const createDiagnostics =
      () =>
        includeDiagnostics
          ? this.createNaturalFoodSourceDiagnosticSnapshot({
              currentTime
            })
          : null;

    const pruned =
      this.pruneExpiredNodes(
        currentTime
      );

    const depletion =
      this.updateNaturalFoodSourceDepletion({
        ...normalisePlainObject(
          options
        ),
        currentTime
      });

    const generatorState =
      this.getNaturalFoodSourceState();

    generatorState.lastUpdateAt =
      currentTime;

    if (
      generatorState.enabled !==
        true
    ) {
      return Object.freeze({
        enabled:
          false,
        pruned,
        depletion,
        spawned:
          false,
        node:
          null,
        naturalFoodSources:
          createDiagnostics()
      });
    }

    const densityChanged =
      refreshNaturalFoodSourceDensity(
        generatorState,
        {
          ...normalisePlainObject(
            options
          ),
          currentTime
        }
      );

    if (densityChanged) {
      this.incrementNaturalFoodSourceRevision();
    }

    if (
      generatorState.densitySourceCount <=
        0
    ) {
      const scheduleChanged =
        generatorState.nextSpawnAt !==
          null;

      generatorState.nextSpawnAt =
        null;

      if (scheduleChanged) {
        this.incrementNaturalFoodSourceRevision();
      }

      return Object.freeze({
        enabled:
          true,
        pruned,
        depletion,
        spawned:
          false,
        node:
          null,
        naturalFoodSources:
          createDiagnostics()
      });
    }

    const activeNaturalNodeCount =
      this.countNaturalFoodSourceNodes({
        currentTime
      });

    if (
      generatorState.nextSpawnAt ===
        null
    ) {
      scheduleNextNaturalFoodSourceSpawn(
        generatorState,
        currentTime
      );

      this.incrementNaturalFoodSourceRevision();
    }

    const due =
      generatorState.nextSpawnAt !==
        null &&
      currentTime >=
        generatorState.nextSpawnAt;

    if (
      !due ||
      activeNaturalNodeCount >=
        generatorState.maximumActiveNodes
    ) {
      return Object.freeze({
        enabled:
          true,
        pruned,
        depletion,
        spawned:
          false,
        node:
          null,
        naturalFoodSources:
          createDiagnostics()
      });
    }

    const node =
      this.spawnNaturalFoodSource({
        ...normalisePlainObject(
          options
        ),
        currentTime,
        force:
          false
      });

    return Object.freeze({
      enabled:
        true,
      pruned,
      depletion,
      spawned:
        Boolean(
          node
        ),
      node,
      naturalFoodSources:
        createDiagnostics()
    });
  }

  /**
   * Deplete active natural food sources from nearby living ants.
   *
   * Depletion is local runtime simulation state. It only affects natural food
   * nodes, and it scales each node's effective attraction strength by the
   * remaining food fraction so ants gradually lose interest before the node is
   * removed.
   *
   * @param {object} [options={}] - Depletion context.
   * @returns {Readonly<object>} Depletion diagnostic result.
   */
  updateNaturalFoodSourceDepletion(
    options = {}
  ) {
    const currentTime =
      normaliseTimestamp(
        options?.currentTime,
        Date.now()
      );

    const generatorState =
      this.getNaturalFoodSourceState();

    const deltaSeconds =
      resolveNaturalFoodSourceDepletionDeltaSeconds(
        generatorState,
        options,
        currentTime
      );

    generatorState.lastDepletionAt =
      currentTime;

    if (
      !Number.isFinite(
        deltaSeconds
      ) ||
      deltaSeconds <=
        0
    ) {
      return Object.freeze({
        changed:
          false,
        depletedNodes:
          0,
        removedNodes:
          0,
        feedingAntCount:
          0,
        foodConsumed:
          0
      });
    }

    const state =
      this.getState();

    if (
      !Array.isArray(
        state.nodes
      ) ||
      state.nodes.length ===
        0
    ) {
      return Object.freeze({
        changed:
          false,
        depletedNodes:
          0,
        removedNodes:
          0,
        feedingAntCount:
          0,
        foodConsumed:
          0
      });
    }

    const runtime =
      options?.runtime ??
      this.runtime ??
      null;

    const nextNodes = [];

    let changed =
      false;

    let depletedNodes =
      0;

    let removedNodes =
      0;

    let feedingAntCount =
      0;

    let foodConsumed =
      0;

    for (const node of state.nodes) {
      if (
        !isDepletableNaturalFoodSourceNode(
          node,
          generatorState.sourceId,
          currentTime
        )
      ) {
        nextNodes.push(
          node
        );

        continue;
      }

      const feedingCritterCount =
        countFeedingAntsForNaturalFoodSource({
          node,
          runtime,
          generatorState
        });

      if (
        feedingCritterCount <=
          0
      ) {
        nextNodes.push(
          ensureNaturalFoodSourceHealthFields(
            node,
            generatorState,
            currentTime
          )
        );

        continue;
      }

      const depletionResult =
        depleteNaturalFoodSourceNode({
          node,
          generatorState,
          currentTime,
          deltaSeconds,
          feedingAntCount:
            feedingCritterCount
        });

      feedingAntCount +=
        feedingCritterCount;

      foodConsumed +=
        depletionResult.foodConsumed;

      if (
        depletionResult.removed ===
          true
      ) {
        removedNodes +=
          1;

        changed =
          true;

        continue;
      }

      if (
        depletionResult.changed ===
          true
      ) {
        depletedNodes +=
          1;

        changed =
          true;
      }

      nextNodes.push(
        depletionResult.node ??
        node
      );
    }

    if (changed) {
      state.nodes =
        nextNodes;

      this.incrementRevision(
        currentTime
      );
    }

    return Object.freeze({
      changed,
      depletedNodes,
      removedNodes,
      feedingAntCount,
      foodConsumed
    });
  }

  /**
   * Spawn one temporary natural ant food source immediately.
   *
   * @param {object} [options={}] - Spawn options.
   * @returns {Readonly<object>|null} Stored node or null.
   */
  spawnNaturalFoodSource(
    options = {}
  ) {
    const generatorState =
      this.getNaturalFoodSourceState();

    const currentTime =
      normaliseTimestamp(
        options?.currentTime,
        Date.now()
      );

    const densityChanged =
      refreshNaturalFoodSourceDensity(
        generatorState,
        {
          ...normalisePlainObject(
            options
          ),
          currentTime
        }
      );

    if (densityChanged) {
      this.incrementNaturalFoodSourceRevision();
    }

    if (
      options?.force !==
        true &&
      generatorState.densitySourceCount <=
        0
    ) {
      generatorState.nextSpawnAt =
        null;

      this.incrementNaturalFoodSourceRevision();

      return null;
    }

    if (
      options?.force !==
        true &&
      this.countNaturalFoodSourceNodes({
        currentTime
      }) >=
        generatorState.maximumActiveNodes
    ) {
      scheduleNextNaturalFoodSourceSpawn(
        generatorState,
        currentTime
      );

      this.incrementNaturalFoodSourceRevision();

      return null;
    }

    const spawnArea =
      normaliseNaturalFoodSourceSpawnArea(
        options?.spawnArea,
        generatorState.spawnArea
      );

    const radiusPx =
      randomRangeValue(
        generatorState.radiusRangePx
      );

    const isPointAllowed =
      options?.isPointAllowed ??
      options?.isMovementPointAllowed ??
      options?.environment?.isMovementPointAllowed?.bind?.(
        options.environment
      ) ??
      options?.environment?.isPointAllowedByRegionRestriction?.bind?.(
        options.environment
      ) ??
      options?.services?.regionRestrictions?.isPointAllowed?.bind?.(
        options.services.regionRestrictions
      ) ??
      null;

    const explicitPoint =
      normalisePoint(
        options
      );

    const explicitPointAllowed =
      explicitPoint &&
      (
        options?.force ===
          true ||
        isNaturalFoodSourcePointInsideSceneBounds(
          explicitPoint,
          options?.sceneRect
        )
      ) &&
      isNaturalFoodSourcePointAllowed(
        isPointAllowed,
        explicitPoint
      );

    const point =
      explicitPointAllowed
        ? explicitPoint
        : sampleNaturalFoodSourcePoint({
            sceneRect:
              options?.sceneRect,
            viewportBounds:
              options?.viewportBounds,
            spawnArea,
            radiusPx,
            isPointAllowed
          });

    if (!point) {
      scheduleNextNaturalFoodSourceSpawn(
        generatorState,
        currentTime
      );

      this.incrementNaturalFoodSourceRevision();

      return null;
    }

    const lifetimeMs =
      randomRangeValue(
        generatorState.lifetimeRangeMs
      );

    const strength =
      randomRangeValue(
        generatorState.strengthRange
      );

    const foodMaxHealth =
      randomRangeValue(
        generatorState.foodHealthRange
      );

    const nextOrdinal =
      generatorState.spawnedCount +
      1;

    const node =
      this.addTemporaryNode(
        {
          id:
            createNaturalFoodSourceNodeId({
              currentTime,
              ordinal:
                nextOrdinal
            }),

          kind:
            CRITTER_ECOLOGY_NODE_KINDS.FOOD,

          polarity:
            CRITTER_ECOLOGY_NODE_POLARITIES.ATTRACT,

          x:
            point.x,

          y:
            point.y,

          radiusPx,

          strength,

          baseStrength:
            strength,

          foodHealth:
            foodMaxHealth,

          foodMaxHealth,

          depletionRadiusPx:
            generatorState.depletionRadiusPx,

          depletionPerAntPerSecond:
            generatorState.depletionPerAntPerSecond,

          label:
            generatorState.label,

          source:
            generatorState.sourceId,

          populationIds:
            generatorState.populationIds,

          typeIds:
            generatorState.typeIds,

          metadata: {
            natural:
              true,
            depletable:
              true,
            generator:
              "ant-food-source"
          }
        },
        {
          durationMs:
            lifetimeMs,

          currentTime
        }
      );

    if (!node) {
      return null;
    }

    const activeGeneratorState =
      this.getNaturalFoodSourceState();

    activeGeneratorState.lastSpawnAt =
      currentTime;

    activeGeneratorState.spawnedCount =
      nextOrdinal;

    scheduleNextNaturalFoodSourceSpawn(
      activeGeneratorState,
      currentTime
    );

    this.incrementNaturalFoodSourceRevision();

    return node;
  }

  /**
   * Count active natural ant food-source nodes.
   *
   * @param {object} [options={}] - Count options.
   * @returns {number} Active natural food-source count.
   */
  countNaturalFoodSourceNodes(
    options = {}
  ) {
    const generatorState =
      this.getNaturalFoodSourceState();

    const currentTime =
      normaliseTimestamp(
        options?.currentTime,
        Date.now()
      );

    return this
      .getNodes({
        currentTime
      })
      .filter(
        (node) =>
          isNaturalFoodSourceNode(
            node,
            generatorState.sourceId
          )
      )
      .length;
  }

  /**
   * Return public diagnostics for the natural food-source generator.
   *
   * @param {object} [options={}] - Diagnostic options.
   * @returns {Readonly<object>} Diagnostic snapshot.
   */
  createNaturalFoodSourceDiagnosticSnapshot(
    options = {}
  ) {
    const generatorState =
      this.getNaturalFoodSourceState();

    const currentTime =
      normaliseTimestamp(
        options?.currentTime,
        Date.now()
      );

    return Object.freeze({
      enabled:
        generatorState.enabled ===
          true,

      revision:
        generatorState.revision,

      mode:
        generatorState.mode,

      maximumActiveNodes:
        generatorState.maximumActiveNodes,

      densitySourceCount:
        generatorState.densitySourceCount,

      activeNodeCount:
        this.countNaturalFoodSourceNodes({
          currentTime
        }),

      spawnArea:
        generatorState.spawnArea,

      spawnIntervalRangeMs:
        Object.freeze([
          ...generatorState.spawnIntervalRangeMs
        ]),

      lifetimeRangeMs:
        Object.freeze([
          ...generatorState.lifetimeRangeMs
        ]),

      radiusRangePx:
        Object.freeze([
          ...generatorState.radiusRangePx
        ]),

      strengthRange:
        Object.freeze([
          ...generatorState.strengthRange
        ]),

      foodHealthRange:
        Object.freeze([
          ...generatorState.foodHealthRange
        ]),

      depletionRadiusPx:
        generatorState.depletionRadiusPx,

      depletionPerAntPerSecond:
        generatorState.depletionPerAntPerSecond,

      activeFood:
        createNaturalFoodSourceHealthSummary(
          this.getNodes({
            currentTime
          }),
          generatorState
        ),

      label:
        generatorState.label,

      sourceId:
        generatorState.sourceId,

      configurationSource:
        generatorState.configurationSource,

      configurationSignature:
        generatorState.configurationSignature,

      populationIds:
        Object.freeze([
          ...generatorState.populationIds
        ]),

      typeIds:
        Object.freeze([
          ...generatorState.typeIds
        ]),

      lastUpdateAt:
        generatorState.lastUpdateAt,

      lastDepletionAt:
        generatorState.lastDepletionAt,

      lastSpawnAt:
        generatorState.lastSpawnAt,

      nextSpawnAt:
        generatorState.nextSpawnAt,

      nextSpawnInMs:
        resolveNaturalFoodSourceNextSpawnInMs(
          generatorState,
          currentTime
        ),

      spawnedCount:
        generatorState.spawnedCount
    });
  }

  /** Increment only the natural food-source generator revision. */
  incrementNaturalFoodSourceRevision() {
    const generatorState =
      this.getNaturalFoodSourceState();

    generatorState.revision +=
      1;

    this.notifyChanged();

    return generatorState.revision;
  }

  /**
   * Return active or all nodes.
   *
   * @param {object} [options={}] - Query options.
   * @returns {ReadonlyArray<object>} Node snapshots.
   */
  getNodes(
    options = {}
  ) {
    const state =
      this.getState();

    const currentTime =
      normaliseTimestamp(
        options?.currentTime,
        Date.now()
      );

    const includeInactive =
      options?.includeInactive ===
        true;

    const nodes =
      includeInactive
        ? state.nodes
        : state.nodes.filter(
            (node) =>
              isEcologyNodeActive(
                node,
                currentTime
              )
          );

    return Object.freeze(
      nodes.slice()
    );
  }

  /**
   * Create a plain debug snapshot for the overlay/API.
   *
   * @param {object} [options={}] - Snapshot options.
   * @returns {Readonly<object>} Debug snapshot.
   */
  createDebugSnapshot(
    options = {}
  ) {
    const state =
      this.getState();

    const currentTime =
      normaliseTimestamp(
        options?.currentTime,
        Date.now()
      );

    const nodes =
      this
        .getNodes({
          includeInactive:
            options?.includeInactive ===
              true,
          currentTime
        })
        .map(
          createEcologyNodeDebugSnapshot
        )
        .filter(
          Boolean
        );

    const snapshot =
      Object.freeze({
        revision:
          state.revision,
        nodeCount:
          nodes.length,
        nodes:
          Object.freeze(
            nodes
          ),
        summary:
          createEcologyNodeCollectionSummary(
            nodes,
            currentTime
          ),
        updatedAt:
          state.updatedAt ??
          null
      });

    state.debugSnapshot =
      snapshot;

    return snapshot;
  }

  /**
   * Return compact diagnostics.
   *
   * @returns {Readonly<object>} Diagnostic snapshot.
   */
  createDiagnosticSnapshot() {
    const state =
      this.getState();

    refreshEcologyRuntimeSummary(
      state
    );

    return Object.freeze({
      revision:
        state.revision,
      nodeCount:
        state.nodes.length,
      activeNodeCount:
        state.summary?.activeNodeCount ??
        0,
      inactiveNodeCount:
        state.summary?.inactiveNodeCount ??
        0,
      kindCounts:
        state.summary?.kindCounts ??
        Object.freeze({}),
      polarityCounts:
        state.summary?.polarityCounts ??
        Object.freeze({}),
      updatedAt:
        state.updatedAt ??
        null,

      naturalFoodSources:
        this.createNaturalFoodSourceDiagnosticSnapshot()
    });
  }

  /** @returns {Readonly<object>} Diagnostic snapshot. */
  getDiagnostics() {
    return this.createDiagnosticSnapshot();
  }

  /**
   * Increment revision and notify debug overlay.
   *
   * @param {number|null} [currentTime=null] - Timestamp.
   * @returns {number} New revision.
   */
  incrementRevision(
    currentTime = null
  ) {
    const state =
      this.getState();

    state.debugSnapshot =
      null;

    const revision =
      incrementEcologyRuntimeRevision(
        state,
        currentTime
      );

    this.notifyChanged();

    return revision;
  }

  /** Notify the debug overlay that ecology input changed. */
  notifyChanged() {
    if (
      typeof this.incrementDebugRevision ===
        "function"
    ) {
      this.incrementDebugRevision();
    }
  }

  /** @returns {object} Runtime owner. */
  requireRuntime() {
    if (
      this.runtime &&
      typeof this.runtime ===
        "object"
    ) {
      return this.runtime;
    }

    throw new Error(
      "Ambient Critters | EcologyRuntimeService requires a runtime."
    );
  }
}

function resolveNaturalFoodSourceNextSpawnInMs(
  generatorState,
  currentTime
) {
  const nextSpawnAt =
    normaliseNullableTimestamp(
      generatorState?.nextSpawnAt
    );

  if (nextSpawnAt === null) {
    return null;
  }

  return Math.max(
    0,
    nextSpawnAt -
      currentTime
  );
}

function resolveNaturalFoodSourceDepletionDeltaSeconds(
  generatorState,
  options,
  currentTime
) {
  const deltaMS =
    normalisePositiveFiniteNumber(
      options?.deltaMS,
      0
    );

  if (deltaMS > 0) {
    return Math.min(
      deltaMS,
      1000
    ) /
      1000;
  }

  const lastDepletionAt =
    normaliseNullableTimestamp(
      generatorState.lastDepletionAt
    );

  if (
    lastDepletionAt ===
      null
  ) {
    return 0;
  }

  return Math.min(
    Math.max(
      0,
      currentTime -
        lastDepletionAt
    ),
    1000
  ) /
    1000;
}

function isDepletableNaturalFoodSourceNode(
  node,
  sourceId,
  currentTime
) {
  return Boolean(
    isNaturalFoodSourceNode(
      node,
      sourceId
    ) &&
    isEcologyNodeActive(
      node,
      currentTime
    )
  );
}

function ensureNaturalFoodSourceHealthFields(
  node,
  generatorState,
  currentTime
) {
  if (
    normaliseNullableNonNegativeFiniteNumber(
      node?.foodHealth
    ) !==
      null &&
    normaliseNullablePositiveFiniteNumber(
      node?.foodMaxHealth
    ) !==
      null
  ) {
    return node;
  }

  return createEcologyNode({
    ...node,
    baseStrength:
      resolveNaturalFoodSourceBaseStrength(
        node
      ),
    foodMaxHealth:
      DEFAULT_CRITTER_FOOD_SOURCE_MAX_HEALTH,
    foodHealth:
      DEFAULT_CRITTER_FOOD_SOURCE_MAX_HEALTH,
    depletionRadiusPx:
      normalisePositiveFiniteNumber(
        node?.depletionRadiusPx,
        generatorState.depletionRadiusPx ??
          DEFAULT_CRITTER_FOOD_SOURCE_DEPLETION_RADIUS_PX
      ),
    depletionPerAntPerSecond:
      normalisePositiveFiniteNumber(
        node?.depletionPerAntPerSecond,
        generatorState.depletionPerAntPerSecond ??
          DEFAULT_CRITTER_FOOD_SOURCE_DEPLETION_PER_ANT_PER_SECOND
      ),
    updatedAt:
      currentTime
  }) ??
    node;
}

function depleteNaturalFoodSourceNode({
  node,
  generatorState,
  currentTime,
  deltaSeconds,
  feedingAntCount
}) {
  const preparedNode =
    ensureNaturalFoodSourceHealthFields(
      node,
      generatorState,
      currentTime
    );

  const foodMaxHealth =
    normaliseNullablePositiveFiniteNumber(
      preparedNode?.foodMaxHealth
    ) ??
    DEFAULT_CRITTER_FOOD_SOURCE_MAX_HEALTH;

  const currentFoodHealth =
    Math.min(
      foodMaxHealth,
      normaliseNullableNonNegativeFiniteNumber(
        preparedNode?.foodHealth
      ) ??
      foodMaxHealth
    );

  const depletionPerAntPerSecond =
    normalisePositiveFiniteNumber(
      preparedNode?.depletionPerAntPerSecond,
      generatorState.depletionPerAntPerSecond ??
        DEFAULT_CRITTER_FOOD_SOURCE_DEPLETION_PER_ANT_PER_SECOND
    );

  const foodConsumed =
    Math.min(
      currentFoodHealth,
      Math.max(
        0,
        feedingAntCount
      ) *
        depletionPerAntPerSecond *
        deltaSeconds
    );

  if (
    foodConsumed <=
      0
  ) {
    return Object.freeze({
      changed:
        preparedNode !==
          node,
      removed:
        false,
      node:
        preparedNode,
      foodConsumed:
        0
    });
  }

  const nextFoodHealth =
    Math.max(
      0,
      currentFoodHealth -
        foodConsumed
    );

  if (
    nextFoodHealth <=
      0
  ) {
    return Object.freeze({
      changed:
        true,
      removed:
        true,
      node:
        null,
      foodConsumed
    });
  }

  const baseStrength =
    resolveNaturalFoodSourceBaseStrength(
      preparedNode
    );

  const healthFraction =
    foodMaxHealth <=
      0
      ? 0
      : clampNumber(
          nextFoodHealth /
            foodMaxHealth,
          0,
          1
        );

  const nextNode =
    createEcologyNode({
      ...preparedNode,
      baseStrength,
      foodHealth:
        nextFoodHealth,
      foodMaxHealth,
      strength:
        baseStrength *
        healthFraction,
      depletionRadiusPx:
        normalisePositiveFiniteNumber(
          preparedNode?.depletionRadiusPx,
          generatorState.depletionRadiusPx ??
            DEFAULT_CRITTER_FOOD_SOURCE_DEPLETION_RADIUS_PX
        ),
      depletionPerAntPerSecond,
      updatedAt:
        currentTime,
      metadata: {
        ...normalisePlainObject(
          preparedNode?.metadata
        ),
        lastFeedingAntCount:
          feedingAntCount,
        lastFoodConsumed:
          foodConsumed,
        lastFedAt:
          currentTime
      }
    });

  return Object.freeze({
    changed:
      true,
    removed:
      false,
    node:
      nextNode ??
      preparedNode,
    foodConsumed
  });
}

function resolveNaturalFoodSourceBaseStrength(
  node
) {
  return normalisePositiveFiniteNumber(
    node?.baseStrength ??
    node?.initialStrength ??
    node?.attractionStrength,
    Math.abs(
      normalisePositiveFiniteNumber(
        node?.strength,
        1
      )
    )
  );
}

function countFeedingAntsForNaturalFoodSource({
  node,
  runtime,
  generatorState
}) {
  const critters =
    collectRuntimeCrittersForNaturalFoodSourceDepletion(
      runtime
    );

  if (
    critters.length ===
      0
  ) {
    return 0;
  }

  const depletionRadiusPx =
    normalisePositiveFiniteNumber(
      node?.depletionRadiusPx,
      generatorState.depletionRadiusPx ??
        DEFAULT_CRITTER_FOOD_SOURCE_DEPLETION_RADIUS_PX
    );

  const nodeX =
    Number(
      node?.x
    );

  const nodeY =
    Number(
      node?.y
    );

  if (
    !Number.isFinite(
      nodeX
    ) ||
    !Number.isFinite(
      nodeY
    ) ||
    depletionRadiusPx <=
      0
  ) {
    return 0;
  }

  return critters.filter(
    (critter) =>
      isCritterEligibleToDepleteNaturalFoodSource(
        critter,
        node,
        generatorState
      ) &&
      isCritterWithinNaturalFoodSourceFeedingRadius(
        critter,
        nodeX,
        nodeY,
        depletionRadiusPx
      ) &&
      doesEcologyNodeMatchLevel({
        node,
        critterLevel: resolveNaturalFoodSourceCritterLevel(critter, runtime)
      })
  ).length;
}

/** Use explicit critter metadata first, then its owning population's level. */
function resolveNaturalFoodSourceCritterLevel(critter, runtime) {
  const level = critter?.populationLevel ?? critter?.level;
  if (level !== null && level !== undefined) return level;
  const populationId = resolveCritterPopulationIdForNaturalFoodSource(critter);
  const population = critter?.population ??
    collectRuntimePopulationsForNaturalFoodSourceDensity(runtime).find(candidate =>
      (populationId && normaliseOptionalIdentifier(candidate.id ?? candidate.populationId ??
        candidate.configuration?.id ?? candidate.configuration?.populationId) === populationId) ||
      (Array.isArray(candidate.critters) && candidate.critters.includes(critter))
    );
  return population?.populationLevel ?? population?.level ??
    population?.environment?.populationLevel ?? population?.environment?.level ?? null;
}

function collectRuntimeCrittersForNaturalFoodSourceDepletion(
  runtime
) {
  if (
    !runtime ||
    typeof runtime !==
      "object"
  ) {
    return [];
  }

  if (
    Array.isArray(
      runtime.critters
    )
  ) {
    return runtime.critters.filter(
      (critter) =>
        critter &&
        typeof critter ===
          "object" &&
        !Array.isArray(
          critter
        )
    );
  }

  return collectRuntimePopulationsForNaturalFoodSourceDensity(
    runtime
  ).flatMap(
    (population) =>
      Array.isArray(
        population?.critters
      )
        ? population.critters
        : []
  ).filter(
    (critter) =>
      critter &&
      typeof critter ===
        "object" &&
      !Array.isArray(
        critter
      )
  );
}

function isCritterEligibleToDepleteNaturalFoodSource(
  critter,
  node,
  generatorState
) {
  return Boolean(
    isCritterLivingForNaturalFoodSourceDensity(
      critter
    ) &&
    doesNaturalFoodSourceTargetType(
      resolveCritterTypeIdForNaturalFoodSourceDensity(
        critter
      ),
      generatorState
    ) &&
    doesIdentifierListAllowNaturalFoodSourceValue(
      node?.populationIds,
      resolveCritterPopulationIdForNaturalFoodSource(
        critter
      )
    ) &&
    doesIdentifierListAllowNaturalFoodSourceValue(
      node?.typeIds,
      resolveCritterTypeIdForNaturalFoodSourceDensity(
        critter
      )
    ) &&
    doesIdentifierListAllowNaturalFoodSourceValue(
      node?.presetIds,
      resolveCritterPresetIdForNaturalFoodSource(
        critter
      )
    )
  );
}

function isCritterWithinNaturalFoodSourceFeedingRadius(
  critter,
  nodeX,
  nodeY,
  depletionRadiusPx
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
    !Number.isFinite(
      x
    ) ||
    !Number.isFinite(
      y
    )
  ) {
    return false;
  }

  return Math.hypot(
    x -
      nodeX,
    y -
      nodeY
  ) <=
    depletionRadiusPx;
}

function resolveCritterPopulationIdForNaturalFoodSource(
  critter
) {
  return normaliseOptionalIdentifier(
    critter?.populationId ??
    critter?.populationEntryId ??
    critter?.population?.id ??
    critter?.population?.populationId
  );
}

function resolveCritterPresetIdForNaturalFoodSource(
  critter
) {
  return normaliseOptionalIdentifier(
    critter?.presetId ??
    critter?.preset?.id
  );
}

function doesIdentifierListAllowNaturalFoodSourceValue(
  values,
  value
) {
  if (
    !Array.isArray(
      values
    ) ||
    values.length ===
      0
  ) {
    return true;
  }

  const identifier =
    normaliseOptionalIdentifier(
      value
    );

  if (!identifier) {
    return false;
  }

  return values.some(
    (candidate) =>
      normaliseOptionalIdentifier(
        candidate
      ) ===
        identifier
  );
}

function createNaturalFoodSourceHealthSummary(
  nodes,
  generatorState
) {
  const naturalNodes =
    Array.isArray(
      nodes
    )
      ? nodes.filter(
          (node) =>
            isNaturalFoodSourceNode(
              node,
              generatorState.sourceId
            )
        )
      : [];

  let totalFoodHealth =
    0;

  let totalFoodMaxHealth =
    0;

  let healthNodeCount =
    0;

  for (const node of naturalNodes) {
    const foodMaxHealth =
      normaliseNullablePositiveFiniteNumber(
        node?.foodMaxHealth
      );

    const foodHealth =
      normaliseNullableNonNegativeFiniteNumber(
        node?.foodHealth
      );

    if (
      foodMaxHealth ===
        null ||
      foodHealth ===
        null
    ) {
      continue;
    }

    totalFoodHealth +=
      Math.min(
        foodHealth,
        foodMaxHealth
      );

    totalFoodMaxHealth +=
      foodMaxHealth;

    healthNodeCount +=
      1;
  }

  return Object.freeze({
    nodeCount:
      naturalNodes.length,
    healthNodeCount,
    totalFoodHealth,
    totalFoodMaxHealth,
    foodFraction:
      totalFoodMaxHealth > 0
        ? totalFoodHealth /
          totalFoodMaxHealth
        : null
  });
}

function normaliseNullablePositiveFiniteNumber(
  value
) {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return null;
  }

  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  ) &&
    numericValue >
      0
    ? numericValue
    : null;
}

function normaliseNullableNonNegativeFiniteNumber(
  value
) {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return null;
  }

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
    : null;
}

function clampNumber(
  value,
  minimum,
  maximum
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
    return minimum;
  }

  return Math.min(
    maximum,
    Math.max(
      minimum,
      numericValue
    )
  );
}

function resolveSceneNaturalFoodSourceGeneratorConfiguration(
  sceneConfiguration
) {
  const configuration =
    sceneConfiguration?.configuration ??
    sceneConfiguration ??
    null;

  const sceneEnabled =
    configuration?.enabled ??
    sceneConfiguration?.enabled;

  const mode =
    normaliseNaturalFoodSourceMode(
      configuration?.naturalFoodSourceMode ??
      sceneConfiguration?.naturalFoodSourceMode,
      DEFAULT_CRITTER_NATURAL_FOOD_SOURCE_MODE
    );

  if (
    sceneEnabled ===
      false ||
    mode ===
      CRITTER_NATURAL_FOOD_SOURCE_MODES.OFF
  ) {
    return Object.freeze({
      enabled:
        false,
      mode:
        CRITTER_NATURAL_FOOD_SOURCE_MODES.OFF,
      populationIds:
        Object.freeze([]),
      typeIds:
        Object.freeze([
          "ant"
        ])
    });
  }

  const profile =
    CRITTER_NATURAL_FOOD_SOURCE_MODE_PROFILES[
      mode
    ] ??
    null;

  if (!profile) {
    return Object.freeze({
      enabled:
        false,
      mode:
        CRITTER_NATURAL_FOOD_SOURCE_MODES.OFF,
      populationIds:
        Object.freeze([]),
      typeIds:
        Object.freeze([
          "ant"
        ])
    });
  }

  return Object.freeze({
    ...profile,
    enabled:
      true,
    mode,
    populationIds:
      Object.freeze([]),
    typeIds:
      Object.freeze([
        "ant"
      ])
  });
}



function refreshNaturalFoodSourceDensity(
  generatorState,
  options = {}
) {
  const previousDensitySourceCount =
    generatorState.densitySourceCount;

  const densitySourceCount =
    resolveNaturalFoodSourceDensityCount(
      generatorState,
      options
    );

  generatorState.densitySourceCount =
    densitySourceCount;

  return previousDensitySourceCount !==
    generatorState.densitySourceCount;
}


function resolveNaturalFoodSourceDensityCount(
  generatorState,
  options = {}
) {
  const explicitCount =
    normaliseNullableNonNegativeInteger(
      options.renderedAntCount ??
      options.antCount ??
      options.densitySourceCount ??
      options.critterCount
    );

  if (explicitCount !== null) {
    return explicitCount;
  }

  const runtimeCount =
    countRuntimeCrittersForNaturalFoodSourceDensity(
      options.runtime,
      generatorState
    );

  if (runtimeCount !== null) {
    return runtimeCount;
  }

  const populationCount =
    countPopulationCrittersForNaturalFoodSourceDensity(
      options.population ??
      options.activePopulation,
      generatorState
    );

  if (populationCount !== null) {
    return populationCount;
  }

  return 0;
}

function countRuntimeCrittersForNaturalFoodSourceDensity(
  runtime,
  generatorState
) {
  if (
    !runtime ||
    typeof runtime !==
      "object"
  ) {
    return null;
  }

  if (
    Array.isArray(
      runtime.critters
    )
  ) {
    return runtime.critters.filter(
      (critter) =>
        isCritterEligibleForNaturalFoodSourceDensity(
          critter,
          generatorState
        )
    ).length;
  }

  const populations =
    collectRuntimePopulationsForNaturalFoodSourceDensity(
      runtime
    );

  if (
    populations.length ===
      0
  ) {
    return null;
  }

  return populations.reduce(
    (total, population) =>
      total +
      (
        countPopulationCrittersForNaturalFoodSourceDensity(
          population,
          generatorState
        ) ??
        0
      ),
    0
  );
}

function countPopulationCrittersForNaturalFoodSourceDensity(
  population,
  generatorState
) {
  if (
    !population ||
    typeof population !==
      "object" ||
    Array.isArray(
      population
    )
  ) {
    return null;
  }

  if (
    !doesNaturalFoodSourceTargetType(
      resolvePopulationTypeIdForNaturalFoodSourceDensity(
        population
      ),
      generatorState
    )
  ) {
    return 0;
  }

  if (
    Array.isArray(
      population.critters
    )
  ) {
    return population.critters.filter(
      (critter) =>
        isCritterLivingForNaturalFoodSourceDensity(
          critter
        )
    ).length;
  }

  return normaliseNullableNonNegativeInteger(
    population.renderedPopulation ??
    population.requestedPopulation ??
    population.diagnostics?.renderedPopulation ??
    population.populationDiagnostics?.renderedPopulation
  );
}

function collectRuntimePopulationsForNaturalFoodSourceDensity(
  runtime
) {
  const candidates = [
    runtime?.populations
  ];

  const out = [];

  const seen =
    new Set();

  for (const candidate of candidates) {
    const values =
      candidate instanceof Map
        ? Array.from(
            candidate.values()
          )
        : Array.isArray(
            candidate
          )
          ? candidate
          : candidate &&
            typeof candidate ===
              "object"
            ? Object.values(
                candidate
              )
            : [];

    for (const value of values) {
      if (
        !value ||
        typeof value !==
          "object" ||
        Array.isArray(
          value
        )
      ) {
        continue;
      }

      const key =
        normaliseOptionalIdentifier(
          value.id ??
          value.populationId ??
          value.configuration?.id ??
          value.configuration?.populationId
        ) ??
        `population-${out.length}`;

      if (
        seen.has(
          key
        )
      ) {
        continue;
      }

      seen.add(
        key
      );

      out.push(
        value
      );
    }
  }

  return out;
}

function isCritterEligibleForNaturalFoodSourceDensity(
  critter,
  generatorState
) {
  return Boolean(
    critter &&
    typeof critter ===
      "object" &&
    !Array.isArray(
      critter
    ) &&
    isCritterLivingForNaturalFoodSourceDensity(
      critter
    ) &&
    doesNaturalFoodSourceTargetType(
      resolveCritterTypeIdForNaturalFoodSourceDensity(
        critter
      ),
      generatorState
    )
  );
}

function isCritterLivingForNaturalFoodSourceDensity(
  critter
) {
  if (
    !critter ||
    typeof critter !==
      "object"
  ) {
    return false;
  }

  if (critter.deathRecord || critter.clientDensitySuppressed === true) {
    return false;
  }

  const lifecycleState =
    normaliseOptionalIdentifier(
      critter.lifecycleState
    );

  if (
    lifecycleState &&
    lifecycleState !==
      "alive"
  ) {
    return false;
  }

  if (
    critter.behaviourSuppressed ===
      true &&
    critter.motionSuppressed ===
      true
  ) {
    return false;
  }

  return true;
}

function resolveCritterTypeIdForNaturalFoodSourceDensity(
  critter
) {
  return normaliseOptionalIdentifier(
    critter?.typeId ??
    critter?.critterType?.typeId ??
    critter?.preset?.typeId
  );
}

function resolvePopulationTypeIdForNaturalFoodSourceDensity(
  population
) {
  return normaliseOptionalIdentifier(
    population?.typeId ??
    population?.preset?.typeId ??
    population?.configuration?.typeId ??
    population?.configuration?.preset?.typeId
  );
}

function doesNaturalFoodSourceTargetType(
  typeId,
  generatorState
) {
  const targetTypes =
    Array.isArray(
      generatorState?.typeIds
    )
      ? generatorState.typeIds
      : [];

  if (
    targetTypes.length ===
      0
  ) {
    return true;
  }

  const identifier =
    normaliseOptionalIdentifier(
      typeId
    );

  return Boolean(
    identifier &&
    targetTypes.includes(
      identifier
    )
  );
}

function normaliseNullableNonNegativeInteger(
  value
) {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return null;
  }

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
    : null;
}

function createNaturalFoodSourceConfigurationSignature(
  configuration
) {
  return JSON.stringify({
    enabled:
      configuration?.enabled ===
        true,
    mode:
      configuration?.mode ??
      CRITTER_NATURAL_FOOD_SOURCE_MODES.OFF,
    maximumActiveNodes:
      configuration?.maximumActiveNodes ??
      null,
    spawnArea:
      configuration?.spawnArea ??
      null,
    spawnIntervalRangeMs:
      configuration?.spawnIntervalRangeMs ??
      null,
    lifetimeRangeMs:
      configuration?.lifetimeRangeMs ??
      null,
    radiusRangePx:
      configuration?.radiusRangePx ??
      null,
    strengthRange:
      configuration?.strengthRange ??
      null,
    foodHealthRange:
      configuration?.foodHealthRange ??
      null,
    depletionRadiusPx:
      configuration?.depletionRadiusPx ??
      null,
    depletionPerAntPerSecond:
      configuration?.depletionPerAntPerSecond ??
      null,
    populationIds:
      configuration?.populationIds ??
      [],
    typeIds:
      configuration?.typeIds ??
      []
  });
}

function normaliseNaturalFoodSourceMode(
  value,
  fallback
) {
  const identifier =
    normaliseOptionalIdentifier(
      value
    );

  return Object.values(
    CRITTER_NATURAL_FOOD_SOURCE_MODES
  ).includes(
    identifier
  )
    ? identifier
    : fallback;
}

function normaliseNullableTimestamp(
  value
) {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return null;
  }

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
    : null;
}

function normaliseTimestamp(
  value,
  fallback
) {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return fallback;
  }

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

function normalisePositiveFiniteNumber(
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
    numericValue >
      0
    ? numericValue
    : fallback;
}

function normaliseOptionalIdentifier(
  value
) {
  if (
    value === null ||
    value === undefined
  ) {
    return null;
  }

  const text =
    String(
      value
    ).trim();

  return text.length >
    0
    ? text
    : null;
}

function normalisePlainObject(
  value
) {
  return value &&
    typeof value ===
      "object" &&
    !Array.isArray(
      value
    )
    ? value
    : {};
}

function normaliseNaturalFoodSourceSpawnArea(
  value,
  fallback
) {
  const identifier =
    normaliseOptionalIdentifier(
      value
    );

  return Object.values(
    CRITTER_NATURAL_FOOD_SOURCE_SPAWN_AREAS
  ).includes(
    identifier
  )
    ? identifier
    : fallback;
}

function scheduleNextNaturalFoodSourceSpawn(
  generatorState,
  currentTime
) {
  generatorState.nextSpawnAt =
    currentTime +
    randomRangeValue(
      generatorState.spawnIntervalRangeMs
    );

  return generatorState.nextSpawnAt;
}

function randomRangeValue(
  range
) {
  const minimum =
    Number(
      Array.isArray(
        range
      )
        ? range[0]
        : 0
    );

  const maximum =
    Number(
      Array.isArray(
        range
      )
        ? range[1]
        : minimum
    );

  if (
    !Number.isFinite(
      minimum
    ) ||
    !Number.isFinite(
      maximum
    )
  ) {
    return 0;
  }

  if (
    maximum <=
      minimum
  ) {
    return minimum;
  }

  return minimum +
    (
      maximum -
        minimum
    ) *
    Math.random();
}

function sampleNaturalFoodSourcePoint({
  sceneRect,
  viewportBounds,
  spawnArea,
  radiusPx,
  isPointAllowed
}) {
  const sceneRectangle =
    normaliseRectangle(
      sceneRect
    );

  const viewportRectangle =
    normaliseRectangle(
      viewportBounds
    );

  const baseRectangle =
    resolveNaturalFoodSourceSpawnRectangle({
      sceneRectangle,
      viewportRectangle,
      spawnArea
    });

  if (!baseRectangle) {
    return null;
  }

  const rectangle =
    insetRectangle(
      baseRectangle,
      Math.max(
        0,
        Math.min(
          Number(
            radiusPx
          ) ||
          0,
          Math.min(
            baseRectangle.width,
            baseRectangle.height
          ) /
            3
        )
      )
    );

  for (
    let attempt = 0;
    attempt < 32;
    attempt += 1
  ) {
    const point =
      Object.freeze({
        x:
          rectangle.left +
          Math.random() *
            rectangle.width,

        y:
          rectangle.top +
          Math.random() *
            rectangle.height
      });

    if (
      isPointInsideRectangle(
        point,
        sceneRectangle
      ) &&
      isNaturalFoodSourcePointAllowed(
        isPointAllowed,
        point
      )
    ) {
      return point;
    }
  }

  return null;
}

function resolveNaturalFoodSourceSpawnRectangle({
  sceneRectangle,
  viewportRectangle,
  spawnArea
}) {
  if (
    spawnArea ===
      CRITTER_NATURAL_FOOD_SOURCE_SPAWN_AREAS.VIEWPORT
  ) {
    return intersectRectangles(
      viewportRectangle,
      sceneRectangle
    ) ??
      sceneRectangle ??
      viewportRectangle;
  }

  return sceneRectangle ??
    viewportRectangle;
}

function isNaturalFoodSourcePointInsideSceneBounds(
  point,
  sceneRect
) {
  return isPointInsideRectangle(
    point,
    normaliseRectangle(
      sceneRect
    )
  );
}

function isPointInsideRectangle(
  point,
  rectangle
) {
  if (!rectangle) {
    return true;
  }

  const x =
    Number(
      point?.x
    );

  const y =
    Number(
      point?.y
    );

  return Number.isFinite(
    x
  ) &&
    Number.isFinite(
      y
    ) &&
    x >=
      rectangle.left &&
    x <=
      rectangle.right &&
    y >=
      rectangle.top &&
    y <=
      rectangle.bottom;
}

function intersectRectangles(
  first,
  second
) {
  if (!first) {
    return second ??
      null;
  }

  if (!second) {
    return first;
  }

  const left =
    Math.max(
      first.left,
      second.left
    );

  const top =
    Math.max(
      first.top,
      second.top
    );

  const right =
    Math.min(
      first.right,
      second.right
    );

  const bottom =
    Math.min(
      first.bottom,
      second.bottom
    );

  if (
    right <=
      left ||
    bottom <=
      top
  ) {
    return null;
  }

  return Object.freeze({
    left,
    top,
    right,
    bottom,
    x:
      left,
    y:
      top,
    width:
      right -
      left,
    height:
      bottom -
      top
  });
}

function isNaturalFoodSourcePointAllowed(
  isPointAllowed,
  point
) {
  if (
    typeof isPointAllowed !==
      "function"
  ) {
    return true;
  }

  try {
    if (
      isPointAllowed(
        point
      ) ===
        true
    ) {
      return true;
    }
  } catch (_error) {
    // Try numeric call shape below.
  }

  try {
    return isPointAllowed(
      point.x,
      point.y
    ) ===
      true;
  } catch (_error) {
    return false;
  }
}

function normalisePoint(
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

  const x =
    Number(
      value.x ??
      value[0]
    );

  const y =
    Number(
      value.y ??
      value[1]
    );

  if (
    !Number.isFinite(
      x
    ) ||
    !Number.isFinite(
      y
    )
  ) {
    return null;
  }

  return Object.freeze({
    x,
    y
  });
}

function normaliseRectangle(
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

  const left =
    Number(
      value.left ??
      value.x
    );

  const top =
    Number(
      value.top ??
      value.y
    );

  const right =
    Number(
      value.right ??
      (
        left +
        Number(
          value.width
        )
      )
    );

  const bottom =
    Number(
      value.bottom ??
      (
        top +
        Number(
          value.height
        )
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
    ) ||
    right <=
      left ||
    bottom <=
      top
  ) {
    return null;
  }

  return Object.freeze({
    left,
    top,
    right,
    bottom,
    x:
      left,
    y:
      top,
    width:
      right -
      left,
    height:
      bottom -
      top
  });
}

function insetRectangle(
  rectangle,
  inset
) {
  if (
    inset <=
      0 ||
    rectangle.width <=
      inset *
        2 ||
    rectangle.height <=
      inset *
        2
  ) {
    return rectangle;
  }

  return Object.freeze({
    left:
      rectangle.left +
      inset,
    top:
      rectangle.top +
      inset,
    right:
      rectangle.right -
      inset,
    bottom:
      rectangle.bottom -
      inset,
    x:
      rectangle.left +
      inset,
    y:
      rectangle.top +
      inset,
    width:
      rectangle.width -
      inset *
        2,
    height:
      rectangle.height -
      inset *
        2
  });
}

function createNaturalFoodSourceNodeId({
  currentTime,
  ordinal
}) {
  return [
    "natural-ant-food",
    Math.round(
      currentTime
    ),
    ordinal
  ].join(
    "-"
  );
}

function isNaturalFoodSourceNode(
  node,
  sourceId
) {
  return Boolean(
    node &&
    typeof node ===
      "object" &&
    node.kind ===
      CRITTER_ECOLOGY_NODE_KINDS.FOOD &&
    node.polarity ===
      CRITTER_ECOLOGY_NODE_POLARITIES.ATTRACT &&
    (
      node.source ===
        sourceId ||
      node.metadata?.generator ===
        "ant-food-source" ||
      node.metadata?.natural ===
        true
    )
  );
}

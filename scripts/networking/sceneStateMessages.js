// scripts/networking/sceneStateMessages.js

import {
  BASE_CRITTER_LEVEL_ID,
  BASE_CRITTER_LEVEL_LABEL,
  CRITTER_LEVEL_PROVIDERS,
  DEFAULT_CRITTER_RENDER_DEPTH_BAND,
  DEFAULT_CRITTER_RENDER_LAYER_MODE,
  DEFAULT_CRITTER_RENDER_Z_INDEX,
  MODULE_ID
} from "../module/moduleConstants.js";

import {
  reportDiagnostic
} from "../diagnostics/diagnosticReporter.js";

import {
  applyDeathRecordToCritter
} from "../critterState/critterLifecycle.js";

import {
  getAmbientCrittersRuntime,
  requireAmbientCrittersRuntime
} from "../runtime/runtimeRegistry.js";

import {
  SOCKET_MESSAGE_TYPES,
  SQUASHING_SCENE_STATE_HOOK,
  createSocketMessage,
  dispatchSocketMessage,
  doesUserExist,
  emitSocketMessage,
  findLocallyRenderedCritter,
  getAuthoritativeActiveGM,
  getCurrentUserId,
  getSceneById,
  isAuthoritativeActiveGM,
  isMessageFromAuthoritativeGM,
  normaliseNonNegativeIntegerOrNull,
  normaliseRequiredIdentifier,
  normaliseTimestamp
} from "./socketShared.js";

import {
  applyAuthoritativeStatisticsSnapshot,
  normaliseStatisticsSnapshot,
  selectRecoveryStatistics,
  serialiseAuthoritativeStatistics
} from "./statisticsMessages.js";
import {ensureSceneStateRecovered, handleSceneStateRecoveryRequest,
  handleSceneStateRecoveryResponse} from "./sceneStateRecovery.js";
import {synchroniseRenderedSceneLifecycles} from "./sceneSnapshotRendering.js";

/**
 * Lifecycle, durability, respawn-seed, and statistics Scene snapshots.
 *
 * These snapshots do not include Ambient Critters Scene Configuration. Preset
 * and intensity flags already synchronise through Foundry Scene documents.
 */

/**
 * Resolve the runtime-owned squashing state service for Scene-state sockets.
 *
 * Scene-state synchronisation owns socket payload shape and local render-state
 * application. SquashingRuntimeStateService owns the lifecycle, death, progress,
 * request, and respawn-seed state stores those payloads read and mutate.
 *
 * @returns {object} Squashing runtime-state service.
 */
function getSquashingStateService() {
  const runtime =
    requireAmbientCrittersRuntime();

  const service =
    typeof runtime?.getSquashingStateService ===
      "function"
      ? runtime.getSquashingStateService()
      : null;

  if (
    !service ||
    typeof service !==
      "object"
  ) {
    throw new Error(
      `${MODULE_ID} | Squashing runtime-state service is unavailable for Scene-state sockets.`
    );
  }

  return service;
}

/**
 * Return the current runtime owner when available.
 *
 * Scene-state application may run while a Scene is not locally rendered. In that
 * case the authoritative state is still valid, but there is no current local
 * population to repaint.
 *
 * @returns {object|null} Runtime owner or null.
 */
function getCurrentRuntime() {
  return getAmbientCrittersRuntime();
}


/**
 * Request the complete authoritative lifecycle state for one Scene.
 *
 * @param {string} sceneId - Scene requiring authoritative state.
 * @returns {boolean} True when the request was dispatched or emitted.
 */
export function requestSquashingSceneState(
  sceneId
) {
  const validSceneId =
    normaliseRequiredIdentifier(
      sceneId
    );

  if (!validSceneId) {
    return false;
  }

  const currentUserId =
    getCurrentUserId();

  if (!currentUserId) {
    return false;
  }

  const authoritativeGM =
    getAuthoritativeActiveGM();

  if (!authoritativeGM) {
    reportDiagnostic({
      code:
        "scene-state.request.no-active-gm",
      severity:
        "warn",
      message:
        "Critter lifecycle state could not be requested because no active GM is available.",
      context: {
        sceneId:
          validSceneId,
        currentUserId
      },
      nextAction:
        "Open the world with an active GM client before requesting authoritative lifecycle state."
    });

    return false;
  }

  getSquashingStateService()
    .markLocalSquashingSceneUnsynchronised(
      validSceneId
    );

  const message =
    createSocketMessage(
      SOCKET_MESSAGE_TYPES.SCENE_STATE_REQUEST,
      {
        sceneId:
          validSceneId,

        requestingUserId:
          currentUserId
      }
    );

  if (
    authoritativeGM.id ===
    currentUserId
  ) {
    dispatchSocketMessage(
      message
    );
  } else {
    emitSocketMessage(
      message
    );
  }

  return true;
}

/**
 * Return whether this client has received a complete authoritative lifecycle
 * snapshot for one Scene.
 *
 * @param {string} sceneId - Scene identifier.
 * @returns {boolean} True after a full snapshot has been applied.
 */
export function isSquashingSceneSynchronised(
  sceneId
) {
  const validSceneId =
    normaliseRequiredIdentifier(
      sceneId
    );

  if (!validSceneId) {
    return false;
  }

  return (
    getSquashingStateService()
      .getOrCreateLocalSquashingSceneState(
        validSceneId
      )
      .synchronised ===
    true
  );
}

/** Recover once per Scene before a fresh authority serves snapshots or hits. */
export function ensureAuthoritativeSceneStateRecovered(sceneId) {
  return ensureSceneStateRecovered(sceneId, {
    runtime: getCurrentRuntime(), takeSnapshot: createRecoverySnapshot,
    normaliseSnapshot: normaliseSceneStatePayload,
    applySnapshot: snapshot => applySceneStateSnapshot({...snapshot, statistics: selectRecoveryStatistics(snapshot.statistics)})
  });
}

function createRecoverySnapshot(sceneId, targetUserId) {
  const service = getSquashingStateService();
  let snapshot = service.createSquashingSceneSnapshot(sceneId, "authoritative");
  const local = service.getLocalSquashingSceneState?.(sceneId);
  if (local && local.revision > snapshot.revision) snapshot = service.createSquashingSceneSnapshot(sceneId, "local");
  return {...snapshot, targetUserId, synchronisedAt: Date.now(), statistics: serialiseAuthoritativeStatistics()};
}

export function handleSceneStateRecoveryRequestMessage(message) {
  handleSceneStateRecoveryRequest(message, createRecoverySnapshot);
}

export function handleSceneStateRecoveryResponseMessage(message) {
  handleSceneStateRecoveryResponse(message);
}

/**
 * Respond to a complete Scene-state request on the authoritative active GM.
 *
 * @param {object} message - Scene-state request message.
 */
export function handleSceneStateRequestMessage(
  message
) {
  if (!isAuthoritativeActiveGM()) {
    return;
  }

  const request =
    normaliseSceneStateRequestPayload(
      message.payload
    );

  if (!request) {
    return;
  }

  if (
    message.senderUserId !==
    request.requestingUserId ||
    !doesUserExist(
      request.requestingUserId
    ) ||
    !getSceneById(
      request.sceneId
    )
  ) {
    return;
  }

  const recovery = ensureAuthoritativeSceneStateRecovered(request.sceneId);
  if (recovery) {
    void recovery.then(ready => {if (ready && isAuthoritativeActiveGM()) respondToSceneStateRequest(request);});
    return;
  }
  respondToSceneStateRequest(request);
}

function respondToSceneStateRequest(request) {
  const snapshot =
    getSquashingStateService()
      .createSquashingSceneSnapshot(
        request.sceneId,
        "authoritative"
      );

  const response =
    createSocketMessage(
      SOCKET_MESSAGE_TYPES.SCENE_STATE,
      {
        ...snapshot,

        targetUserId:
          request.requestingUserId,

        synchronisedAt:
          Date.now(),

        statistics:
          serialiseAuthoritativeStatistics(),

        rendering:
          createSceneRenderingSnapshot(
            request.sceneId
          ),

        level:
          createSceneLevelSnapshot(
            request.sceneId
          )
      }
    );

  if (
    request.requestingUserId ===
    getCurrentUserId()
  ) {
    dispatchSocketMessage(
      response
    );
  }

  emitSocketMessage(
    response
  );
}

/**
 * Replace this client's local Scene lifecycle state with an authoritative
 * snapshot.
 *
 * @param {object} message - Scene-state response.
 */
export function handleSceneStateMessage(
  message
) {
  if (
    !isMessageFromAuthoritativeGM(
      message
    )
  ) {
    return;
  }

  const snapshot =
    normaliseSceneStatePayload(
      message.payload
    );

  if (!snapshot) {
    return;
  }

  applySceneStateSnapshot(snapshot);
}

function applySceneStateSnapshot(snapshot) {
  if (
    snapshot.targetUserId !==
    getCurrentUserId()
  ) {
    return false;
  }

  const squashingStateService =
    getSquashingStateService();

  const applied =
    squashingStateService
      .applyLocalSquashingSceneSnapshot({
        sceneId:
          snapshot.sceneId,

        revision:
          snapshot.revision,

        critterDeaths:
          snapshot.critterDeaths,

        critterLifecycles:
          snapshot.critterLifecycles,

        critterRespawnSeeds:
          snapshot.critterRespawnSeeds,

        critterSquishProgress:
          snapshot.critterSquishProgress,

        generatedAt:
          snapshot.synchronisedAt
      });

  if (!applied) {
    return false;
  }

  const localSceneState =
    squashingStateService
      .getOrCreateLocalSquashingSceneState(
        snapshot.sceneId
      );

  clearResolvedPendingRequests(
    snapshot.sceneId,
    localSceneState,
    squashingStateService
  );

  const snapshotRuntime = getCurrentRuntime();
  const snapshotGeneration = snapshotRuntime?.generationId;
  const alignRenderedState = () => {
    if (getCurrentRuntime() !== snapshotRuntime || snapshotRuntime?.generationId !== snapshotGeneration ||
        (squashingStateService.getLocalSquashingSceneState &&
         squashingStateService.getLocalSquashingSceneState(snapshot.sceneId) !== localSceneState)) return;
    applySceneSquishProgressToCurrentPopulation(
      snapshot.sceneId,
      localSceneState.critterSquishProgress
    );

    applySceneDeathsToCurrentPopulation(
      snapshot.sceneId,
      localSceneState.critterDeaths
    );
  };
  const renderedSync = synchroniseRenderedSceneLifecycles(snapshotRuntime, localSceneState);
  if (renderedSync?.then) void renderedSync.then(alignRenderedState);
  else alignRenderedState();

  if (
    globalThis.game?.user?.isGM ===
    true
  ) {
    mirrorSceneSnapshotIntoAuthoritativeState(
      snapshot,
      localSceneState,
      squashingStateService
    );
  }

  globalThis.Hooks?.callAll?.(
    SQUASHING_SCENE_STATE_HOOK,
    {
      sceneId:
        snapshot.sceneId,

      revision:
        snapshot.revision,

      critterDeaths:
        new Map(
          localSceneState.critterDeaths
        ),

      critterLifecycles:
        new Map(
          localSceneState.critterLifecycles
        ),

      critterRespawnSeeds:
        new Map(
          localSceneState.critterRespawnSeeds
        ),

      critterSquishProgress:
        new Map(
          localSceneState.critterSquishProgress
        ),

      synchronisedAt:
        snapshot.synchronisedAt,

      statistics:
        snapshot.statistics,

      rendering:
        snapshot.rendering,

      level:
        snapshot.level
    }
  );
  return true;
}

/**
 * Apply one death record to a matching local critter state.
 *
 * @param {object} deathRecord - Valid death record.
 */
function applyDeathToMatchingLocalCritter(
  deathRecord
) {
  const critter =
    findLocallyRenderedCritter(
      deathRecord.sceneId,
      deathRecord.critterId
    );

  if (!critter) {
    return;
  }

  try {
    applyDeathRecordToCritter(
      critter,
      deathRecord,
      Date.now()
    );
  } catch (error) {
    reportDiagnostic({
      code:
        "scene-state.local-death-state-apply-failed",
      severity:
        "warn",
      message:
        `Local death state could not be applied to "${deathRecord.critterId}".`,
      context: {
        sceneId:
          deathRecord.sceneId ?? null,
        critterId:
          deathRecord.critterId ?? null,
        lifecycle:
          deathRecord.lifecycle ?? null
      },
      nextAction:
        "Rebuild or reload the Scene if the local critter remains visible after synchronising Scene state.",
      error
    });
  }
}

/**
 * Restore current durability progress on the active rendered population.
 *
 * Every matching critter is first reset to zero so a complete authoritative
 * snapshot cannot leave stale progress on critters whose records were removed.
 *
 * @param {string} sceneId - Active Scene identifier.
 * @param {Map<string, object>} progressRecords - Current progress records.
 */
function applySceneSquishProgressToCurrentPopulation(
  sceneId,
  progressRecords
) {
  const currentRuntime =
    getCurrentRuntime();

  if (
    !currentRuntime ||
    currentRuntime.sceneId !==
      sceneId ||
    !Array.isArray(
      currentRuntime.critters
    )
  ) {
    return;
  }

  for (
    const critter of
    currentRuntime.critters
  ) {
    if (!critter) {
      continue;
    }

    critter.squishProgress =
      0;

    const progressRecord =
      progressRecords instanceof Map
        ? progressRecords.get(
            critter.id
          )
        : null;

    if (
      progressRecord &&
      progressRecord.lifecycle ===
        Number(
          critter.lifecycle
        )
    ) {
      critter.squishProgress =
        progressRecord.progress;
    }
  }
}

/**
 * Apply all current Scene death records to matching rendered critters.
 *
 * @param {string} sceneId - Active Scene identifier.
 * @param {Map<string, object>} deathRecords - Active death records.
 */
function applySceneDeathsToCurrentPopulation(
  sceneId,
  deathRecords
) {
  if (!(deathRecords instanceof Map)) {
    return;
  }

  for (
    const deathRecord of
    deathRecords.values()
  ) {
    applyDeathToMatchingLocalCritter(
      deathRecord
    );
  }
}

/**
 * Mirror a complete normalised Scene snapshot into backup-GM state.
 *
 * @param {object} snapshot - Normalised snapshot.
 * @param {object} localSceneState - Already validated local state.
 */
function mirrorSceneSnapshotIntoAuthoritativeState(
  snapshot,
  localSceneState,
  squashingStateService
) {
  if (
    !squashingStateService ||
    typeof squashingStateService
      .mirrorLocalSceneStateIntoAuthoritativeState !==
      "function"
  ) {
    return;
  }

  const mirrored =
    squashingStateService
      .mirrorLocalSceneStateIntoAuthoritativeState(
        snapshot,
        localSceneState
      );

  if (mirrored !== true) {
    return;
  }

  applyAuthoritativeStatisticsSnapshot(
    snapshot.statistics
  );
}

/**
 * Clear pending requests resolved or invalidated by a complete Scene snapshot.
 *
 * @param {string} sceneId - Synchronised Scene.
 * @param {object} sceneState - Valid local Scene state.
 */
function clearResolvedPendingRequests(
  sceneId,
  sceneState,
  squashingStateService
) {
  if (
    !squashingStateService ||
    typeof squashingStateService
      .clearResolvedPendingRequestsForSceneState !==
      "function"
  ) {
    return;
  }

  squashingStateService
    .clearResolvedPendingRequestsForSceneState(
      sceneId,
      sceneState
    );
}

/**
 * Normalise one Scene-state request.
 *
 * @param {unknown} payload - Candidate payload.
 * @returns {object|null} Normalised request.
 */

function createSceneRenderingSnapshot(
  sceneId
) {
  const runtime =
    getCurrentRuntime();

  if (
    runtime?.sceneId !==
      sceneId
  ) {
    return normaliseSceneRenderingSnapshot(
      null
    );
  }

  return normaliseSceneRenderingSnapshot({
    renderLayerMode:
      runtime.populationRenderLayerMode ??
      runtime.renderLayerMode,
    renderDepthBand:
      runtime.populationRenderDepthBand ??
      runtime.renderDepthBand,
    baseZIndex:
      runtime.populationRenderZIndex ??
      runtime.renderPolicy?.baseZIndex ??
      runtime.renderZIndex
  });
}

function createSceneLevelSnapshot(
  sceneId
) {
  const runtime =
    getCurrentRuntime();

  if (
    runtime?.sceneId !==
      sceneId
  ) {
    return normaliseSceneLevelSnapshot(
      null
    );
  }

  return normaliseSceneLevelSnapshot(
    runtime.populationLevel ??
    runtime.levelAwareness?.populationLevel ??
    runtime.levelAwareness
  );
}

function normaliseSceneRenderingSnapshot(
  value
) {
  const candidate =
    value &&
    typeof value ===
      "object" &&
    !Array.isArray(
      value
    )
      ? value
      : {};

  return Object.freeze({
    renderLayerMode:
      normaliseSceneStateIdentifier(
        candidate.renderLayerMode ??
        candidate.layerMode,
        DEFAULT_CRITTER_RENDER_LAYER_MODE
      ),
    renderDepthBand:
      normaliseSceneStateIdentifier(
        candidate.renderDepthBand ??
        candidate.depthBand,
        DEFAULT_CRITTER_RENDER_DEPTH_BAND
      ),
    baseZIndex:
      normaliseSceneStateFiniteNumber(
        candidate.baseZIndex ??
        candidate.zIndex,
        DEFAULT_CRITTER_RENDER_Z_INDEX
      )
  });
}

function normaliseSceneLevelSnapshot(
  value
) {
  const candidate =
    value &&
    typeof value ===
      "object" &&
    !Array.isArray(
      value
    )
      ? value
      : {};

  const provider =
    normaliseSceneStateIdentifier(
      candidate.provider ??
      candidate.levelProvider,
      CRITTER_LEVEL_PROVIDERS.BASE
    );

  return Object.freeze({
    provider,
    levelProvider:
      provider,
    levelId:
      normaliseSceneStateIdentifier(
        candidate.levelId,
        BASE_CRITTER_LEVEL_ID
      ),
    levelLabel:
      normaliseSceneStateIdentifier(
        candidate.levelLabel,
        BASE_CRITTER_LEVEL_LABEL
      ),
    elevationBand:
      normaliseSceneStateElevationBand(
        candidate.elevationBand
      )
  });
}

function normaliseSceneStateElevationBand(
  value
) {
  const candidate =
    value &&
    typeof value ===
      "object" &&
    !Array.isArray(
      value
    )
      ? value
      : {};

  const bottom =
    normaliseSceneStateElevationBoundary(
      candidate.bottom,
      -Infinity
    );

  const top =
    normaliseSceneStateElevationBoundary(
      candidate.top,
      Infinity
    );

  return Object.freeze({
    bottom:
      Math.min(
        bottom,
        top
      ),
    top:
      Math.max(
        bottom,
        top
      )
  });
}

function normaliseSceneStateElevationBoundary(
  value,
  fallback
) {
  if (
    value ===
      Infinity ||
    value ===
      -Infinity
  ) {
    return value;
  }

  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  )
    ? numericValue
    : fallback;
}

function normaliseSceneStateIdentifier(
  value,
  fallback
) {
  if (
    typeof value ===
      "string"
  ) {
    const trimmed =
      value.trim();

    if (
      trimmed.length >
        0
    ) {
      return trimmed;
    }
  }

  return fallback;
}

function normaliseSceneStateFiniteNumber(
  value,
  fallback
) {
  const numericValue =
    Number(
      value
    );

  return Number.isFinite(
    numericValue
  )
    ? numericValue
    : fallback;
}

function normaliseSceneStateRequestPayload(
  payload
) {
  if (
    !payload ||
    typeof payload !==
      "object"
  ) {
    return null;
  }

  const sceneId =
    normaliseRequiredIdentifier(
      payload.sceneId
    );

  const requestingUserId =
    normaliseRequiredIdentifier(
      payload.requestingUserId
    );

  if (
    !sceneId ||
    !requestingUserId
  ) {
    return null;
  }

  return {
    sceneId,
    requestingUserId
  };
}

/**
 * Normalise one complete Scene-state payload.
 *
 * Collection details are validated by
 * applyLocalSquashingSceneSnapshot().
 *
 * @param {unknown} payload - Candidate payload.
 * @returns {object|null} Normalised snapshot.
 */
function normaliseSceneStatePayload(
  payload
) {
  if (
    !payload ||
    typeof payload !==
      "object"
  ) {
    return null;
  }

  const sceneId =
    normaliseRequiredIdentifier(
      payload.sceneId
    );

  const targetUserId =
    normaliseRequiredIdentifier(
      payload.targetUserId
    );

  const revision =
    normaliseNonNegativeIntegerOrNull(
      payload.revision
    );

  if (
    !sceneId ||
    !targetUserId ||
    revision ===
      null
  ) {
    return null;
  }

  return {
    sceneId,
    targetUserId,
    revision,

    critterDeaths:
      payload.critterDeaths ??
      [],

    critterLifecycles:
      payload.critterLifecycles ??
      [],

    critterRespawnSeeds:
      payload.critterRespawnSeeds ??
      [],

    critterSquishProgress:
      payload.critterSquishProgress ??
      [],

    rendering:
      normaliseSceneRenderingSnapshot(
        payload.rendering
      ),

    level:
      normaliseSceneLevelSnapshot(
        payload.level
      ),

    synchronisedAt:
      normaliseTimestamp(
        payload.synchronisedAt ??
        payload.generatedAt
      ),

    statistics:
      normaliseStatisticsSnapshot(
        payload.statistics
      )
  };
}

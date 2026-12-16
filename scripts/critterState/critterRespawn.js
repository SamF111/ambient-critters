// scripts/critterState/critterRespawn.js

import {
  MODULE_ID,
  MODULE_TITLE
} from "../module/moduleConstants.js";

import {
  reportDiagnostic
} from "../diagnostics/diagnosticReporter.js";

import {
  getSceneRect
} from "../foundry/foundryCompatibility.js";

import {
  applyDeathRecordToCritter,
  createCritterRespawnRecord,
  isDeathRecordExpired,
  isRespawnRecordCurrentForCritter,
  normaliseCritterDeathRecord,
  normaliseCritterRespawnRecord,
  prepareCritterForRespawn,
  validateLifecycleNumber
} from "./critterLifecycle.js";

import {
  getCritterType
} from "../critters/registry/critterTypeRegistry.js";

import {
  requireAmbientCrittersRuntime
} from "../runtime/runtimeRegistry.js";

import {
  broadcastCritterRespawn,
  CRITTER_RESPAWN_CONFIRMED_HOOK,
  SQUASHING_RESET_RECEIVED_HOOK
} from "../networking/socketController.js";

import {
  clearCritterWebCaptureRuntimeState,
  getCritterWebCaptureService
} from "../integrations/dynamicWebs/CritterWebCaptureService.js";

/**
 * Frequency of authoritative death-record scanning.
 *
 * The fade itself remains timestamp-driven in animation.js. This interval only
 * determines how quickly the authoritative GM notices that a fade has
 * completed and broadcasts the replacement lifecycle.
 */
const RESPAWN_MONITOR_INTERVAL_MS =
  250;

/**
 * Delay between attempts to rebroadcast one committed respawn event.
 *
 * Authoritative state is updated before broadcasting. A failed socket emit is
 * retained here and retried using the exact same lifecycle and respawn seed.
 */
const RESPAWN_BROADCAST_RETRY_INTERVAL_MS =
  1000;

/**
 * Maximum number of locally remembered successful respawn records.
 *
 * Lifecycle validation already prevents stale records from being applied.
 * This bounded history avoids repeating the more expensive reset path when
 * duplicate socket messages arrive.
 */
const MAXIMUM_REMEMBERED_RESPAWNS =
  2000;

/**
 * Hook emitted after a rendered local critter has successfully entered its new
 * lifecycle.
 *
 * Other modules may listen for this without depending on respawn.js directly.
 */
export const CRITTER_RESPAWN_APPLIED_HOOK =
  `${MODULE_ID}.critterRespawnApplied`;

/**
 * Prevent duplicate hook registration.
 */
let respawnHooksRegistered =
  false;

/**
 * Handle returned by setInterval().
 */
let respawnMonitorHandle =
  null;

/**
 * Prevent overlapping authoritative scans.
 *
 * The current implementation is synchronous, but the guard protects the
 * function if future socket or persistence work introduces asynchronous
 * behaviour.
 */
let authoritativeScanInProgress =
  false;

/**
 * Fallback sequence used when crypto.randomUUID() is unavailable.
 */
let fallbackRespawnSequence =
  1;

/**
 * Authoritative respawns that have been committed to runtime state but have
 * not yet been broadcast successfully.
 *
 * Key:
 *
 *     sceneId:critterId:previousLifecycle
 *
 * Value:
 *
 * {
 *   confirmation,
 *   attempts,
 *   lastAttemptAt
 * }
 */
const pendingAuthoritativeRespawns =
  new Map();

/**
 * Respawns currently being constructed by the authoritative scanner.
 *
 * This prevents re-entrant processing of the same death lifecycle.
 */
const authoritativeRespawnsInProgress =
  new Set();

/**
 * Bounded local history of successfully applied respawn records.
 */
const appliedRespawnKeys =
  new Set();

const appliedRespawnKeyQueue = [];

/**
 * Warning messages already written to the console.
 *
 * The monitor runs repeatedly, so malformed runtime state must not generate
 * the same warning four times per second.
 */
const emittedWarningKeys =
  new Set();

/**
 * Register hooks used by the respawn system.
 *
 * Registration is idempotent.
 *
 * socket.js should emit CRITTER_RESPAWN_CONFIRMED_HOOK only after it has:
 *
 * - Validated the socket payload.
 * - Updated local Scene lifecycle Maps.
 * - Mirrored the event into connected backup GM state.
 *
 * @returns {boolean} True when hooks were registered by this call.
 */
export function registerRespawnHooks() {
  if (respawnHooksRegistered) {
    return false;
  }

  const hooks =
    globalThis.Hooks;

  if (
    !hooks ||
    typeof hooks.on !==
      "function"
  ) {
    throw new Error(
      `${MODULE_TITLE} | Foundry Hooks are unavailable during respawn registration.`
    );
  }

  respawnHooksRegistered =
    true;

  hooks.on(
    CRITTER_RESPAWN_CONFIRMED_HOOK,
    handleConfirmedRespawnHook
  );

  hooks.on(
    SQUASHING_RESET_RECEIVED_HOOK,
    handleSquashingReset
  );

  console.log(
    `${MODULE_ID} | Respawn hooks registered.`
  );

  return true;
}

/**
 * Start the authoritative respawn monitor.
 *
 * Every connected GM may run the lightweight interval. Only the
 * deterministically elected authoritative active GM processes records.
 *
 * This allows another connected GM to take over automatically on the next
 * interval when the previous authority disconnects.
 *
 * Ordinary players do not need a monitor.
 *
 * @returns {boolean} True when a monitor was started.
 */
export function startAuthoritativeRespawnMonitor() {
  if (respawnMonitorHandle !== null) {
    return false;
  }

  if (
    globalThis.game?.user?.isGM !==
    true
  ) {
    return false;
  }

  const setIntervalFunction =
    globalThis.setInterval;

  if (
    typeof setIntervalFunction !==
      "function"
  ) {
    throw new Error(
      `${MODULE_TITLE} | setInterval is unavailable for the respawn monitor.`
    );
  }

  respawnMonitorHandle =
    setIntervalFunction(
      runAuthoritativeRespawnMonitorSafely,
      RESPAWN_MONITOR_INTERVAL_MS
    );

  /**
   * Process already-expired records immediately rather than waiting for the
   * first interval.
   */
  runAuthoritativeRespawnMonitorSafely();

  console.log(
    `${MODULE_ID} | Authoritative respawn monitor started.`
  );

  return true;
}

/**
 * Stop the authoritative respawn monitor.
 *
 * Stopping the timer does not clear runtime lifecycle state. This is important
 * during temporary module shutdown and page unload.
 *
 * @returns {boolean} True when an active monitor was stopped.
 */
export function stopAuthoritativeRespawnMonitor() {
  if (respawnMonitorHandle === null) {
    return false;
  }

  const clearIntervalFunction =
    globalThis.clearInterval;

  if (
    typeof clearIntervalFunction ===
      "function"
  ) {
    clearIntervalFunction(
      respawnMonitorHandle
    );
  }

  respawnMonitorHandle =
    null;

  return true;
}

/**
 * Scan every authoritative Scene death Map and create respawn records for
 * expired lifecycles.
 *
 * This function does not depend on the currently viewed canvas Scene.
 * Critters may therefore complete death and respawn while no GM is viewing
 * their Scene.
 *
 * Processing order:
 *
 * 1. Retry previously committed broadcasts.
 * 2. Inspect every authoritative Scene.
 * 3. Ignore deaths whose fade has not expired.
 * 4. Validate that the death still matches the authoritative lifecycle.
 * 5. Increment the lifecycle exactly once.
 * 6. Generate one authoritative respawn seed.
 * 7. Remove the active death record and old durability progress.
 * 8. Commit the fresh lifecycle and respawn seed.
 * 9. Increment the Scene revision.
 * 10. Broadcast the confirmed zero-progress lifecycle.
 *
 * @param {number} [currentTime=Date.now()] - Authoritative timestamp.
 * @returns {number} Number of newly committed respawns.
 */
export function processExpiredCritterDeaths(
  currentTime = Date.now()
) {
  if (!isAuthoritativeActiveGM()) {
    return 0;
  }

  if (authoritativeScanInProgress) {
    return 0;
  }

  const validCurrentTime =
    normaliseTimestamp(
      currentTime,
      "currentTime"
    );

  authoritativeScanInProgress =
    true;

  let committedRespawns = 0;

  try {
    flushPendingRespawnBroadcasts(
      validCurrentTime
    );

    const squashingStateService =
      getSquashingStateService();

    const sceneStateEntries =
      squashingStateService
        .getAuthoritativeSceneStateEntries();

    for (
      const [
        sceneId,
        sceneState
      ] of sceneStateEntries
    ) {
      if (
        !isUsableAuthoritativeSceneState(
          sceneState
        )
      ) {
        warnOnce({
          warningKey:
            `invalid-scene-state:${String(sceneId)}`,
          code:
            "respawn.authoritative-scene-state-incomplete",
          message:
            `Authoritative lifecycle state for Scene "${String(sceneId)}" is incomplete.`,
          context: {
            sceneId:
              String(
                sceneId
              )
          },
          nextAction:
            "Rebuild the Scene lifecycle state if respawn monitoring repeatedly skips this Scene."
        });

        continue;
      }

      const deathRecords =
        Array.from(
          sceneState
            .critterDeaths
            .values()
        );

      for (
        const rawDeathRecord of
        deathRecords
      ) {
        try {
          const committed =
            processOneExpiredDeath({
              squashingStateService,

              sceneId:
                String(sceneId),

              sceneState,
              rawDeathRecord,

              currentTime:
                validCurrentTime
            });

          if (committed) {
            committedRespawns +=
              1;
          }
        } catch (error) {
          reportRespawnDiagnostic({
            code:
              "respawn.expired-death-process-failed",
            message:
              `Could not process one expired critter death in Scene "${String(sceneId)}".`,
            context: {
              sceneId:
                String(
                  sceneId
                )
            },
            nextAction:
              "Inspect the authoritative death record and respawn runtime state for this Scene.",
            error
          });
        }
      }
    }

    return committedRespawns;
  } finally {
    authoritativeScanInProgress =
      false;
  }
}

/**
 * Apply one confirmed respawn to an already rendered matching critter.
 *
 * socket.js remains responsible for updating local lifecycle Maps even when:
 *
 * - The relevant Scene is not currently displayed.
 * - The Scene's Ambient Critters configuration is disabled.
 * - The stable slot exceeds this client's local population ceiling.
 *
 * This function never starts rendering, creates a container, loads assets, or
 * creates a sprite. It only resets a matching sprite that already belongs to a
 * configured population currently running on this client.
 *
 * Stale, duplicate, off-Scene, disabled, or unrendered records return false
 * without modifying display state.
 *
 * @param {object} confirmation - Confirmed respawn socket payload.
 * @returns {boolean} True when a local rendered critter was reset.
 */
export function applyConfirmedCritterRespawn(
  confirmation
) {
  const validConfirmation =
    normaliseConfirmedRespawn(
      confirmation
    );

  const respawnKey =
    createRespawnKey(
      validConfirmation.sceneId,
      validConfirmation.critterId,
      validConfirmation.previousLifecycle
    );

  if (
    appliedRespawnKeys.has(
      respawnKey
    )
  ) {
    return false;
  }

  const runtime =
    requireRespawnRuntime();

  if (
    !isConfiguredPopulationRunning(
      runtime
    )
  ) {
    /**
     * Authoritative and local lifecycle Maps have already been updated by the
     * socket layer. No rendered work is required when this client is not
     * currently displaying a configured population.
     */
    return false;
  }

  const activeSceneId =
    normaliseOptionalIdentifier(
      globalThis.canvas?.scene?.id
    );

  const runtimeSceneId =
    normaliseOptionalIdentifier(
      runtime.sceneId
    );

  if (
    validConfirmation.sceneId !==
      activeSceneId ||
    validConfirmation.sceneId !==
      runtimeSceneId
  ) {
    return false;
  }

  const critter =
    runtime.critters.find(
      (candidate) =>
        candidate?.id ===
        validConfirmation.critterId
    );

  if (!critter) {
    /**
     * The stable slot may exceed this client's local population cap.
     *
     * Its lifecycle remains recorded by socket.js and renderer.js will create
     * the correct fresh state if that slot is rendered later.
     */
    return false;
  }

  if (
    !isRespawnRecordCurrentForCritter(
      critter,
      validConfirmation
    )
  ) {
    return false;
  }

  if (
    critter.typeId !==
      validConfirmation.typeId
  ) {
    reportRespawnDiagnostic({
      code:
        "respawn.local-type-mismatch",
      message:
        `Respawn type "${validConfirmation.typeId}" does not match local critter type "${String(critter.typeId)}".`,
      context: {
        ...createRespawnConfirmationDiagnosticContext(
          validConfirmation
        ),
        localTypeId:
          critter.typeId ?? null
      },
      nextAction:
        "Request authoritative Scene state or rebuild the local population if respawn type mismatches repeat."
    });

    return false;
  }

  const preset =
    critter.preset ??
    runtime.activePreset;

  if (
    !preset ||
    typeof preset !==
      "object" ||
    preset.id !==
      validConfirmation.presetId ||
    preset.typeId !==
      validConfirmation.typeId
  ) {
    reportRespawnDiagnostic({
      code:
        "respawn.local-preset-mismatch",
      message:
        `The local critter preset does not match respawn record "${validConfirmation.presetId}".`,
      context: {
        ...createRespawnConfirmationDiagnosticContext(
          validConfirmation
        ),
        localPresetId:
          preset?.id ?? null,
        localPresetTypeId:
          preset?.typeId ?? null
      },
      nextAction:
        "Request authoritative Scene state or rebuild the local population if respawn preset mismatches repeat."
    });

    return false;
  }

  const critterType =
    getCritterType(
      validConfirmation.typeId
    );

  const frames =
    resolveCritterFrames(
      runtime,
      critter,
      preset
    );

  const sceneRect =
    getSceneRect();

  if (!sceneRect) {
    reportRespawnDiagnostic({
      code:
        "respawn.scene-rect-unavailable",
      message:
        "The current Scene rectangle is unavailable during critter respawn.",
      context:
        createRespawnConfirmationDiagnosticContext(
          validConfirmation
        ),
      nextAction:
        "Wait for canvas readiness or reload the Scene before applying local respawns."
    });

    return false;
  }

  const previousLifecycle =
    validateLifecycleNumber(
      critter.lifecycle ??
      0,
      "critter.lifecycle"
    );

  const previousRespawnSeed =
    critter.respawnSeed ??
    null;

  const previousSquishProgress =
    normaliseSquishProgress(
      critter.squishProgress
    );

  const previousLastSquishHitAt =
    critter.lastSquishHitAt ??
    null;

  const previousLastSquishDamage =
    normaliseSquishProgress(
      critter.lastSquishDamage
    );

  const previousLastSquishImmune =
    critter.lastSquishImmune ===
      true;

  const previousDeathRecord =
    critter.deathRecord ??
    null;

  const prepared =
    prepareCritterForRespawn(
      critter,
      validConfirmation
    );

  if (!prepared) {
    return false;
  }

  try {
    critterType.resetForRespawn(
      critter,
      {
        runtime,

        sceneId:
          validConfirmation.sceneId,

        preset,
        frames,
        sceneRect,

        renderedPopulation:
          runtime.renderedPopulation,

        lifecycle:
          validConfirmation.lifecycle,

        respawnSeed:
          validConfirmation.respawnSeed,

        respawnAt:
          validConfirmation.respawnAt
      }
    );
  } catch (error) {
    restoreCritterAfterFailedRespawn({
      critter,

      previousLifecycle,
      previousRespawnSeed,
      previousSquishProgress,
      previousLastSquishHitAt,
      previousLastSquishDamage,
      previousLastSquishImmune,
      previousDeathRecord
    });

    reportRespawnDiagnostic({
      code:
        "respawn.local-reset-failed",
      severity:
        "error",
      message:
        `Could not reset local critter "${validConfirmation.critterId}" for lifecycle ${validConfirmation.lifecycle}.`,
      context:
        createRespawnConfirmationDiagnosticContext(
          validConfirmation
        ),
      nextAction:
        "Check the critter type resetForRespawn implementation and reload the Scene if the critter remains out of sync.",
      error
    });

    return false;
  }

  getCritterWebCaptureService(
    runtime
  )?.clearCritterCapture(
    critter,
    {
      reason:
        "critter-respawn",
      addAvoidance:
        false,
      currentTime:
        validConfirmation.respawnAt
    }
  );

  clearCritterWebCaptureRuntimeState(
    critter
  );

  /**
   * resetForRespawn() should already clear type-specific durability state.
   * These generic assignments make the shared runtime contract explicit and
   * protect future CritterType implementations from accidentally carrying
   * old-lifecycle progress into the new lifecycle.
   */
  critter.squishProgress =
    0;

  critter.lastSquishHitAt =
    null;

  critter.lastSquishDamage =
    0;

  critter.lastSquishImmune =
    false;

  rememberAppliedRespawn(
    respawnKey
  );

  globalThis.Hooks?.callAll?.(
    CRITTER_RESPAWN_APPLIED_HOOK,
    {
      ...validConfirmation,

      squishProgress:
        0,

      critter
    }
  );

  return true;
}

/**
 * Process one expired authoritative death record.
 *
 * @param {object} options - Processing values.
 * @returns {boolean} True when a new respawn was committed.
 */
function processOneExpiredDeath({
  squashingStateService,
  sceneId,
  sceneState,
  rawDeathRecord,
  currentTime
}) {
  const deathRecord =
    normaliseCritterDeathRecord(
      rawDeathRecord
    );

  if (
    deathRecord.sceneId !==
      sceneId
  ) {
    warnOnce({
      warningKey:
        `death-scene-mismatch:${sceneId}:${deathRecord.critterId}`,
      code:
        "respawn.death-record-scene-mismatch",
      message:
        `Death record "${deathRecord.critterId}" belongs to Scene "${deathRecord.sceneId}", not "${sceneId}".`,
      context: {
        sceneId,
        recordSceneId:
          deathRecord.sceneId,
        critterId:
          deathRecord.critterId,
        lifecycle:
          deathRecord.lifecycle
      },
      nextAction:
        "Inspect authoritative lifecycle state for mismatched Scene death records."
    });

    return false;
  }

  const lifecycleKey =
    createRespawnKey(
      deathRecord.sceneId,
      deathRecord.critterId,
      deathRecord.lifecycle
    );

  if (
    authoritativeRespawnsInProgress.has(
      lifecycleKey
    ) ||
    pendingAuthoritativeRespawns.has(
      lifecycleKey
    )
  ) {
    return false;
  }

  const currentDeathRecord =
    sceneState
      .critterDeaths
      .get(
        deathRecord.critterId
      );

  if (!currentDeathRecord) {
    return false;
  }

  const currentDeathLifecycle =
    Number(
      currentDeathRecord.lifecycle
    );

  if (
    !Number.isInteger(
      currentDeathLifecycle
    ) ||
    currentDeathLifecycle !==
      deathRecord.lifecycle
  ) {
    return false;
  }

  const authoritativeLifecycle =
    resolveAuthoritativeLifecycle(
      sceneState,
      deathRecord
    );

  if (
    authoritativeLifecycle >
    deathRecord.lifecycle
  ) {
    /**
     * A newer lifecycle already exists. The old death record is stale and may
     * be removed without generating another respawn.
     */
    squashingStateService
      .removeStaleAuthoritativeDeathForRespawn({
        sceneId:
          deathRecord.sceneId,

        critterId:
          deathRecord.critterId,

        lifecycle:
          deathRecord.lifecycle,

        updatedAt:
          currentTime
      });

    return false;
  }

  if (
    authoritativeLifecycle <
    deathRecord.lifecycle
  ) {
    warnOnce({
      warningKey:
        `lifecycle-behind:${sceneId}:${deathRecord.critterId}`,
      code:
        "respawn.authoritative-lifecycle-behind-death",
      message:
        `Authoritative lifecycle for "${deathRecord.critterId}" is behind its death record.`,
      context: {
        sceneId,
        critterId:
          deathRecord.critterId,
        authoritativeLifecycle,
        deathRecordLifecycle:
          deathRecord.lifecycle
      },
      nextAction:
        "Rebuild authoritative lifecycle state for this Scene if the mismatch persists."
    });

    return false;
  }

  if (
    !isDeathRecordExpired(
      deathRecord,
      currentTime
    )
  ) {
    return false;
  }

  authoritativeRespawnsInProgress.add(
    lifecycleKey
  );

  try {
    const nextLifecycle =
      deathRecord.lifecycle +
      1;

    const respawnSeed =
      createAuthoritativeRespawnSeed({
        sceneId:
          deathRecord.sceneId,

        critterId:
          deathRecord.critterId,

        lifecycle:
          nextLifecycle,

        currentTime
      });

    const respawnRecord =
      createCritterRespawnRecord({
        sceneId:
          deathRecord.sceneId,

        critterId:
          deathRecord.critterId,

        typeId:
          deathRecord.typeId,

        presetId:
          deathRecord.presetId,

        previousLifecycle:
          deathRecord.lifecycle,

        lifecycle:
          nextLifecycle,

        respawnAt:
          currentTime,

        respawnSeed
      });

    /**
     * Commit authoritative state before broadcasting.
     *
     * If broadcasting fails, the exact same confirmation remains in
     * pendingAuthoritativeRespawns and is retried. A second lifecycle is never
     * generated for the same expired death. The service owns death-record,
     * durability-progress, lifecycle, respawn-seed, and revision mutation.
     */
    const confirmation =
      squashingStateService
        .commitAuthoritativeRespawn({
          respawnRecord,

          updatedAt:
            currentTime
        });

    pendingAuthoritativeRespawns.set(
      lifecycleKey,
      {
        confirmation,
        attempts: 0,
        lastAttemptAt: null
      }
    );

    tryBroadcastPendingRespawn(
      lifecycleKey,
      currentTime,
      true
    );

    return true;
  } finally {
    authoritativeRespawnsInProgress.delete(
      lifecycleKey
    );
  }
}

/**
 * Retry committed respawns that have not yet been broadcast successfully.
 *
 * @param {number} currentTime - Current timestamp.
 */
function flushPendingRespawnBroadcasts(
  currentTime
) {
  for (
    const lifecycleKey of
    Array.from(
      pendingAuthoritativeRespawns.keys()
    )
  ) {
    tryBroadcastPendingRespawn(
      lifecycleKey,
      currentTime,
      false
    );
  }
}

/**
 * Attempt to broadcast one pending authoritative respawn.
 *
 * @param {string} lifecycleKey - Stable death-lifecycle key.
 * @param {number} currentTime - Current timestamp.
 * @param {boolean} force - Whether to ignore retry delay.
 * @returns {boolean} True when broadcasting succeeded.
 */
function tryBroadcastPendingRespawn(
  lifecycleKey,
  currentTime,
  force
) {
  if (!isAuthoritativeActiveGM()) {
    return false;
  }

  const pending =
    pendingAuthoritativeRespawns.get(
      lifecycleKey
    );

  if (!pending) {
    return false;
  }

  const lastAttemptAt =
    Number(
      pending.lastAttemptAt
    );

  if (
    force !== true &&
    Number.isFinite(
      lastAttemptAt
    ) &&
    (
      currentTime -
      lastAttemptAt
    ) <
      RESPAWN_BROADCAST_RETRY_INTERVAL_MS
  ) {
    return false;
  }

  pending.attempts +=
    1;

  pending.lastAttemptAt =
    currentTime;

  try {
    const result =
      broadcastCritterRespawn(
        pending.confirmation
      );

    if (result === false) {
      throw new Error(
        "Socket layer rejected the respawn broadcast."
      );
    }

    pendingAuthoritativeRespawns.delete(
      lifecycleKey
    );

    return true;
  } catch (error) {
    reportRespawnDiagnostic({
      code:
        "respawn.broadcast-retry-failed",
      message:
        `Respawn broadcast attempt ${pending.attempts} failed for "${lifecycleKey}".`,
      context: {
        lifecycleKey,
        attempts:
          pending.attempts,
        sceneId:
          pending.confirmation?.sceneId ?? null,
        critterId:
          pending.confirmation?.critterId ?? null,
        lifecycle:
          pending.confirmation?.lifecycle ?? null
      },
      nextAction:
        "Check socket connectivity; the authoritative respawn will remain queued for retry.",
      error
    });

    return false;
  }
}

/**
 * Receive one socket-confirmed respawn hook.
 *
 * @param {object} confirmation - Confirmed respawn payload.
 */
function handleConfirmedRespawnHook(
  confirmation
) {
  try {
    applyConfirmedCritterRespawn(
      confirmation
    );
  } catch (error) {
    reportRespawnDiagnostic({
      code:
        "respawn.confirmed-hook-apply-failed",
      severity:
        "error",
      message:
        "Could not apply a confirmed critter respawn.",
      context:
        createRespawnConfirmationDiagnosticContext(
          confirmation
        ),
      nextAction:
        "Request authoritative Scene state or reload the Scene if the respawned critter remains out of sync.",
      error
    });
  }
}

/**
 * Clear transient duplicate and retry state after a complete squash reset.
 *
 * Runtime lifecycle, durability, request, contact, statistics, and milestone
 * state is cleared by the squashing state service and socket reset flow.
 */
function handleSquashingReset() {
  pendingAuthoritativeRespawns.clear();
  authoritativeRespawnsInProgress.clear();

  appliedRespawnKeys.clear();
  appliedRespawnKeyQueue.length = 0;

  emittedWarningKeys.clear();
}

/**
 * Run the repeating authoritative monitor without allowing one malformed
 * record to terminate the interval.
 */
function runAuthoritativeRespawnMonitorSafely() {
  try {
    processExpiredCritterDeaths(
      Date.now()
    );
  } catch (error) {
    reportRespawnDiagnostic({
      code:
        "respawn.monitor-failed",
      severity:
        "error",
      message:
        "Authoritative respawn monitoring failed.",
      context: {
        currentTime:
          Date.now()
      },
      nextAction:
        "Inspect authoritative squashing state; respawns may stop until the monitor succeeds again.",
      error
    });
  }
}

/**
 * Return the runtime-owned squashing state service.
 *
 * Respawn policy owns expiry scanning and broadcast retry logic. The service
 * owns authoritative lifecycle, death-record, durability-progress, respawn-seed,
 * and Scene revision mutation.
 *
 * @returns {object} Squashing runtime-state service.
 */
function getSquashingStateService() {
  const runtime =
    requireRespawnRuntime();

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
      `${MODULE_TITLE} | Squashing runtime-state service is unavailable for respawn processing.`
    );
  }

  return service;
}

/**
 * Return the current runtime owner.
 *
 * Rendered critter lookup and sprite reset use the owner from runtimeRegistry.js;
 * lifecycle and durability storage are accessed through its squashing service.
 *
 * @returns {object} Ambient Critters runtime.
 */
function requireRespawnRuntime() {
  return requireAmbientCrittersRuntime();
}

/**
 * Validate the lifecycle and durability fields required on one
 * authoritative Scene state.
 *
 * @param {object} sceneState - Candidate authoritative Scene state.
 * @returns {boolean} True when required Maps exist.
 */
function isUsableAuthoritativeSceneState(
  sceneState
) {
  return Boolean(
    sceneState &&
    typeof sceneState ===
      "object" &&
    sceneState.critterDeaths instanceof
      Map &&
    sceneState.critterLifecycles instanceof
      Map &&
    sceneState.critterRespawnSeeds instanceof
      Map &&
    sceneState.critterSquishProgress instanceof
      Map
  );
}

/**
 * Resolve the current authoritative lifecycle for one stable critter slot.
 *
 * A missing entry represents initial lifecycle zero unless the death record
 * explicitly identifies another lifecycle.
 *
 * @param {object} sceneState - Authoritative Scene state.
 * @param {object} deathRecord - Active death record.
 * @returns {number} Current authoritative lifecycle.
 */
function resolveAuthoritativeLifecycle(
  sceneState,
  deathRecord
) {
  const storedLifecycle =
    sceneState
      .critterLifecycles
      .get(
        deathRecord.critterId
      );

  if (
    storedLifecycle ===
      undefined
  ) {
    return validateLifecycleNumber(
      deathRecord.lifecycle,
      "deathRecord.lifecycle"
    );
  }

  return validateLifecycleNumber(
    storedLifecycle,
    "authoritativeLifecycle"
  );
}

/**
 * Generate one fresh authoritative respawn seed.
 *
 * The seed is generated once by the authoritative GM and broadcast to every
 * client. It does not need to be independently reproducible because all
 * clients receive the same value.
 *
 * @param {object} options - Seed values.
 * @returns {string} Non-empty authoritative seed.
 */
function createAuthoritativeRespawnSeed({
  sceneId,
  critterId,
  lifecycle,
  currentTime
}) {
  const randomUUID =
    globalThis.crypto
      ?.randomUUID;

  if (
    typeof randomUUID ===
      "function"
  ) {
    try {
      return randomUUID.call(
        globalThis.crypto
      );
    } catch (error) {
      reportRespawnDiagnostic({
        code:
          "respawn.seed-random-uuid-failed",
        message:
          "crypto.randomUUID() could not generate a respawn seed.",
        context: {
          sceneId,
          critterId,
          lifecycle,
          currentTime
        },
        nextAction:
          "Check the browser crypto implementation if respawn seed fallbacks repeat.",
        error
      });
    }
  }

  const currentUserId =
    normaliseOptionalIdentifier(
      globalThis.game?.user?.id
    ) ??
    "unknown-gm";

  const sequence =
    fallbackRespawnSequence;

  fallbackRespawnSequence +=
    1;

  return [
    sceneId,
    critterId,
    lifecycle,
    currentTime,
    currentUserId,
    sequence
  ].join(":");
}

/**
 * Restore generic death state after a type-specific reset fails.
 *
 * @param {object} options - Previous local state.
 */
function restoreCritterAfterFailedRespawn({
  critter,
  previousLifecycle,
  previousRespawnSeed,
  previousSquishProgress,
  previousLastSquishHitAt,
  previousLastSquishDamage,
  previousLastSquishImmune,
  previousDeathRecord
}) {
  critter.lifecycle =
    previousLifecycle;

  critter.respawnSeed =
    previousRespawnSeed;

  critter.squishProgress =
    previousSquishProgress;

  critter.lastSquishHitAt =
    previousLastSquishHitAt;

  critter.lastSquishDamage =
    previousLastSquishDamage;

  critter.lastSquishImmune =
    previousLastSquishImmune;

  critter.deathRecord =
    previousDeathRecord;

  if (previousDeathRecord) {
    try {
      applyDeathRecordToCritter(
        critter,
        previousDeathRecord,
        Date.now()
      );
    } catch (error) {
      reportRespawnDiagnostic({
        code:
          "respawn.previous-death-restore-failed",
        message:
          "Could not restore the previous local death state.",
        context: {
          critterId:
            critter?.id ?? null,
          sceneId:
            critter?.sceneId ??
            previousDeathRecord?.sceneId ??
            null,
          lifecycle:
            previousDeathRecord?.lifecycle ?? null
        },
        nextAction:
          "Reload the Scene if the failed respawn rollback leaves the local critter in an inconsistent death state.",
        error
      });
    }
  }
}

/**
 * Determine whether this client currently owns a rendered configured
 * population that may receive an in-place respawn reset.
 *
 * This uses runtime state supplied by lifecycle.js and renderer.js. It does
 * not read Scene flags, resolve intensity, calculate population, or start any
 * rendering work.
 *
 * @param {object|null} runtime - Ambient Critters runtime.
 * @returns {boolean} True when an existing local population is running.
 */
function isConfiguredPopulationRunning(
  runtime
) {
  if (
    !runtime ||
    typeof runtime !==
      "object" ||
    runtime.running !==
      true ||
    !Array.isArray(
      runtime.critters
    ) ||
    runtime.critters.length ===
      0
  ) {
    return false;
  }

  const renderedPopulation =
    Number(
      runtime.renderedPopulation
    );

  if (
    Number.isInteger(
      renderedPopulation
    ) &&
    renderedPopulation <=
      0
  ) {
    return false;
  }

  return true;
}

/**
 * Resolve the loaded frame array used by one rendered critter.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {object} critter - Local critter state.
 * @param {object} preset - Active preset.
 * @returns {object[]} Loaded frame textures.
 */
function resolveCritterFrames(
  runtime,
  critter,
  preset
) {
  const frames =
    Array.isArray(
      critter.frames
    )
      ? critter.frames
      : runtime.frames
          ?.get?.(
            preset.texture
          );

  if (
    !Array.isArray(
      frames
    ) ||
    frames.length <
      preset.frameCount
  ) {
    throw new Error(
      `${MODULE_TITLE} | Loaded frames are unavailable for respawning "${critter.id}".`
    );
  }

  return frames;
}

/**
 * Normalise one confirmed respawn payload including its Scene revision.
 *
 * @param {object} confirmation - Candidate payload.
 * @returns {Readonly<object>} Valid confirmation.
 */
function normaliseConfirmedRespawn(
  confirmation
) {
  const respawnRecord =
    normaliseCritterRespawnRecord(
      confirmation
    );

  const revision =
    normaliseSceneRevision(
      confirmation?.revision
    );

  return Object.freeze({
    ...respawnRecord,
    revision
  });
}

/**
 * Determine whether this client is the elected authoritative active GM.
 *
 * The active GM with the lexicographically lowest stable user ID wins.
 *
 * @returns {boolean} True when this client owns authoritative processing.
 */
function isAuthoritativeActiveGM() {
  const currentUser =
    globalThis.game?.user;

  if (
    !currentUser ||
    currentUser.isGM !==
      true ||
    currentUser.active !==
      true
  ) {
    return false;
  }

  const users =
    Array.from(
      globalThis.game?.users ??
      []
    );

  const activeGMs =
    users
      .filter(
        (user) =>
          user?.isGM === true &&
          user?.active === true &&
          typeof user.id ===
            "string"
      )
      .sort(
        (
          firstUser,
          secondUser
        ) =>
          firstUser.id.localeCompare(
            secondUser.id
          )
      );

  return (
    activeGMs[0]?.id ===
    currentUser.id
  );
}

/**
 * Remember one locally applied respawn using a bounded collection.
 *
 * @param {string} respawnKey - Stable lifecycle key.
 */
function rememberAppliedRespawn(
  respawnKey
) {
  if (
    appliedRespawnKeys.has(
      respawnKey
    )
  ) {
    return;
  }

  appliedRespawnKeys.add(
    respawnKey
  );

  appliedRespawnKeyQueue.push(
    respawnKey
  );

  while (
    appliedRespawnKeyQueue.length >
    MAXIMUM_REMEMBERED_RESPAWNS
  ) {
    const oldestKey =
      appliedRespawnKeyQueue.shift();

    if (oldestKey) {
      appliedRespawnKeys.delete(
        oldestKey
      );
    }
  }
}

/**
 * Create one stable key for a death-to-respawn transition.
 *
 * @param {string} sceneId - Scene identifier.
 * @param {string} critterId - Stable critter identifier.
 * @param {number} previousLifecycle - Lifecycle being replaced.
 * @returns {string} Stable transition key.
 */
function createRespawnKey(
  sceneId,
  critterId,
  previousLifecycle
) {
  return [
    sceneId,
    critterId,
    validateLifecycleNumber(
      previousLifecycle,
      "previousLifecycle"
    )
  ].join(":");
}

/**
 * Report one warning only once during the current page session.
 *
 * @param {object} diagnostic - Warning values.
 * @param {string} diagnostic.warningKey - Stable warning identifier.
 * @param {string} diagnostic.code - Stable diagnostic code.
 * @param {string} diagnostic.message - Warning text.
 * @param {object|null} [diagnostic.context=null] - Structured context.
 * @param {string|null} [diagnostic.nextAction=null] - Action hint.
 */
function warnOnce(
  {
    warningKey,
    code,
    message,
    context = null,
    nextAction = null
  }
) {
  if (
    emittedWarningKeys.has(
      warningKey
    )
  ) {
    return;
  }

  emittedWarningKeys.add(
    warningKey
  );

  reportRespawnDiagnostic({
    code,
    message,
    context,
    nextAction
  });
}

function reportRespawnDiagnostic({
  code,
  severity = "warn",
  message,
  context = null,
  nextAction = null,
  error = null
}) {
  reportDiagnostic({
    code,
    severity,
    message,
    context,
    nextAction,
    error
  });
}

function createRespawnConfirmationDiagnosticContext(
  confirmation
) {
  if (
    !confirmation ||
    typeof confirmation !==
      "object" ||
    Array.isArray(
      confirmation
    )
  ) {
    return {
      confirmationType:
        typeof confirmation
    };
  }

  return {
    sceneId:
      confirmation.sceneId ?? null,
    critterId:
      confirmation.critterId ?? null,
    typeId:
      confirmation.typeId ?? null,
    presetId:
      confirmation.presetId ?? null,
    previousLifecycle:
      confirmation.previousLifecycle ?? null,
    lifecycle:
      confirmation.lifecycle ?? null,
    revision:
      confirmation.revision ?? null,
    respawnSeed:
      confirmation.respawnSeed ?? null
  };
}

/**
 * Normalise mutable local durability progress.
 *
 * Invalid or absent optional render metadata falls back to zero. Authoritative
 * progress records are validated more strictly by critterDurability.js and
 * squashingRuntimeState.js before they reach this local rollback path.
 *
 * @param {unknown} value - Candidate progress or damage value.
 * @returns {number} Non-negative integer.
 */
function normaliseSquishProgress(
  value
) {
  const numericValue =
    Number(
      value ??
      0
    );

  return (
    Number.isInteger(
      numericValue
    ) &&
    numericValue >=
      0
      ? numericValue
      : 0
  );
}

/**
 * Normalise a non-negative Scene revision.
 *
 * Missing revisions are treated as zero only while creating new authoritative
 * state. Confirmed socket messages should always include a revision.
 *
 * @param {unknown} value - Candidate revision.
 * @returns {number} Non-negative integer.
 */
function normaliseSceneRevision(value) {
  const numericValue =
    Number(
      value ??
      0
    );

  if (
    !Number.isInteger(
      numericValue
    ) ||
    numericValue < 0
  ) {
    throw new Error(
      `${MODULE_TITLE} | Scene revision must be a non-negative integer.`
    );
  }

  return numericValue;
}

/**
 * Normalise a non-negative timestamp.
 *
 * @param {unknown} value - Candidate timestamp.
 * @param {string} contextLabel - Error context.
 * @returns {number} Valid timestamp.
 */
function normaliseTimestamp(
  value,
  contextLabel
) {
  const numericValue =
    Number(value);

  if (
    !Number.isFinite(
      numericValue
    ) ||
    numericValue < 0
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} must be a non-negative timestamp.`
    );
  }

  return numericValue;
}

/**
 * Normalise an optional non-empty identifier.
 *
 * @param {unknown} value - Candidate identifier.
 * @returns {string|null} Trimmed identifier or null.
 */
function normaliseOptionalIdentifier(value) {
  if (
    typeof value !==
      "string"
  ) {
    return null;
  }

  const normalisedValue =
    value.trim();

  return (
    normalisedValue.length > 0
      ? normalisedValue
      : null
  );
}

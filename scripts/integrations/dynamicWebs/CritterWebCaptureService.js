// scripts/integrations/dynamicWebs/CritterWebCaptureService.js
// Purpose: Coordinate local web capture and avoidance through Dynamic Webs' public API.
import {resolveCritterCollisionRadiusPx, resolveCritterElevation} from "./webMovementValues.js";
import {LocalWebRuntime} from "../../webs/LocalWebRuntime.js";

import {
  MODULE_ID,
  MODULE_TITLE
} from "../../module/moduleConstants.js";

import {
  createDynamicWebsCritterEntity,
  invalidateDynamicWebsApiCache,
  resolveDynamicWebsApi,
  resolveDynamicWebsSpatialApi
} from "./dynamicWebsAccess.js";

import {
  recordRuntimeProfilerDynamicWebsQuery,
  recordRuntimeProfilerDynamicWebsCall,
  readRuntimeProfilerTime
} from "../../diagnostics/runtimeProfiler.js";

const CAPTURE_DURATION_MS =
  60_000;

const CAPTURE_WEB_CATEGORIES =
  Object.freeze([
    "wall-span"
  ]);

const CAPTURE_MINIMUM_RADIUS_PX =
  10;

const CAPTURE_RADIUS_MULTIPLIER =
  1.75;

const WEB_AVOIDANCE_STEERING_RETENTION_MS =
  900;

const WEB_ESCAPE_STRAIGHT_RETENTION_MS =
  1200;

const WEB_RECAPTURE_IMMUNITY_MS =
  60_000;

const servicesByRuntime =
  new WeakMap();

/**
 * Resolve or create the Dynamic Webs integration service for one runtime.
 *
 * @param {object|null} runtime - Ambient Critters runtime.
 * @returns {CritterWebCaptureService|null} Runtime service or null.
 */
export function getCritterWebCaptureService(
  runtime
) {
  if (
    !runtime ||
    typeof runtime !==
      "object"
  ) {
    return null;
  }

  let service =
    servicesByRuntime.get(
      runtime
    );

  if (!service) {
    service =
      new CritterWebCaptureService({
        runtime
      });

    servicesByRuntime.set(
      runtime,
      service
    );
  }

  return service;
}

/**
 * Dispose the integration service for one runtime.
 *
 * @param {object|null} runtime - Ambient Critters runtime.
 * @param {object} [options={}] - Disposal options.
 * @returns {boolean} True when a service existed.
 */
export function disposeCritterWebCaptureService(
  runtime,
  options = {}
) {
  const service =
    runtime &&
    typeof runtime ===
      "object"
      ? servicesByRuntime.get(
          runtime
        ) ??
        null
      : null;

  if (!service) {
    return false;
  }

  service.dispose(
    options
  );

  servicesByRuntime.delete(
    runtime
  );

  return true;
}

/**
 * Clear integration fields from one mutable critter state.
 *
 * This is also used by respawn code so old-lifecycle capture and avoidance
 * state cannot survive a stable-slot reset.
 *
 * @param {object|null} critter - Mutable critter state.
 * @param {object} [options={}] - Reset options.
 * @param {boolean} [options.clearAvoidance=true] - Clear avoided web IDs.
 */
export function clearCritterWebCaptureRuntimeState(
  critter,
  {
    clearAvoidance =
      true
  } = {}
) {
  if (
    !critter ||
    typeof critter !==
      "object"
  ) {
    return;
  }

  critter.webCaptured =
    false;

  critter.webCaptureId =
    null;

  critter.webCaptureSourceWebId =
    null;

  critter.webCaptureStartedAt =
    null;

  critter.webCaptureExpiresAt =
    null;

  critter.webCapturePoint =
    null;

  critter.webCaptureAnimationPausedBefore =
    null;

  if (
    clearAvoidance
  ) {
    critter.webAvoidedWebIds =
      [];

    critter.webAvoidanceLastWebId =
      null;

    critter.webAvoidanceStartedAt =
      null;

    critter.webAvoidanceRejectedAt =
      null;

    critter.webAvoidanceGraceWebId =
      null;

    critter.webAvoidanceGraceUntil =
      null;
  }
}

/**
 * Runtime-local capture, escape, predation, and avoidance coordinator.
 *
 * Dynamic Webs owns geometry and captured-web presentation. This service owns
 * Ambient Critters policy and mutable critter state only.
 */
export class CritterWebCaptureService {
  constructor({
    runtime
  }) {
    if (
      !runtime ||
      typeof runtime !==
        "object"
    ) {
      throw new TypeError(
        `${MODULE_TITLE} | CritterWebCaptureService requires an Ambient Critters runtime.`
      );
    }

    this.runtime =
      runtime;

    this.localWebs = new LocalWebRuntime(runtime);

    this.captureRecordsByCritterId =
      new Map();

    this.avoidanceByCritterId =
      new Map();

    this.api =
      null;

    this.lastStepAt =
      null;

    this.captureCount =
      0;

    this.escapeCount =
      0;

    this.consumedCount =
      0;

    this.avoidanceRejectionCount =
      0;

    /*
     * Cache at most two diagnostic observers per sampled profiler frame: one
     * for updates that recorded species movement and one for updates that did
     * not. This avoids allocating a closure for every Dynamic Webs query while
     * retaining immutable per-query diagnostic context and re-entrancy safety.
     */
    this.dynamicWebsDiagnosticObserversByFrame =
      new WeakMap();
  }

  /**
   * Reconcile captures once at the start of a fixed simulation step.
   *
   * @param {object} [options={}] - Step values.
   */
  beginStep({
    currentTime =
      Date.now()
  } = {}) {
    const now =
      normaliseCurrentTime(
        currentTime
      );

    /*
     * Slow frames can execute two fixed movement steps using the same render
     * frame timestamp. Capture reconciliation is idempotent for that timestamp;
     * beforeCritterUpdate() still pins a capture created during the first step.
     */
    if (
      this.lastStepAt ===
        now
    ) {
      return;
    }

    this.lastStepAt =
      now;

    this.localWebs.beginStep(now);

    this.#refreshApiReference(
      now
    );

    /*
     * Most steps have no captured critters. Movement queries still use the
     * cached API later in afterCritterUpdate(), but no runtime-wide critter
     * lookup is needed until a capture record actually exists.
     */
    if (
      this.captureRecordsByCritterId.size ===
        0
    ) {
      return;
    }

    const crittersById =
      collectRuntimeCrittersById(
        this.runtime
      );

    for (
      const [
        critterId,
        record
      ] of
      Array.from(
        this.captureRecordsByCritterId.entries()
      )
    ) {
      const critter =
        crittersById.get(
          critterId
        ) ??
        null;

      if (
        !critter ||
        critter !== record.critter ||
        !isCritterAliveForWebCapture(
          critter
        ) ||
        resolveCritterLifecycle(
          critter
        ) !==
          record.lifecycle
      ) {
        this.#releaseRecord(
          record,
          {
            reason:
              "critter-unavailable",
            addAvoidance:
              false,
            currentTime:
              this.lastStepAt
          }
        );

        continue;
      }

      if (
        !this.api || record.captureApi !== this.api
      ) {
        this.#releaseRecord(
          record,
          {
            reason:
              this.api ? "dynamic-webs-replaced" : "dynamic-webs-unavailable",
            addAvoidance:
              false,
            currentTime:
              this.lastStepAt
          }
        );

        continue;
      }

      if (
        this.lastStepAt >=
          record.expiresAt
      ) {
        this.#releaseRecord(
          record,
          {
            reason:
              "escaped",
            addAvoidance:
              true,
            currentTime:
              this.lastStepAt
          }
        );

        this.escapeCount +=
          1;

        continue;
      }

      pinCritterToCapture(
        critter,
        record
      );
    }
  }

  /**
   * Process one critter before species behaviour.
   *
   * @returns {boolean} True when species behaviour should be skipped.
   */
  beforeCritterUpdate({
    critter,
    currentTime =
      this.lastStepAt ??
      Date.now()
  } = {}) {
    if (this.localWebs.beforeCritterUpdate(critter)) return true;
    if (
      this.captureRecordsByCritterId.size ===
        0
    ) {
      return false;
    }

    const record =
      this.#getCurrentRecord(
        critter
      );

    if (!record) {
      return false;
    }

    const now =
      normaliseCurrentTime(
        currentTime
      );

    if (
      now >=
        record.expiresAt
    ) {
      this.#releaseRecord(
        record,
        {
          reason:
            "escaped",
          addAvoidance:
            true,
          currentTime:
            now
        }
      );

      this.escapeCount +=
        1;

      return false;
    }

    pinCritterToCapture(
      critter,
      record
    );

    return true;
  }

  /**
   * Evaluate one completed critter movement against Dynamic Webs.
   *
   * @returns {Readonly<object>|null} Interaction result or null.
   */
  afterCritterUpdate({
    critter,
    previousPosition,
    currentTime =
      this.lastStepAt ??
      Date.now(),
    profilerFrame = null,
    movementCallRecorded =
      false
  } = {}) {
    const localCapture = this.localWebs.afterCritterUpdate(critter, previousPosition, currentTime);
    if (localCapture) return localCapture;
    if (
      !this.api ||
      !isFinitePoint(
        previousPosition
      ) ||
      !isFiniteCritterPosition(
        critter
      )
    ) {
      return null;
    }

    if (
      this.captureRecordsByCritterId.size >
        0 &&
      this.captureRecordsByCritterId.has(
        normaliseOptionalIdentifier(critter?.id)
      )
    ) {
      return null;
    }

    const captureEligible =
      critter?.preset?.webCaptureEligible ===
        true ||
      critter?.critterType?.configuration?.webCaptureEligible ===
        true;

    /*
     * Critters without web-capture eligibility can still carry a temporary
     * avoidance record after escaping a previous capture. When neither policy
     * applies, skip request construction and the optional Dynamic Webs call.
     */
    if (
      captureEligible !==
        true &&
      this.avoidanceByCritterId.size ===
        0
    ) {
      return null;
    }

    let avoidedWebIds =
      null;
    let now;

    if (
      captureEligible !==
        true
    ) {
      now = normaliseCurrentTime(currentTime);
      avoidedWebIds =
        this.#getAvoidedWebIds(
          critter,
          now
        );

      if (
        avoidedWebIds.size ===
          0
      ) {
        return null;
      }
    }

    const request =
      createMovementRequest({
        critter,
        previousPosition
      });

    if (!request) {
      return null;
    }

    if (profilerFrame) {
      request.diagnosticObserver =
        this.#getDynamicWebsDiagnosticObserver({
          profilerFrame,
          movementCallRecorded
        });
    }

    let result;
    const apiStartedAt = profilerFrame ? readRuntimeProfilerTime() : 0;

    try {
      result =
        this.api.interactions
          .queryMovement(
            request
          );
    } catch (_error) {
      this.#invalidateApiReference();

      return null;
    } finally {
      if (profilerFrame) {
        recordRuntimeProfilerDynamicWebsCall(
          profilerFrame,
          readRuntimeProfilerTime() - apiStartedAt
        );
      }
    }

    /*
     * Dynamic Webs returns an array for the current public movement contract.
     * No-hit results dominate the live workload, so preserve and return that
     * result before allocating hit maps, avoidance sets, ID arrays, or time
     * state. Compatibility object shapes still fall through to normalisation.
     */
    if (
      isEmptyInteractionResult(
        result
      )
    ) {
      return result;
    }

    const interactionHits =
      collectInteractionHits(
        result
      );

    if (
      interactionHits.length ===
        0
    ) {
      return result;
    }

    // Most queries are empty. Capture/avoidance timing is needed only for hits
    // (or the ineligible-critter avoidance gate above), never to query geometry.
    now ??= normaliseCurrentTime(currentTime);

    if (
      !avoidedWebIds &&
      this.avoidanceByCritterId.size >
        0
    ) {
      avoidedWebIds =
        this.#getAvoidedWebIds(
          critter,
          now
        );
    }

    const avoidedHit =
      avoidedWebIds?.size >
        0
        ? interactionHits.find(
            hit =>
              avoidedWebIds.has(
                hit.webId
              )
          ) ??
          null
        : null;

    if (avoidedHit) {
      if (
        isAvoidanceGraceActive({
          critter,
          webId:
            avoidedHit.webId,
          currentTime:
            now
        })
      ) {
        return result;
      }

      rejectMovementIntoAvoidedWeb({
        critter,
        previousPosition,
        webId:
          avoidedHit.webId,
        currentTime:
          now
      });

      this.avoidanceRejectionCount +=
        1;

      return result;
    }

    if (
      captureEligible !==
        true
    ) {
      return result;
    }

    if (
      !isCritterAliveForWebCapture(
        critter
      )
    ) {
      return result;
    }

    this.#captureCritter({
      critter,
      interactionHit:
        interactionHits[0],
      previousPosition,
      currentTime:
        now
    });

    return result;
  }

  /**
   * Find the nearest captured prey available to one spider.
   *
   * Captured prey remains level compatible, radius limited, and directly
   * reachable through the current movement-wall snapshot. A spider does not
   * commit to prey hidden behind a blocking wall and then run against it.
   *
   * @returns {object|null} Mutable captured prey or null.
   */
  findNearestCapturedPrey({
    predator,
    resolveCritter = null,
    preferredWebId = null,
    maximumDistancePx = null,
    wallSegments = [],
    destinationTolerancePx = 0
  } = {}) {
    if (
      !isFiniteCritterPosition(
        predator
      )
    ) {
      return null;
    }

    let nearest =
      null;

    let nearestDistanceSquared =
      Infinity;

    let nearestPriority =
      Infinity;

    const preferredSourceWebId =
      normaliseOptionalIdentifier(
        preferredWebId ??
        predator?.spiderWaitingWebId ??
        predator?.spiderWebTargetWebId ??
        predator?.lastSpiderWebPreference?.webId
      );

    const maximumDistanceCandidate =
      Number(
        maximumDistancePx
      );

    const maximumDistance =
      maximumDistancePx ===
        null ||
      maximumDistancePx ===
        undefined
        ? Infinity
        : Number.isFinite(
            maximumDistanceCandidate
          ) &&
          maximumDistanceCandidate >=
            0
          ? maximumDistanceCandidate
          : 0;

    const maximumDistanceSquared =
      Number.isFinite(
        maximumDistance
      )
        ? square(
            maximumDistance
          )
        : Infinity;

    for (
      const record of
      [...this.captureRecordsByCritterId.values(), ...this.localWebs.getCaptureRecords()]
    ) {
      // Hidden warmup queries observe private prey state; records retain live occupants.
      const prey = typeof resolveCritter === "function" ? resolveCritter(record.critter) : record.critter;

      const exactSourceWebMatch =
        Boolean(
          preferredSourceWebId &&
          record.webId ===
            preferredSourceWebId
        );

      if (
        !prey ||
        prey ===
          predator ||
        !isCritterAliveForWebCapture(
          prey
        ) ||
        !areCrittersLevelCompatible(
          predator,
          prey,
          {
            sharedWebId:
              exactSourceWebMatch
                ? record.webId
                : null
          }
        )
      ) {
        continue;
      }

      const distanceSquared =
        square(
          prey.x -
          predator.x
        ) +
        square(
          prey.y -
          predator.y
        );

      if (
        distanceSquared >
          maximumDistanceSquared ||
        isCapturedPreyBlockedByWall({
          predator,
          prey,
          wallSegments,
          destinationTolerancePx
        })
      ) {
        continue;
      }

      const priority =
        exactSourceWebMatch
          ? 0
          : 1;

      if (
        priority >
          nearestPriority ||
        (
          priority ===
            nearestPriority &&
          distanceSquared >=
            nearestDistanceSquared
        )
      ) {
        continue;
      }

      nearest =
        prey;

      nearestPriority =
        priority;

      nearestDistanceSquared =
        distanceSquared;
    }

    return nearest;
  }

  /**
   * Clear a captured prey when a spider reaches it.
   *
   * @returns {boolean} True when the prey was captured.
   */
  consumeCapturedPrey({
    predator,
    prey,
    currentTime =
      this.lastStepAt ??
      Date.now()
  } = {}) {
    if (this.localWebs.clearCritterCapture(prey, currentTime, "consumed-by-spider")) {
      prey.webCaptureConsumedById = predator?.id ?? null;
      this.consumedCount += 1;
      return true;
    }
    const record =
      this.#getCurrentRecord(
        prey
      );

    if (!record || record.critter !== prey) {
      return false;
    }

    this.#releaseRecord(
      record,
      {
        reason:
          "consumed-by-spider",
        addAvoidance:
          false,
        currentTime:
          normaliseCurrentTime(
            currentTime
          )
      }
    );

    prey.webCaptureConsumedById =
      predator?.id ??
      null;

    this.consumedCount +=
      1;

    return true;
  }

  /**
   * Clear one critter's capture explicitly.
   *
   * @returns {boolean} True when a capture existed.
   */
  clearCritterCapture(
    critter,
    {
      reason =
        "clear-critter-capture",
      addAvoidance =
        false,
      currentTime =
        Date.now()
    } = {}
  ) {
    if (this.localWebs.clearCritterCapture(critter, currentTime, reason)) return true;
    const record =
      this.#getCurrentRecord(
        critter
      );

    if (!record) {
      return false;
    }

    this.#releaseRecord(
      record,
      {
        reason,
        addAvoidance,
        currentTime:
          normaliseCurrentTime(
            currentTime
          )
      }
    );

    return true;
  }

  /**
   * Clear every capture and local avoidance record.
   */
  dispose({
    reason =
      "ambient-critters-dispose",
    clearDynamicWebsCaptures =
      true
  } = {}) {
    this.localWebs.dispose();
    for (
      const record of
      Array.from(
        this.captureRecordsByCritterId.values()
      )
    ) {
      this.#releaseRecord(
        record,
        {
          reason,
          addAvoidance:
            false,
          currentTime:
            Date.now(),
          removeOverlay:
            clearDynamicWebsCaptures
        }
      );
    }

    this.captureRecordsByCritterId.clear();

    this.avoidanceByCritterId.clear();

    this.api =
      null;

  }

  /**
   * Return compact integration diagnostics.
   */
  createDiagnosticSnapshot() {
    return Object.freeze({
      dynamicWebsAvailable:
        Boolean(
          this.api
        ),
      activeCaptureCount:
        this.captureRecordsByCritterId.size,
      critterAvoidanceCount:
        this.avoidanceByCritterId.size,
      captureCount:
        this.captureCount,
      escapeCount:
        this.escapeCount,
      consumedCount:
        this.consumedCount,
      avoidanceRejectionCount:
        this.avoidanceRejectionCount,
      lastStepAt:
        this.lastStepAt
    });
  }

  getSpatialApi() {
    return this.localWebs.getSpatialApi(resolveDynamicWebsSpatialApi());
  }

  #refreshApiReference(
    _currentTime
  ) {
    /*
     * resolveDynamicWebsApi() now permanently caches a successful readiness
     * check. Calling it once per distinct simulation timestamp is therefore a
     * cheap identity check which also detects module/API replacement without
     * re-running Dynamic Webs getState().
     */
    this.api =
      resolveDynamicWebsApi();

    return this.api;
  }

  #invalidateApiReference(failedApi = this.api) {
    invalidateDynamicWebsApiCache(
      failedApi
    );

    if (this.api === failedApi) this.api = null;

  }

  #getDynamicWebsDiagnosticObserver({
    profilerFrame,
    movementCallRecorded
  }) {
    let observers =
      this.dynamicWebsDiagnosticObserversByFrame.get(
        profilerFrame
      );

    if (!observers) {
      observers =
        [
          null,
          null
        ];

      this.dynamicWebsDiagnosticObserversByFrame.set(
        profilerFrame,
        observers
      );
    }

    const observerIndex =
      movementCallRecorded ===
        true
        ? 1
        : 0;

    let observer =
      observers[
        observerIndex
      ];

    if (!observer) {
      const recordMissingMovementCall =
        observerIndex ===
          0;

      observer =
        details => {
          recordRuntimeProfilerDynamicWebsQuery(
            profilerFrame,
            details
          );

          if (recordMissingMovementCall) {
            incrementProfilerQueryWithoutMovementCall(
              profilerFrame
            );
          }
        };

      observers[
        observerIndex
      ] =
        observer;
    }

    return observer;
  }

  #captureCritter({
    critter,
    interactionHit,
    previousPosition,
    currentTime
  }) {
    const webId =
      normaliseOptionalIdentifier(
        interactionHit?.webId
      );

    const entity =
      createDynamicWebsCritterEntity(
        critter
      );

    if (
      !entity.entityId ||
      !webId
    ) {
      return null;
    }

    const radiusPx =
      resolveCritterCollisionRadiusPx(
        critter
      );

    const point =
      resolveCapturePoint({
        interactionHit,
        previousPosition,
        currentPosition: {
          x:
            critter.x,
          y:
            critter.y
        }
      });

    const showRequest = {
      ...entity,
      webId,
      point,
      radiusPx:
        Math.max(
          CAPTURE_MINIMUM_RADIUS_PX,
          radiusPx *
            CAPTURE_RADIUS_MULTIPLIER
        ),
      sceneId:
        normaliseOptionalIdentifier(
          interactionHit?.sceneId
        ),
      levelId:
        normaliseOptionalIdentifier(
          interactionHit?.levelId
        ),
      elevation:
        normaliseOptionalFiniteNumber(
          interactionHit?.elevation
        ) ??
        resolveCritterElevation(
          critter
        ),
      elevationBand:
        normaliseElevationBand(
          interactionHit?.elevationBand
        ) ??
        normaliseElevationBand(
          critter.elevationBand
        ),
      selectionKey:
        [
          MODULE_ID,
          "captured-critter",
          entity.entityId,
          resolveCritterLifecycle(
            critter
          ),
          webId
        ].join(
          ":"
        )
    };

    const descriptor =
      this.#showVisibleCaptureOverlay(
        showRequest
      );

    if (!descriptor) {
      return null;
    }

    const incomingRotation =
      resolveMovementHeading(
        previousPosition,
        {
          x:
            critter.x,
          y:
            critter.y
        },
        critter.rotation
      );

    const record = {
      captureApi: this.api,
      critterId:
        entity.entityId,
      critter,
      lifecycle:
        resolveCritterLifecycle(
          critter
        ),
      webId,
      captureId:
        descriptor?.captureId ??
        null,
      point,
      approachPoint:
        isFinitePoint(
          previousPosition
        )
          ? Object.freeze({
              x:
                Number(
                  previousPosition.x
                ),
              y:
                Number(
                  previousPosition.y
                )
            })
          : point,
      incomingRotation,
      startedAt:
        currentTime,
      expiresAt:
        currentTime +
        CAPTURE_DURATION_MS,
      animationPausedBefore:
        critter.animationPaused ===
          true,
      currentSpeedBefore:
        normaliseOptionalFiniteNumber(
          critter.currentSpeed
        ),
      pausedBefore:
        critter.paused ===
          true,
      pauseRemainingMsBefore:
        normaliseOptionalFiniteNumber(
          critter.pauseRemainingMs
        ),
      steeringRateBefore:
        normaliseOptionalFiniteNumber(
          critter.steeringRate
        ),
      steeringRemainingMsBefore:
        normaliseOptionalFiniteNumber(
          critter.steeringRemainingMs
        )
    };

    this.captureRecordsByCritterId.set(
      record.critterId,
      record
    );

    stampCapturedCritter({
      critter,
      record
    });

    pinCritterToCapture(
      critter,
      record
    );

    this.captureCount +=
      1;

    return record;
  }

  #showVisibleCaptureOverlay(
    request
  ) {
    if (
      !this.api?.captures
    ) {
      return null;
    }

    try {
      this.api.captures.clearByEntity(
        request.entityId,
        {
          sourceModuleId:
            MODULE_ID,
          entityType:
            "critter",
          reason:
            "refresh-critter-capture"
        }
      );
    } catch (_error) {
      // Continue; show() can still replace the stable entity capture identity.
    }

    const beforeState =
      readCapturedWebStateSafely(
        this.api
      );

    let descriptor;

    try {
      descriptor =
        this.api.captures.show({
          ...request,
          aboveTokens:
            true
        });
    } catch (_error) {
      this.#invalidateApiReference();

      return null;
    }

    if (
      didCaptureBecomeVisible({
        beforeState,
        afterState:
          readCapturedWebStateSafely(
            this.api
          ),
        captureId:
          descriptor?.captureId
      })
    ) {
      return descriptor;
    }

    try {
      descriptor =
        this.api.captures.show({
          ...request,
          captureId:
            descriptor?.captureId,
          aboveTokens:
            false
        });
    } catch (_error) {
      this.#removeCaptureOverlay(
        {
          captureId:
            descriptor?.captureId,
          critterId:
            request.entityId
        },
        "capture-render-failed"
      );

      this.#invalidateApiReference();

      return null;
    }

    if (
      didCaptureBecomeVisible({
        beforeState,
        afterState:
          readCapturedWebStateSafely(
            this.api
          ),
        captureId:
          descriptor?.captureId
      })
    ) {
      return descriptor;
    }

    this.#removeCaptureOverlay(
      {
        captureId:
          descriptor?.captureId,
        critterId:
          request.entityId
      },
      "capture-render-unavailable"
    );

    return null;
  }

  #releaseRecord(
    record,
    {
      reason,
      addAvoidance,
      currentTime,
      removeOverlay =
        true
    }
  ) {
    this.captureRecordsByCritterId.delete(
      record.critterId
    );

    if (
      removeOverlay
    ) {
      this.#removeCaptureOverlay(
        record,
        reason,
        {
          clearEntityFallback: true
        }
      );
    }

    const critter =
      record.critter;

    if (
      critter &&
      typeof critter ===
        "object" &&
      resolveCritterLifecycle(critter) === record.lifecycle
    ) {
      critter.animationPaused =
        record.animationPausedBefore ===
          true;

      critter.currentSpeed =
        record.currentSpeedBefore ??
        critter.baseSpeed ??
        critter.speed ??
        critter.currentSpeed;

      critter.paused =
        addAvoidance ===
          true
          ? false
          : record.pausedBefore ===
            true;

      critter.pauseRemainingMs =
        addAvoidance ===
          true
          ? 0
          : record.pauseRemainingMsBefore ??
            0;

      critter.steeringRate =
        record.steeringRateBefore ??
        0;

      critter.steeringRemainingMs =
        record.steeringRemainingMsBefore ??
        0;

      clearCritterWebCaptureRuntimeState(
        critter,
        {
          clearAvoidance:
            false
        }
      );

      if (
        addAvoidance ===
          true
      ) {
        this.#rememberAvoidedWeb({
          critter,
          webId:
            record.webId,
          currentTime
        });

        applyEscapedCritterState({
          critter,
          record,
          currentTime
        });
      }
    }
  }

  #removeCaptureOverlay(
    record,
    reason,
    {
      clearEntityFallback =
        false
    } = {}
  ) {
    const captureApi = record.captureApi ?? this.api;
    if (!captureApi) {
      return;
    }

    let operationFailed =
      false;

    let removalResult =
      null;

    if (record.captureId) {
      try {
        removalResult =
          captureApi.captures.remove(
            record.captureId,
            {
              reason
            }
          );
      } catch (_error) {
        operationFailed =
          true;
      }
    }

    /*
     * Entity-wide cleanup is deliberately restricted to terminal capture
     * outcomes. The render-probe paths also call this helper while deciding
     * whether an above- or below-token overlay is usable; clearing by entity
     * there can delete the capture that was just shown.
     *
     * On terminal release, use the broader cleanup only when the
     * capture-ID removal explicitly failed or the old capture is still present
     * in Dynamic Webs' capture state. This removes stale overlays without
     * touching a healthy capture during its active lifetime.
     */
    if (
      clearEntityFallback ===
        true &&
      (
        !record.captureId ||
        operationFailed ||
        removalResult ===
          false ||
        isCaptureRecordStillPresent(
          captureApi,
          record
        )
      )
    ) {
      try {
        captureApi.captures.clearByEntity(
          record.critterId,
          {
            sourceModuleId:
              MODULE_ID,
            entityType:
              "critter",
            reason
          }
        );
      } catch (_error) {
        operationFailed =
          true;
      }
    }

    if (operationFailed) {
      this.#invalidateApiReference(captureApi);

      // The overlay is transient. Dynamic Webs clears it on Scene teardown.
    }
  }

  #rememberAvoidedWeb({
    critter,
    webId,
    currentTime
  }) {
    const critterId =
      normaliseOptionalIdentifier(
        critter?.id
      );

    const avoidedWebId =
      normaliseOptionalIdentifier(
        webId
      );

    if (
      !critterId ||
      !avoidedWebId
    ) {
      return;
    }

    let record =
      this.avoidanceByCritterId.get(
        critterId
      );

    const lifecycle =
      resolveCritterLifecycle(
        critter
      );

    const now =
      normaliseCurrentTime(
        currentTime
      );

    if (
      !record ||
      record.lifecycle !==
        lifecycle
    ) {
      record = {
        lifecycle,
        expiresAtByWebId:
          new Map()
      };

      this.avoidanceByCritterId.set(
        critterId,
        record
      );
    }

    const expiresAtByWebId =
      resolveAvoidanceExpiryMap(
        record,
        now
      );

    expiresAtByWebId.set(
      avoidedWebId,
      now +
        WEB_RECAPTURE_IMMUNITY_MS
    );

    critter.webAvoidedWebIds =
      Array.from(
        expiresAtByWebId.keys()
      ).sort();

    critter.webAvoidanceLastWebId =
      avoidedWebId;

    critter.webAvoidanceStartedAt =
      now;
  }

  #getAvoidedWebIds(
    critter,
    currentTime =
      this.lastStepAt ??
      Date.now()
  ) {
    const critterId =
      normaliseOptionalIdentifier(
        critter?.id
      );

    if (!critterId) {
      return new Set();
    }

    const record =
      this.avoidanceByCritterId.get(
        critterId
      );

    if (
      !record ||
      record.lifecycle !==
        resolveCritterLifecycle(
          critter
        )
    ) {
      this.avoidanceByCritterId.delete(
        critterId
      );

      syncCritterAvoidedWebIds(
        critter,
        []
      );

      return new Set();
    }

    const now =
      normaliseCurrentTime(
        currentTime
      );

    const expiresAtByWebId =
      resolveAvoidanceExpiryMap(
        record,
        now
      );

    for (
      const [
        webId,
        expiresAt
      ] of expiresAtByWebId
    ) {
      if (
        now >=
          expiresAt
      ) {
        expiresAtByWebId.delete(
          webId
        );
      }
    }

    if (
      expiresAtByWebId.size ===
        0
    ) {
      this.avoidanceByCritterId.delete(
        critterId
      );

      syncCritterAvoidedWebIds(
        critter,
        []
      );

      return new Set();
    }

    const avoidedWebIds =
      new Set(
        expiresAtByWebId.keys()
      );

    syncCritterAvoidedWebIds(
      critter,
      avoidedWebIds
    );

    return avoidedWebIds;
  }

  #getCurrentRecord(
    critter
  ) {
    const critterId =
      normaliseOptionalIdentifier(
        critter?.id
      );

    if (!critterId) {
      return null;
    }

    const record =
      this.captureRecordsByCritterId.get(
        critterId
      ) ??
      null;

    if (
      !record ||
      record.critter !== critter ||
      record.lifecycle !==
        resolveCritterLifecycle(
          critter
        )
    ) {
      return null;
    }

    return record;
  }
}

function createMovementRequest({
  critter,
  previousPosition
}) {
  const entityId =
    normaliseOptionalIdentifier(
      critter?.id
    );

  if (!entityId) {
    return null;
  }

  const elevation =
    resolveCritterElevation(
      critter
    );

  /*
   * A finite point elevation is the normal movement-query contract. Avoid
   * cloning and freezing the complete band for every query when that band
   * will not cross the module boundary.
   */
  const elevationBand =
    elevation ===
      null
      ? normaliseElevationBand(
          critter.elevationBand
        )
      : null;

  if (
    elevation ===
      null &&
    !elevationBand
  ) {
    return null;
  }

  const request = {
    sourceModuleId:
      MODULE_ID,
    entityType:
      "critter",
    entityId,
    from:
      previousPosition,
    to: {
      x:
        critter.x,
      y:
        critter.y
    },
    collisionRadiusPx:
      resolveCritterCollisionRadiusPx(
        critter
      ),
    categories:
      CAPTURE_WEB_CATEGORIES
  };

  /*
   * Dynamic Webs and Ambient Critters own their level identifiers
   * independently. Crossing the module boundary with Ambient Critters' opaque
   * levelId can therefore reject otherwise compatible web geometry. Elevation
   * is the shared physical contract, so submit one neutral compatibility
   * filter rather than combining identifiers from one module with bands from
   * another.
   */
  if (
    elevation !==
      null
  ) {
    request.elevation =
      elevation;
  } else {
    request.elevationBand =
      elevationBand;
  }

  return request;
}

function incrementProfilerQueryWithoutMovementCall(
  profilerFrame
) {
  const counters =
    profilerFrame?.movement?.dynamicWebs?.counters;

  if (
    !counters ||
    typeof counters !==
      "object"
  ) {
    return;
  }

  counters.queryWithoutRecordedMovementCallCount =
    normaliseNonNegativeInteger(
      counters.queryWithoutRecordedMovementCallCount
    ) +
    1;
}

function normaliseNonNegativeInteger(
  value
) {
  const number =
    Number(
      value
    );

  return Number.isInteger(
    number
  ) &&
    number >
      0
    ? number
    : 0;
}

function isEmptyInteractionResult(
  result
) {
  if (
    result ===
      null ||
    result ===
      undefined
  ) {
    return true;
  }

  if (
    Array.isArray(
      result
    )
  ) {
    return result.length ===
      0;
  }

  return (
    Array.isArray(
      result?.webHits
    ) &&
    result.webHits.length ===
      0
  );
}

function collectInteractionHits(
  result
) {
  const candidates =
    Array.isArray(
      result
    )
      ? result
      : Array.isArray(
          result?.webHits
        )
        ? result.webHits
        : [
            ...normaliseIdentifierArray(
              result?.enteredWebIds
            ).map(
              webId => ({
                webId
              })
            ),
            ...normaliseIdentifierArray(
              result?.intersectedWebIds
            ).map(
              webId => ({
                webId
              })
            ),
            ...normaliseIdentifierArray(
              result?.currentWebIds
            ).map(
              webId => ({
                webId
              })
            )
          ];

  const hitsByWebId =
    new Map();

  for (
    const candidate of
    candidates
  ) {
    const webId =
      normaliseOptionalIdentifier(
        candidate?.webId
      );

    if (
      !webId ||
      hitsByWebId.has(
        webId
      )
    ) {
      continue;
    }

    hitsByWebId.set(
      webId,
      Object.freeze({
        ...candidate,
        webId
      })
    );
  }

  return Array.from(
    hitsByWebId.values()
  );
}

function resolveAvoidanceExpiryMap(
  record,
  currentTime
) {
  if (
    record?.expiresAtByWebId instanceof
      Map
  ) {
    return record.expiresAtByWebId;
  }

  const expiresAtByWebId =
    new Map();

  if (
    record?.webIds instanceof
      Set
  ) {
    for (
      const webId of
      record.webIds
    ) {
      const identifier =
        normaliseOptionalIdentifier(
          webId
        );

      if (identifier) {
        expiresAtByWebId.set(
          identifier,
          currentTime +
            WEB_RECAPTURE_IMMUNITY_MS
        );
      }
    }
  }

  record.expiresAtByWebId =
    expiresAtByWebId;

  delete record.webIds;

  return expiresAtByWebId;
}

function syncCritterAvoidedWebIds(
  critter,
  webIds
) {
  if (
    !critter ||
    typeof critter !==
      "object"
  ) {
    return;
  }

  critter.webAvoidedWebIds =
    Array.from(
      webIds
    ).sort();
}

function rejectMovementIntoAvoidedWeb({
  critter,
  previousPosition,
  webId,
  currentTime
}) {
  const attemptedPosition = {
    x:
      critter.x,
    y:
      critter.y
  };

  applyCritterPosition(
    critter,
    previousPosition
  );

  const incomingRotation =
    resolveMovementHeading(
      previousPosition,
      attemptedPosition,
      critter.rotation
    );

  critter.rotation =
    normaliseRotation(
      incomingRotation +
      Math.PI
    );

  critter.steeringRate =
    0;

  critter.steeringRemainingMs =
    WEB_AVOIDANCE_STEERING_RETENTION_MS;

  critter.paused =
    false;

  critter.pauseRemainingMs =
    0;

  critter.webAvoidanceLastWebId =
    webId;

  critter.webAvoidanceRejectedAt =
    currentTime;

  critter.webAvoidanceGraceWebId =
    webId;

  critter.webAvoidanceGraceUntil =
    currentTime +
    WEB_AVOIDANCE_STEERING_RETENTION_MS;
}

function applyEscapedCritterState({
  critter,
  record,
  currentTime
}) {
  const escapePoint =
    isFinitePoint(
      record?.approachPoint
    )
      ? record.approachPoint
      : record?.point;

  applyCritterPosition(
    critter,
    escapePoint
  );

  critter.rotation =
    normaliseRotation(
      resolveFiniteNumber(
        record?.incomingRotation,
        critter.rotation
      ) +
      Math.PI
    );

  critter.steeringRate =
    0;

  critter.steeringRemainingMs =
    WEB_ESCAPE_STRAIGHT_RETENTION_MS;

  critter.paused =
    false;

  critter.pauseRemainingMs =
    0;

  critter.webAvoidanceGraceWebId =
    record?.webId ??
    null;

  critter.webAvoidanceGraceUntil =
    currentTime +
    WEB_ESCAPE_STRAIGHT_RETENTION_MS;
}

function isAvoidanceGraceActive({
  critter,
  webId,
  currentTime
}) {
  const graceWebId =
    normaliseOptionalIdentifier(
      critter?.webAvoidanceGraceWebId
    );

  const graceUntil =
    normaliseOptionalFiniteNumber(
      critter?.webAvoidanceGraceUntil
    );

  if (
    graceWebId ===
      webId &&
    graceUntil !==
      null &&
    currentTime <
      graceUntil
  ) {
    return true;
  }

  if (
    graceUntil ===
      null ||
    currentTime >=
      graceUntil
  ) {
    critter.webAvoidanceGraceWebId =
      null;

    critter.webAvoidanceGraceUntil =
      null;
  }

  return false;
}

function stampCapturedCritter({
  critter,
  record
}) {
  critter.webCaptured =
    true;

  critter.webCaptureId =
    record.captureId;

  critter.webCaptureSourceWebId =
    record.webId;

  critter.webCaptureStartedAt =
    record.startedAt;

  critter.webCaptureExpiresAt =
    record.expiresAt;

  critter.webCapturePoint =
    record.point;

  critter.webCaptureAnimationPausedBefore =
    record.animationPausedBefore;
}

function pinCritterToCapture(
  critter,
  record
) {
  applyCritterPosition(
    critter,
    record.point
  );

  critter.animationPaused =
    true;

  critter.paused =
    true;

  critter.pauseRemainingMs =
    Math.max(
      0,
      record.expiresAt -
      Date.now()
    );

  critter.currentSpeed =
    0;

  critter.steeringRate =
    0;

  critter.steeringRemainingMs =
    0;
}

function applyCritterPosition(
  critter,
  point
) {
  if (
    !critter ||
    !isFinitePoint(
      point
    )
  ) {
    return;
  }

  critter.x =
    point.x;

  critter.y =
    point.y;

  const sprite =
    critter.sprite;

  if (
    !sprite ||
    sprite.destroyed ===
      true
  ) {
    return;
  }

  if (
    typeof sprite.position?.set ===
      "function"
  ) {
    sprite.position.set(
      point.x,
      point.y
    );
  }

  if ("x" in sprite) {
    sprite.x =
      point.x;
  }

  if ("y" in sprite) {
    sprite.y =
      point.y;
  }
}

function resolveCapturePoint({
  interactionHit,
  previousPosition,
  currentPosition
}) {
  const candidatePoints = [
    interactionHit?.point,
    interactionHit?.contact,
    interactionHit?.intersection,
    interactionHit?.nearestPoint,
    {
      x:
        interactionHit?.contactX,
      y:
        interactionHit?.contactY
    },
    {
      x:
        interactionHit?.intersectionX,
      y:
        interactionHit?.intersectionY
    },
    currentPosition,
    previousPosition
  ];

  for (
    const candidate of
    candidatePoints
  ) {
    if (
      isFinitePoint(
        candidate
      )
    ) {
      return Object.freeze({
        x:
          Number(
            candidate.x
          ),
        y:
          Number(
            candidate.y
          )
      });
    }
  }

  return Object.freeze({
    x:
      0,
    y:
      0
  });
}

function resolveMovementHeading(
  from,
  to,
  fallback =
    0
) {
  if (
    isFinitePoint(
      from
    ) &&
    isFinitePoint(
      to
    )
  ) {
    const deltaX =
      Number(
        to.x
      ) -
      Number(
        from.x
      );

    const deltaY =
      Number(
        to.y
      ) -
      Number(
        from.y
      );

    if (
      Math.abs(
        deltaX
      ) +
      Math.abs(
        deltaY
      ) >
        0.0001
    ) {
      return Math.atan2(
        deltaY,
        deltaX
      );
    }
  }

  return resolveFiniteNumber(
    fallback,
    0
  );
}

function isCaptureRecordStillPresent(
  api,
  record
) {
  const state =
    readCapturedWebStateSafely(
      api
    );

  if (
    !Array.isArray(
      state?.captures
    )
  ) {
    return false;
  }

  const captureId =
    normaliseOptionalIdentifier(
      record?.captureId
    );

  const critterId =
    normaliseOptionalIdentifier(
      record?.critterId
    );

  return state.captures.some(
    capture =>
      (
        captureId &&
        capture?.captureId ===
          captureId
      ) ||
      (
        !captureId &&
        critterId &&
        capture?.entityId ===
          critterId &&
        capture?.sourceModuleId ===
          MODULE_ID &&
        capture?.entityType ===
          "critter"
      )
  );
}

function readCapturedWebStateSafely(
  api
) {
  try {
    return api?.captures?.getState?.() ??
      null;
  } catch (_error) {
    return null;
  }
}

function didCaptureBecomeVisible({
  beforeState,
  afterState,
  captureId
}) {
  const identifier =
    normaliseOptionalIdentifier(
      captureId
    );

  if (
    !identifier ||
    !afterState
  ) {
    return false;
  }

  const stored =
    Array.isArray(
      afterState.captures
    ) &&
    afterState.captures.some(
      capture =>
        capture?.captureId ===
          identifier
    );

  if (!stored) {
    return false;
  }

  const beforeVisible =
    resolveFiniteNumber(
      beforeState?.visibleCaptureCount,
      0
    );

  const afterVisible =
    resolveFiniteNumber(
      afterState.visibleCaptureCount,
      0
    );

  const existedBefore =
    Array.isArray(
      beforeState?.captures
    ) &&
    beforeState.captures.some(
      capture =>
        capture?.captureId ===
          identifier
    );

  return existedBefore
    ? afterVisible >=
        beforeVisible
    : afterVisible >
        beforeVisible;
}

function normaliseElevationBand(
  value
) {
  const bottom =
    Number(
      value?.bottom
    );

  const top =
    Number(
      value?.top
    );

  if (
    !Number.isFinite(
      bottom
    ) &&
    !Number.isFinite(
      top
    )
  ) {
    return null;
  }

  const safeBottom =
    Number.isFinite(
      bottom
    )
      ? bottom
      : top;

  const safeTop =
    Number.isFinite(
      top
    )
      ? top
      : safeBottom;

  return Object.freeze({
    bottom:
      Math.min(
        safeBottom,
        safeTop
      ),
    top:
      Math.max(
        safeBottom,
        safeTop
      )
  });
}

function areCrittersLevelCompatible(
  first,
  second,
  {
    sharedWebId = null
  } = {}
) {
  if (
    normaliseOptionalIdentifier(
      sharedWebId
    )
  ) {
    return true;
  }

  const firstPhysicalBand =
    resolveCritterPhysicalElevationBand(
      first
    );

  const secondPhysicalBand =
    resolveCritterPhysicalElevationBand(
      second
    );

  if (
    firstPhysicalBand &&
    secondPhysicalBand
  ) {
    return (
      firstPhysicalBand.bottom <=
        secondPhysicalBand.top &&
      firstPhysicalBand.top >=
        secondPhysicalBand.bottom
    );
  }

  const firstLevelId =
    normaliseOptionalIdentifier(
      first?.levelId
    );

  const secondLevelId =
    normaliseOptionalIdentifier(
      second?.levelId
    );

  if (
    firstLevelId &&
    secondLevelId
  ) {
    return firstLevelId ===
      secondLevelId;
  }

  return true;
}

function resolveCritterPhysicalElevationBand(
  critter
) {
  const explicitBand =
    normaliseElevationBand(
      critter?.elevationBand
    ) ??
    normaliseElevationBand(
      critter?.populationLevel?.elevationBand
    );

  if (explicitBand) {
    return explicitBand;
  }

  const elevation =
    resolveCritterElevation(
      critter
    );

  return elevation ===
    null
    ? null
    : Object.freeze({
        bottom:
          elevation,
        top:
          elevation
      });
}

function collectRuntimeCrittersById(
  runtime
) {
  const crittersById =
    new Map();

  for (
    const critter of
    Array.isArray(
      runtime?.critters
    )
      ? runtime.critters
      : []
  ) {
    const critterId =
      normaliseOptionalIdentifier(
        critter?.id
      );

    if (critterId) {
      crittersById.set(
        critterId,
        critter
      );
    }
  }

  return crittersById;
}

function isCritterAliveForWebCapture(
  critter
) {
  return Boolean(
    critter &&
    critter.clientDensitySuppressed !== true &&
    typeof critter ===
      "object" &&
    critter.hidden !==
      true &&
    critter.timeSensitivityActive !==
      false &&
    critter.squashPending !==
      true &&
    !critter.deathRecord &&
    ![
      "dead-hold",
      "fading"
    ].includes(
      critter.lifecycleState
    ) &&
    isFiniteCritterPosition(
      critter
    )
  );
}

function isFiniteCritterPosition(
  critter
) {
  return Number.isFinite(
    Number(
      critter?.x
    )
  ) &&
    Number.isFinite(
      Number(
        critter?.y
      )
    );
}

function isFinitePoint(
  point
) {
  return Number.isFinite(
    Number(
      point?.x
    )
  ) &&
    Number.isFinite(
      Number(
        point?.y
      )
    );
}

function resolveCritterLifecycle(
  critter
) {
  const lifecycle =
    Number(
      critter?.lifecycle
    );

  return Number.isInteger(
    lifecycle
  ) &&
    lifecycle >=
      0
    ? lifecycle
    : 0;
}

function normaliseCurrentTime(
  value
) {
  const time =
    Number(
      value
    );

  return Number.isFinite(
    time
  )
    ? time
    : Date.now();
}

function normaliseOptionalIdentifier(
  value
) {
  if (
    value ===
      null ||
    value ===
      undefined
  ) {
    return null;
  }

  const identifier =
    String(
      value
    ).trim();

  return identifier ||
    null;
}

function normaliseIdentifierArray(
  values
) {
  return (
    Array.isArray(
      values
    )
      ? values
      : []
  )
    .map(
      normaliseOptionalIdentifier
    )
    .filter(
      Boolean
    );
}

function normaliseOptionalFiniteNumber(
  value
) {
  const number =
    Number(
      value
    );

  return Number.isFinite(
    number
  )
    ? number
    : null;
}

function resolveFiniteNumber(
  value,
  fallback
) {
  const number =
    Number(
      value
    );

  return Number.isFinite(
    number
  )
    ? number
    : fallback;
}

function normaliseRotation(
  value
) {
  const fullRotation =
    Math.PI *
    2;

  let rotation =
    resolveFiniteNumber(
      value,
      0
    ) %
    fullRotation;

  if (
    rotation <
      -Math.PI
  ) {
    rotation +=
      fullRotation;
  } else if (
    rotation >
      Math.PI
  ) {
    rotation -=
      fullRotation;
  }

  return rotation;
}

function isCapturedPreyBlockedByWall({
  predator,
  prey,
  wallSegments,
  destinationTolerancePx
}) {
  if (
    !Array.isArray(
      wallSegments
    ) ||
    wallSegments.length ===
      0
  ) {
    return false;
  }

  const start = {
    x:
      Number(
        predator?.x
      ),
    y:
      Number(
        predator?.y
      )
  };

  const end = {
    x:
      Number(
        prey?.x
      ),
    y:
      Number(
        prey?.y
      )
  };

  if (
    !isFinitePoint(
      start
    ) ||
    !isFinitePoint(
      end
    )
  ) {
    return true;
  }

  const pathLength =
    Math.hypot(
      end.x -
        start.x,
      end.y -
        start.y
    );

  if (
    pathLength <=
      0.000001
  ) {
    return false;
  }

  const startToleranceFraction =
    Math.min(
      0.25,
      1 /
        pathLength
    );

  const destinationToleranceFraction =
    Math.min(
      0.95,
      Math.max(
        0,
        Number(
          destinationTolerancePx
        ) ||
          0
      ) /
        pathLength
    );

  return wallSegments.some(
    wallSegment =>
      movementPathIntersectsWall({
        start,
        end,
        wallSegment,
        minimumPathFraction:
          startToleranceFraction,
        maximumPathFraction:
          1 -
          destinationToleranceFraction
      })
  );
}

function movementPathIntersectsWall({
  start,
  end,
  wallSegment,
  minimumPathFraction,
  maximumPathFraction
}) {
  const wall =
    normaliseBlockingWallSegment(
      wallSegment
    );

  if (
    !wall ||
    maximumPathFraction <=
      minimumPathFraction
  ) {
    return false;
  }

  const pathX =
    end.x -
    start.x;

  const pathY =
    end.y -
    start.y;

  const wallX =
    wall.x2 -
    wall.x1;

  const wallY =
    wall.y2 -
    wall.y1;

  const offsetX =
    wall.x1 -
    start.x;

  const offsetY =
    wall.y1 -
    start.y;

  const denominator =
    cross2d(
      pathX,
      pathY,
      wallX,
      wallY
    );

  if (
    Math.abs(
      denominator
    ) <=
      0.000001
  ) {
    if (
      Math.abs(
        cross2d(
          offsetX,
          offsetY,
          pathX,
          pathY
        )
      ) >
        0.000001
    ) {
      return false;
    }

    const pathLengthSquared =
      pathX *
        pathX +
      pathY *
        pathY;

    const firstFraction =
      (
        offsetX *
          pathX +
        offsetY *
          pathY
      ) /
      pathLengthSquared;

    const secondFraction =
      (
        (
          wall.x2 -
          start.x
        ) *
          pathX +
        (
          wall.y2 -
          start.y
        ) *
          pathY
      ) /
      pathLengthSquared;

    const overlapStart =
      Math.max(
        minimumPathFraction,
        Math.min(
          firstFraction,
          secondFraction
        )
      );

    const overlapEnd =
      Math.min(
        maximumPathFraction,
        Math.max(
          firstFraction,
          secondFraction
        )
      );

    return overlapEnd >=
      overlapStart;
  }

  const pathFraction =
    cross2d(
      offsetX,
      offsetY,
      wallX,
      wallY
    ) /
    denominator;

  const wallFraction =
    cross2d(
      offsetX,
      offsetY,
      pathX,
      pathY
    ) /
    denominator;

  return pathFraction >
    minimumPathFraction &&
    pathFraction <
      maximumPathFraction &&
    wallFraction >=
      -0.000001 &&
    wallFraction <=
      1.000001;
}

function normaliseBlockingWallSegment(
  wallSegment
) {
  const x1 =
    Number(
      wallSegment?.x1 ??
      wallSegment?.startX ??
      wallSegment?.a?.x ??
      wallSegment?.from?.x
    );

  const y1 =
    Number(
      wallSegment?.y1 ??
      wallSegment?.startY ??
      wallSegment?.a?.y ??
      wallSegment?.from?.y
    );

  const x2 =
    Number(
      wallSegment?.x2 ??
      wallSegment?.endX ??
      wallSegment?.b?.x ??
      wallSegment?.to?.x
    );

  const y2 =
    Number(
      wallSegment?.y2 ??
      wallSegment?.endY ??
      wallSegment?.b?.y ??
      wallSegment?.to?.y
    );

  if (
    !Number.isFinite(
      x1
    ) ||
    !Number.isFinite(
      y1
    ) ||
    !Number.isFinite(
      x2
    ) ||
    !Number.isFinite(
      y2
    ) ||
    (
      x1 ===
        x2 &&
      y1 ===
        y2
    )
  ) {
    return null;
  }

  return {
    x1,
    y1,
    x2,
    y2
  };
}

function cross2d(
  firstX,
  firstY,
  secondX,
  secondY
) {
  return firstX *
    secondY -
    firstY *
    secondX;
}

function square(
  value
) {
  return value *
    value;
}

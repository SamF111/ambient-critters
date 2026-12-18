// scripts/critters/predation/predationBehaviour.js

/**
 * Shared render-local predation helpers.
 *
 * Species modules still own their movement and animation decisions. This file
 * only centralises plain runtime prey lookup, coarse prey-density diagnostics,
 * catch geometry, and temporary visual consumption state so future predators do
 * not have to duplicate the bat implementation.
 */

import {areCrittersOnCompatibleFloors, getNearbyCritterSnapshots} from "../../critterState/critterPerception.js";
import {getPopulationPreparationCache, getSimulationPreparationCache} from "../../simulation/movement/populationMovementContext.js";
const PREY_RESTORE_CACHE = Symbol("ambient-critters.prey-restore-step");
const PREDATION_PASS_TYPE_ROSTERS = Symbol("predation-runtime-pass-type-rosters");
const SMALL_PREDATION_ROSTER_LIMIT = 128;
let consumptionRevision = 0;
let membershipRevision = 0;

/**
 * Invalidate after changing runtime membership, IDs/types, or cooldown fields
 * directly inside a behaviour pass. Ordinary consumption handles this itself.
 * A new pass automatically starts with fresh preparation.
 */
export function invalidatePredationRuntime() {
  consumptionRevision += 1;
  membershipRevision += 1;
}

const DEFAULT_CONSUMED_UNTIL_FIELDS =
  Object.freeze([
    "predationConsumedUntil"
  ]);

const DEFAULT_PREY_TYPE_IDS =
  Object.freeze([]);

const PREDATION_RUNTIME_INDEX_CACHE_KEY =
  Symbol(
    "ambient-critters.predation-runtime-index"
  );

/**
 * Resolve configured prey type IDs.
 *
 * @param {object} preset - Predator preset or configuration.
 * @param {object} [options={}] - Resolution options.
 * @param {string} [options.fieldName="preyTypeIds"] - Config field name.
 * @param {readonly string[]} [options.fallbackTypeIds=[]] - Fallback prey IDs.
 * @returns {string[]} Unique prey type IDs.
 */
export function resolvePredationPreyTypeIds(
  preset,
  {
    fieldName = "preyTypeIds",
    fallbackTypeIds = DEFAULT_PREY_TYPE_IDS
  } = {}
) {
  const configuredTypeIds =
    Array.isArray(
      preset?.[fieldName]
    )
      ? preset[fieldName]
      : fallbackTypeIds;

  const seen =
    new Set();

  const typeIds =
    [];

  for (const typeId of configuredTypeIds) {
    const normalisedTypeId =
      normaliseOptionalIdentifier(
        typeId
      );

    if (
      !normalisedTypeId ||
      seen.has(
        normalisedTypeId
      )
    ) {
      continue;
    }

    seen.add(
      normalisedTypeId
    );

    typeIds.push(
      normalisedTypeId
    );
  }

  return typeIds.length >
    0
    ? typeIds
    : Array.isArray(
        preset?.[fieldName]
      )
      ? []
      : Array.from(
          fallbackTypeIds
        );
}

/**
 * Return the mutable critter collection available to predator behaviour.
 *
 * @param {object} context - Behaviour update context.
 * @returns {object[]} Runtime critter states.
 */
export function collectPredationRuntimeCritters(
  context
) {
  const candidates = [
    context?.perceptionCritters,
    context?.critters,
    context?.runtime?.critters,
    context?.frame?.runtime?.critters,
    context?.population?.critters,
    context?.frame?.population?.critters
  ];

  for (
    const candidate of
    candidates
  ) {
    if (
      Array.isArray(
        candidate
      )
    ) {
      return candidate;
    }
  }

  return [];
}

/** Use the pass's stable type membership while reading live position and eligibility. */
export function collectSmallPredationTypeRoster(context, typeId) {
  const critters = collectPredationRuntimeCritters(context);
  const passCache = getSimulationPreparationCache(context);
  if (!passCache || typeof typeId !== "string" || !typeId ||
      critters.length < SMALL_PREDATION_ROSTER_LIMIT) return critters;

  let collections = passCache.get(PREDATION_PASS_TYPE_ROSTERS);
  if (!collections) {
    collections = new WeakMap();
    passCache.set(PREDATION_PASS_TYPE_ROSTERS, collections);
  }
  let collection = collections.get(critters);
  if (collection?.length !== critters.length || collection.membershipRevision !== membershipRevision) {
    // Draft rosters and custom iteration can expose a different membership
    // snapshot. Keep their original single traversal across all types.
    const runtimeRoster = critters === context?.runtime?.critters &&
      Object.getPrototypeOf(critters) === Array.prototype && !Object.hasOwn(critters, Symbol.iterator);
    collection = {
      length: critters.length,
      membershipRevision,
      byType: runtimeRoster ? new Map() : null,
      fullIndex: runtimeRoster ? null : buildPredationRuntimeIndex(critters)
    };
    collections.set(critters, collection);
  }
  if (collection.fullIndex) {
    const typedCritters = collection.fullIndex.crittersByTypeId.get(typeId) ?? DEFAULT_PREY_TYPE_IDS;
    return typedCritters.length < SMALL_PREDATION_ROSTER_LIMIT && typedCritters.length < critters.length / 2
      ? typedCritters : critters;
  }

  let roster = collection.byType.get(typeId);
  if (!roster) {
    roster = buildSmallPredationTypeRoster(critters, typeId);
    collection.byType.set(typeId, roster);
  }
  return roster;
}

function buildSmallPredationTypeRoster(critters, typeId) {
  const limit = Math.min(SMALL_PREDATION_ROSTER_LIMIT, critters.length / 2);
  const roster = [];
  for (const critter of critters) {
    if (!critter || typeof critter !== "object" || critter.typeId !== typeId) continue;
    roster.push(critter);
    // Large groups keep using the source collection's live spatial query.
    if (roster.length >= limit) return critters;
  }
  return roster.length > 0 ? roster : DEFAULT_PREY_TYPE_IDS;
}

/**
 * Find a mutable runtime critter by ID.
 *
 * @param {object} context - Behaviour update context.
 * @param {unknown} critterId - Candidate critter ID.
 * @returns {object|null} Matching critter state or null.
 */
export function findMutablePredationCritterById(
  context,
  critterId
) {
  const id =
    normaliseOptionalIdentifier(
      critterId
    );

  if (!id) {
    return null;
  }

  return resolvePredationRuntimeIndex(
    context
  ).crittersById.get(
    id
  ) ??
    null;
}

/**
 * Determine whether one runtime critter is available prey.
 *
 * @param {object} options - Candidate options.
 * @param {object} options.candidate - Candidate prey state.
 * @param {object|null} [options.predator=null] - Predator whose floor the prey must share.
 * @param {number} options.currentTime - Current timestamp.
 * @param {readonly string[]} options.preyTypeIds - Accepted type IDs.
 * @param {readonly string[]} [options.consumedUntilFieldNames]
 *   Consumption cooldown fields to honour.
 * @returns {boolean} True when the candidate may be hunted.
 */
export function isPredationPreyCandidate({
  candidate,
  predator = null,
  currentTime,
  preyTypeIds,
  consumedUntilFieldNames = DEFAULT_CONSUMED_UNTIL_FIELDS
}) {
  return Boolean(
    candidate &&
    typeof candidate ===
      "object" &&
    Array.isArray(
      preyTypeIds
    ) &&
    preyTypeIds.includes(
      candidate.typeId
    ) &&
    candidate.timeSensitivityActive !==
      false &&
    candidate.clientDensitySuppressed !== true &&
    candidate.hidden !==
      true &&
    candidate.visible !==
      false &&
    candidate.renderable !==
      false &&
    candidate.webCaptured !==
      true &&
    !candidate.deathRecord &&
    candidate.squashPending !==
      true &&
    isPreyConsumptionCooldownExpired({
      candidate,
      currentTime,
      consumedUntilFieldNames
    }) &&
    Number.isFinite(
      candidate.x
    ) &&
    Number.isFinite(
      candidate.y
    ) && areCrittersOnCompatibleFloors(predator, candidate)
  );
}

/**
 * Find the nearest available prey in range.
 *
 * @param {object} options - Search options.
 * @param {object} options.predator - Predator runtime state.
 * @param {object} options.preset - Predator preset.
 * @param {object} options.context - Behaviour update context.
 * @param {number} options.currentTime - Current timestamp.
 * @param {number|null} [options.searchRadiusPx=null] - Explicit radius.
 * @param {readonly string[]} [options.preyTypeIds] - Pre-resolved prey IDs.
 * @param {readonly string[]} [options.fallbackTypeIds=[]] - Fallback prey IDs.
 * @param {readonly string[]} [options.consumedUntilFieldNames]
 *   Consumption cooldown fields to honour.
 * @returns {object|null} Nearest prey or null.
 */
export function findPredationPrey({
  predator,
  preset,
  context,
  currentTime,
  searchRadiusPx = null,
  preyTypeIds = null,
  fallbackTypeIds = DEFAULT_PREY_TYPE_IDS,
  consumedUntilFieldNames = DEFAULT_CONSUMED_UNTIL_FIELDS
}) {
  const radiusPx =
    resolvePredationSearchRadiusPx({
      preset,
      searchRadiusPx
    });

  const resolvedPreyTypeIds =
    Array.isArray(
      preyTypeIds
    )
      ? preyTypeIds
      : resolvePredationPreyTypeIds(
          preset,
          {
            fallbackTypeIds
          }
        );

  if (
    resolvedPreyTypeIds.length <=
      0
  ) {
    return null;
  }

  const candidateCritters =
    collectPredationRuntimeCrittersByTypeIds(
      context,
      resolvedPreyTypeIds
    );

  /*
   * A missing prey type is common for optional predator/prey combinations.
   * Avoid asking perception and then scanning the complete runtime collection
   * separately for every predator when the fixed-step index already proves
   * that no matching critter exists.
   */
  if (
    candidateCritters.length ===
      0
  ) {
    return null;
  }

  const perceptionTarget =
    typeof context?.perception?.getNearestCritter ===
      "function"
      ? context.perception.getNearestCritter({
          typeIds:
            resolvedPreyTypeIds,
          radiusPx,
          includeHidden:
            false,
          includeDead:
            false
        })
      : typeof context?.getPerception ===
        "function"
        ? context.getPerception({
            typeIds:
              resolvedPreyTypeIds,
            radiusPx,
            includeHidden:
              false,
            includeDead:
              false
          })?.nearestCritter
        : null;

  if (perceptionTarget?.id) {
    const prey =
      findMutablePredationCritterById(
        context,
        perceptionTarget.id
      );

    if (
      isPredationPreyCandidate({
        candidate:
          prey,
        predator,
        currentTime,
        preyTypeIds:
          resolvedPreyTypeIds,
        consumedUntilFieldNames
      })
    ) {
      return prey;
    }
  }

  let bestPrey =
    null;

  let bestDistanceSquared =
    Infinity;

  for (
    const candidate of
    candidateCritters
  ) {
    if (
      !isPredationPreyCandidate({
        candidate,
        predator,
        currentTime,
        preyTypeIds:
          resolvedPreyTypeIds,
        consumedUntilFieldNames
      })
    ) {
      continue;
    }

    const distanceSquared =
      calculateDistanceSquared(
        predator,
        candidate
      );

    if (
      distanceSquared >
        radiusPx *
          radiusPx ||
      distanceSquared >=
        bestDistanceSquared
    ) {
      continue;
    }

    bestPrey =
      candidate;

    bestDistanceSquared =
      distanceSquared;
  }

  return bestPrey;
}

/**
 * Create a coarse prey-density snapshot for diagnostics and future decisions.
 *
 * @param {object} options - Snapshot options.
 * @param {object} options.predator - Predator runtime state.
 * @param {object} options.preset - Predator preset.
 * @param {object} options.context - Behaviour update context.
 * @param {number} options.currentTime - Current timestamp.
 * @param {readonly string[]} [options.preyTypeIds] - Pre-resolved prey IDs.
 * @param {readonly string[]} [options.fallbackTypeIds=[]] - Fallback prey IDs.
 * @param {readonly string[]} [options.consumedUntilFieldNames]
 *   Consumption cooldown fields to honour.
 * @returns {Readonly<object>} Frozen coarse density snapshot.
 */
export function createPredationPreyDensitySnapshot({
  predator,
  preset,
  context,
  currentTime,
  preyTypeIds = null,
  fallbackTypeIds = DEFAULT_PREY_TYPE_IDS,
  consumedUntilFieldNames = DEFAULT_CONSUMED_UNTIL_FIELDS
}) {
  const resolvedPreyTypeIds =
    Array.isArray(
      preyTypeIds
    )
      ? preyTypeIds
      : resolvePredationPreyTypeIds(
          preset,
          {
            fallbackTypeIds
          }
        );

  const eatRadiusPx =
    resolveNonNegativeNumber(
      preset?.preyEatRadiusPx,
      0
    );

  const huntRadiusPx =
    resolveNonNegativeNumber(
      preset?.preyHuntRadiusPx,
      0
    );

  const forageRadiusPx =
    Math.max(
      huntRadiusPx,
      resolveNonNegativeNumber(
        preset?.preyForageRadiusPx,
        huntRadiusPx
      )
    );

  const countsByTypeId =
    {};

  let totalVisiblePreyCount =
    0;

  let adjacentPreyCount =
    0;

  let huntPreyCount =
    0;

  let foragePreyCount =
    0;

  let nearestPreyId =
    null;

  let nearestPreyTypeId =
    null;

  let nearestDistancePx =
    null;

  const candidateCritters =
    collectPredationRuntimeCrittersByTypeIds(
      context,
      resolvedPreyTypeIds
    );

  for (
    const candidate of
    candidateCritters
  ) {
    if (
      !isPredationPreyCandidate({
        candidate,
        predator,
        currentTime,
        preyTypeIds:
          resolvedPreyTypeIds,
        consumedUntilFieldNames
      })
    ) {
      continue;
    }

    const distancePx =
      Math.sqrt(
        calculateDistanceSquared(
          predator,
          candidate
        )
      );

    totalVisiblePreyCount +=
      1;

    countsByTypeId[candidate.typeId] =
      (
        countsByTypeId[candidate.typeId] ??
        0
      ) +
      1;

    if (
      nearestDistancePx ===
        null ||
      distancePx <
        nearestDistancePx
    ) {
      nearestDistancePx =
        distancePx;

      nearestPreyId =
        candidate.id ?? null;

      nearestPreyTypeId =
        candidate.typeId ?? null;
    }

    if (
      distancePx <=
        eatRadiusPx
    ) {
      adjacentPreyCount +=
        1;
    }

    if (
      distancePx <=
        huntRadiusPx
    ) {
      huntPreyCount +=
        1;
    }

    if (
      distancePx <=
        forageRadiusPx
    ) {
      foragePreyCount +=
        1;
    }
  }

  return Object.freeze({
    preyTypeIds:
      Object.freeze(
        [
          ...resolvedPreyTypeIds
        ]
      ),

    totalVisiblePreyCount,

    adjacentPreyCount,

    huntPreyCount,

    foragePreyCount,

    distantPreyCount:
      Math.max(
        0,
        totalVisiblePreyCount -
          foragePreyCount
      ),

    countsByTypeId:
      Object.freeze(
        countsByTypeId
      ),

    nearestPreyId,

    nearestPreyTypeId,

    nearestDistancePx,

    eatRadiusPx,

    huntRadiusPx,

    forageRadiusPx,

    coarseDensity:
      resolveCoarseDensityBand(
        foragePreyCount
      )
  });
}

/**
 * Temporarily hide prey consumed by a predator.
 *
 * @param {object} options - Consumption options.
 * @returns {number} Timestamp when the prey may be restored.
 */
export function consumePredationPrey({
  predator,
  prey,
  currentTime,
  consumedDurationMs,
  consumedByIdField = "predationConsumedById",
  consumedByTypeField = "predationConsumedByTypeId",
  consumedUntilField = "predationConsumedUntil"
}) {
  const durationMs =
    resolveNonNegativeNumber(
      consumedDurationMs,
      0
    );

  const consumedUntil =
    currentTime +
    durationMs;

  prey.predationAlphaBeforeConsume =
    resolvePredationPreyRestoredAlpha(
      prey
    );

  prey.hidden =
    true;

  prey.visible =
    false;

  prey.renderable =
    false;

  prey.alpha =
    0;

  prey.visualAlpha =
    0;

  prey.renderAlpha =
    0;

  prey.predationConsumedById =
    predator?.id ?? null;

  prey.predationConsumedByTypeId =
    predator?.typeId ?? null;

  prey.predationConsumedUntil =
    consumedUntil;

  if (consumedByIdField) {
    prey[consumedByIdField] =
      predator?.id ?? null;
  }

  if (consumedByTypeField) {
    prey[consumedByTypeField] =
      predator?.typeId ?? null;
  }

  if (consumedUntilField) {
    prey[consumedUntilField] =
      consumedUntil;
  }

  if (prey.sprite) {
    prey.sprite.visible =
      false;

    prey.sprite.alpha =
      0;
  }

  consumptionRevision+=1;
  return consumedUntil;
}

/**
 * Restore prey whose temporary predation cooldown has expired.
 *
 * @param {object} options - Restore options.
 * @returns {number} Number of restored prey.
 */
export function restoreConsumedPredationPrey({
  context,
  currentTime,
  consumedByIdField = "predationConsumedById",
  consumedByTypeField = "predationConsumedByTypeId",
  consumedUntilField = "predationConsumedUntil",
  onRestore = null
}) {
  const critters = collectPredationRuntimeCritters(context);
  currentTime = readCooldownDeadline(currentTime);
  if (currentTime === null) return 0;
  const frameCache = getSimulationPreparationCache(context);
  let checks = frameCache?.get(PREY_RESTORE_CACHE);
  const previous = checks?.get(consumedUntilField);
  if (previous && previous.critters === critters && previous.length === critters.length &&
      previous.currentTime <= currentTime && currentTime < previous.nextDeadline &&
      previous.revision === consumptionRevision && previous.consumedByIdField === consumedByIdField &&
      previous.consumedByTypeField === consumedByTypeField && previous.onRestore === onRestore) {
    return 0;
  }
  const revision = consumptionRevision;
  let cacheable = Boolean(frameCache && Object.getPrototypeOf(critters) === Array.prototype &&
    !Object.hasOwn(critters, Symbol.iterator));
  if (typeof context?.speciesProfiler?.recordCounter === "function") {
    context.speciesProfiler.recordCounter("predationRestoreScans", 1);
    context.speciesProfiler.recordCounter("predationRestoreCandidates", critters.length);
  }
  let restoredCount =
    0;
  let nextDeadline = Infinity;

  for (
    const critter of
    critters
  ) {
    if (cacheable && !hasPlainCooldownField(critter, consumedUntilField)) cacheable = false;
    // A cleared deadline is absence, not an expiry at time zero. In particular,
    // Number(null) previously made already-restored prey visible on every scan.
    if (!critter || typeof critter !== "object") continue;
    const deadline = readCooldownDeadline(critter[consumedUntilField]);
    if (deadline === null) continue;
    if (currentTime < deadline) {
      nextDeadline = Math.min(nextDeadline, deadline);
      continue;
    }

    const restoredAlpha =
      resolvePredationPreyRestoredAlpha(
        critter
      );

    critter.hidden =
      false;

    critter.visible =
      true;

    critter.renderable =
      true;

    critter.alpha =
      restoredAlpha;

    critter.visualAlpha =
      restoredAlpha;

    critter.renderAlpha =
      restoredAlpha;

    critter.predationConsumedById =
      null;

    critter.predationConsumedByTypeId =
      null;

    critter.predationConsumedUntil =
      null;

    critter.predationAlphaBeforeConsume =
      null;

    if (consumedByIdField) {
      critter[consumedByIdField] =
        null;
    }

    if (consumedByTypeField) {
      critter[consumedByTypeField] =
        null;
    }

    if (consumedUntilField) {
      critter[consumedUntilField] =
        null;
    }

    if (
      typeof onRestore ===
        "function"
    ) {
      onRestore(
        critter
      );
    }

    if (critter.sprite) {
      critter.sprite.visible =
        true;

      critter.sprite.alpha =
        restoredAlpha;
    }

    restoredCount +=
      1;
  }

  // New consumption anywhere invalidates all population checks, including a
  // zero-duration catch later in this same step. The preparation scope is shared
  // across populations and timing variants, and expires after this work pass.
  if (cacheable && revision === consumptionRevision) {
    if (!checks) {
      checks = new Map();
      frameCache.set(PREY_RESTORE_CACHE, checks);
    }
    checks.set(consumedUntilField, {critters, length: critters.length, currentTime, nextDeadline,
      revision, consumedByIdField, consumedByTypeField, onRestore});
  }
  return restoredCount;
}

function hasPlainCooldownField(critter, field) {
  if (!critter || typeof critter !== "object") return false;
  const prototype = Object.getPrototypeOf(critter);
  if (prototype !== Object.prototype && prototype !== null) return false;
  const descriptor = Object.getOwnPropertyDescriptor(critter, field);
  if (!descriptor) return !(field in critter);
  if (!Object.hasOwn(descriptor, "value")) return false;
  // A data property may still contain a mutable coercion object. Such callers
  // keep scanning so changes to valueOf()/nested state remain observable.
  return descriptor.value === null ||
    (typeof descriptor.value !== "object" && typeof descriptor.value !== "function");
}

function readCooldownDeadline(value) {
  if (value === null || value === undefined || typeof value === "boolean" ||
      (typeof value === "string" && value.trim() === "")) return null;
  try {
    const deadline = Number(value);
    return Number.isFinite(deadline) ? deadline : null;
  } catch {return null;}
}

/**
 * Determine whether a prey point was reached during a movement result.
 *
 * @param {object} options - Catch options.
 * @returns {boolean} True when the prey was caught.
 */
export function hasPredatorCaughtPrey({
  prey,
  predator = null,
  movementResult,
  eatRadiusPx
}) {
  if (
    !prey ||
    !movementResult || !areCrittersOnCompatibleFloors(predator, prey)
  ) {
    return false;
  }

  const preyX =
    Number(
      prey.x
    );

  const preyY =
    Number(
      prey.y
    );

  if (
    !Number.isFinite(
      preyX
    ) ||
    !Number.isFinite(
      preyY
    )
  ) {
    return false;
  }

  const radiusPx =
    Math.max(
      0,
      Number(
        eatRadiusPx
      ) || 0
    );

  const finalX =
    Number(
      movementResult.finalX ??
        movementResult.x
    );

  const finalY =
    Number(
      movementResult.finalY ??
        movementResult.y
    );

  if (
    Number.isFinite(
      finalX
    ) &&
    Number.isFinite(
      finalY
    ) &&
    Math.hypot(
      preyX -
        finalX,
      preyY -
        finalY
    ) <=
      radiusPx
  ) {
    return true;
  }

  const closestPoint =
    closestPointOnSegment({
      x:
        preyX,
      y:
        preyY,
      startX:
        movementResult.attemptedStartX,
      startY:
        movementResult.attemptedStartY,
      endX:
        finalX,
      endY:
        finalY
    });

  if (!closestPoint) {
    return Number(
      movementResult.distanceToTarget
    ) <=
      radiusPx;
  }

  return Math.hypot(
    preyX -
      closestPoint.x,
    preyY -
      closestPoint.y
  ) <=
    radiusPx;
}

/**
 * Create a direct prey movement target.
 *
 * @param {object} prey - Prey runtime state.
 * @returns {Readonly<object>} Direct target.
 */
export function createPredationDirectPreyTarget(
  prey
) {
  return Object.freeze({
    kind:
      prey.typeId,
    critterId:
      prey.id,
    x:
      prey.x,
    y:
      prey.y
  });
}

/**
 * Create a route destination for prey-oriented pathfinding.
 *
 * @param {object} prey - Prey runtime state.
 * @returns {Readonly<object>} Route destination.
 */
export function createPredationPreyRouteDestination(
  prey
) {
  return Object.freeze({
    kind:
      "prey",
    targetKind:
      prey.typeId,
    critterId:
      prey.id,
    x:
      prey.x,
    y:
      prey.y
  });
}

/**
 * Resolve the visible alpha to restore after temporary consumption.
 *
 * @param {object} critter - Prey runtime state.
 * @returns {number} Alpha between 0 and 1.
 */
export function resolvePredationPreyRestoredAlpha(
  critter
) {
  const candidates = [
    critter?.predationAlphaBeforeConsume,
    critter?.alpha,
    critter?.baseAlpha,
    critter?.initialAlpha,
    critter?.opacity,
    Array.isArray(
      critter?.preset?.opacityRange
    )
      ? critter.preset.opacityRange[1]
      : null,
    1
  ];

  for (
    const candidate of
    candidates
  ) {
    const value =
      Number(
        candidate
      );

    if (
      Number.isFinite(
        value
      )
    ) {
      return clamp(
        value,
        0,
        1
      );
    }
  }

  return 1;
}

function resolvePredationRuntimeIndex(
  context
) {
  const critters =
    collectPredationRuntimeCritters(
      context
    );

  const frameCache = getPopulationPreparationCache(context, true);

  if (
    frameCache instanceof
      Map
  ) {
    const cached =
      frameCache.get(
        PREDATION_RUNTIME_INDEX_CACHE_KEY
      );

    if (
      cached?.critters === critters && cached.length === critters.length &&
      cached.membershipRevision === membershipRevision
    ) {
      return cached;
    }
  }

  const index = buildPredationRuntimeIndex(critters);
  if (frameCache instanceof Map) {
    frameCache.set(PREDATION_RUNTIME_INDEX_CACHE_KEY, index);
  }

  return index;
}

function buildPredationRuntimeIndex(critters) {
  const crittersById =
    new Map();

  const crittersByTypeId =
    new Map();

  for (
    const critter of
    critters
  ) {
    if (
      !critter ||
      typeof critter !==
        "object"
    ) {
      continue;
    }

    const id =
      typeof critter.id ===
        "string"
        ? critter.id
        : null;

    /*
     * Array.find() compared the normalised requested ID with the candidate's
     * exact string ID. Retain that contract, including first-match ordering.
     */
    if (
      id &&
      !crittersById.has(
        id
      )
    ) {
      crittersById.set(
        id,
        critter
      );
    }

    const typeId =
      critter.typeId;

    if (
      typeof typeId !==
        "string" ||
      typeId.length ===
        0
    ) {
      continue;
    }

    let typedCritters =
      crittersByTypeId.get(
        typeId
      );

    if (!typedCritters) {
      typedCritters =
        [];

      crittersByTypeId.set(
        typeId,
        typedCritters
      );
    }

    typedCritters.push(
      critter
    );
  }

  return {
    critters,
    length: critters.length,
    membershipRevision,
    crittersById,
    crittersByTypeId,
    combinedTypeLists:
      new Map()
  };
}

function collectPredationRuntimeCrittersByTypeIds(
  context,
  preyTypeIds
) {
  if (
    !Array.isArray(
      preyTypeIds
    ) ||
    preyTypeIds.length ===
      0
  ) {
    return [];
  }

  const index =
    resolvePredationRuntimeIndex(
      context
    );

  if (
    preyTypeIds.length ===
      1
  ) {
    return index.crittersByTypeId.get(
      preyTypeIds[0]
    ) ??
      [];
  }

  const uniqueTypeIds =
    Array.from(
      new Set(
        preyTypeIds
      )
    );

  if (
    !uniqueTypeIds.some(
      typeId =>
        index.crittersByTypeId.has(
          typeId
        )
    )
  ) {
    return [];
  }

  const cacheKey =
    [...uniqueTypeIds]
      .sort()
      .join(
        "\u0000"
      );

  const cached =
    index.combinedTypeLists.get(
      cacheKey
    );

  if (cached) {
    return cached;
  }

  const acceptedTypeIds =
    new Set(
      uniqueTypeIds
    );

  const candidates =
    index.critters.filter(
      critter =>
        acceptedTypeIds.has(
          critter?.typeId
        )
    );

  index.combinedTypeLists.set(
    cacheKey,
    candidates
  );

  return candidates;
}

function resolvePredationSearchRadiusPx({
  preset,
  searchRadiusPx
}) {
  const explicitRadiusPx =
    searchRadiusPx ===
      null ||
    searchRadiusPx ===
      undefined
      ? NaN
      : Number(
          searchRadiusPx
        );

  if (
    Number.isFinite(
      explicitRadiusPx
    )
  ) {
    return Math.max(
      0,
      explicitRadiusPx
    );
  }

  const huntRadiusPx =
    resolveNonNegativeNumber(
      preset?.preyHuntRadiusPx,
      520
    );

  return Math.max(
    huntRadiusPx,
    resolveNonNegativeNumber(
      preset?.preyForageRadiusPx,
      huntRadiusPx
    )
  );
}

function isPreyConsumptionCooldownExpired({
  candidate,
  currentTime,
  consumedUntilFieldNames
}) {
  const fieldNames =
    Array.isArray(
      consumedUntilFieldNames
    ) &&
    consumedUntilFieldNames.length >
      0
      ? consumedUntilFieldNames
      : DEFAULT_CONSUMED_UNTIL_FIELDS;

  for (
    const fieldName of
    fieldNames
  ) {
    const consumedUntil = readCooldownDeadline(candidate?.[fieldName]);

    if (
      consumedUntil !== null &&
      currentTime <
        consumedUntil
    ) {
      return false;
    }
  }

  return true;
}

function resolveCoarseDensityBand(
  foragePreyCount
) {
  if (
    foragePreyCount <=
      0
  ) {
    return "none";
  }

  if (
    foragePreyCount ===
      1
  ) {
    return "scarce";
  }

  if (
    foragePreyCount <=
      3
  ) {
    return "light";
  }

  if (
    foragePreyCount <=
      6
  ) {
    return "moderate";
  }

  return "dense";
}

function calculateDistanceSquared(
  first,
  second
) {
  return (
    second.x -
    first.x
  ) *
    (
      second.x -
      first.x
    ) +
  (
    second.y -
    first.y
  ) *
    (
      second.y -
      first.y
    );
}

function closestPointOnSegment({
  x,
  y,
  startX,
  startY,
  endX,
  endY
}) {
  const x1 =
    Number(
      startX
    );

  const y1 =
    Number(
      startY
    );

  const x2 =
    Number(
      endX
    );

  const y2 =
    Number(
      endY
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
    )
  ) {
    return null;
  }

  const dx =
    x2 -
    x1;

  const dy =
    y2 -
    y1;

  const lengthSquared =
    dx *
      dx +
    dy *
      dy;

  if (
    lengthSquared <=
      0
  ) {
    return {
      x:
        x2,
      y:
        y2
    };
  }

  const t =
    clamp(
      (
        (
          x -
          x1
        ) *
          dx +
        (
          y -
          y1
        ) *
          dy
      ) /
        lengthSquared,
      0,
      1
    );

  return {
    x:
      x1 +
      dx *
        t,
    y:
      y1 +
      dy *
        t
  };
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

  if (
    typeof value !==
      "string" &&
    typeof value !==
      "number"
  ) {
    return null;
  }

  const identifier =
    String(
      value
    ).trim();

  return identifier.length >
    0
    ? identifier
    : null;
}

function resolveNonNegativeNumber(
  value,
  fallback
) {
  const number =
    Number(
      value
    );

  return Number.isFinite(
    number
  ) &&
    number >=
      0
    ? number
    : fallback;
}

function clamp(
  value,
  minimum,
  maximum
) {
  return Math.min(
    maximum,
    Math.max(
      minimum,
      value
    )
  );
}
/** Try a bounded nearest-first shortlist without coupling predation to a movement style.
 * The callback may resolve either a direct destination or an obstacle route.
 */
export function resolveReachablePredationTarget({predator,preset,context,currentTime,
  preferredPrey,resolveTarget,searchRadiusPx,preyTypeIds,consumedUntilFieldNames,
  maximumCandidates=6}) {
  if (!preferredPrey || typeof resolveTarget !== "function") return null;
  const preferredTarget=areCrittersOnCompatibleFloors(predator,preferredPrey)?resolveTarget(preferredPrey):null;
  if (preferredTarget) return preferredTarget;
  const candidates=getNearbyCritterSnapshots(predator,{
    critters:collectPredationRuntimeCritters(context),typeIds:preyTypeIds,
    radiusPx:searchRadiusPx,limit:maximumCandidates,includeHidden:false,includeDead:false
  });
  let attempts=1;
  for (const snapshot of candidates) {
    if (snapshot.id===preferredPrey.id) continue;
    if (attempts>=maximumCandidates) break;
    const prey=findMutablePredationCritterById(context,snapshot.id);
    if (!isPredationPreyCandidate({candidate:prey,predator,currentTime,preyTypeIds,consumedUntilFieldNames})) continue;
    attempts++;
    const target=resolveTarget(prey);
    if (target) return target;
  }
  return null;
}

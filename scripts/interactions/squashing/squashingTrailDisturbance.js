// scripts/interactions/squashing/squashingTrailDisturbance.js

import {
  applyTrailDisturbanceAtPoint
} from "../../simulation/trails/trailEcology.js";

import {
  resolveCritterPreset,
  resolveRuntimePopulationForCritter
} from "./squashingPopulationLookup.js";

import {getPopulationTrailEcologyService} from '../../runtime/trails/populationTrailEcologyBindings.js';
import {areInteractionFloorsCompatible} from "../../spatial/levelAwareness.js";

import {
  getRuntime
} from "./squashingRuntimeAccess.js";

import {
  normaliseFiniteNumberOrNull,
  normaliseIdentifier,
  normaliseNonNegativeIntegerOrNull
} from "./squashingValueUtils.js";

/**
 * Confirmed fatal squashes that have already produced local trail ecology
 * disturbance.
 *
 * Keys use the form sceneId:critterId:lifecycle. This prevents duplicate socket
 * hooks or local replays from damaging the same trail ecology state more than
 * once for the same confirmed death.
 */
const trailDisturbedDeathKeys = new Set();

/** Clear all remembered trail-disturbance death keys. */
export function clearTrailDisturbedDeathKeys() {
  trailDisturbedDeathKeys.clear();
}

/**
 * Apply local trail ecology disturbance for one confirmed fatal squash.
 *
 * This is the bridge between authoritative squashing and generic trail ecology.
 * It runs only after the confirmed death record has actually been applied to a
 * locally rendered critter. Scene-state replay, nonfatal hit confirmations,
 * rejected requests, pending requests, duplicate hooks, and old lifecycle
 * records therefore cannot weaken trails.
 *
 * @param {object} options - Disturbance values.
 * @param {string} options.sceneId - Scene identifier.
 * @param {string} options.critterId - Critter identifier.
 * @param {object} options.confirmation - Confirmed death payload.
 * @param {object|null} [options.critter=null] - Locally rendered critter.
 * @returns {Readonly<object>|null} Disturbance summary or null.
 */
export function applyTrailDisturbanceForConfirmedSquash({
  sceneId,
  critterId,
  confirmation,
  critter = null
}) {
  const runtime =
    getRuntime();

  if (
    !runtime ||
    runtime.sceneId !==
    sceneId
  ) {
    return null;
  }

  if (!critter) {
    return null;
  }

  const population = resolveRuntimePopulationForCritter(critter, runtime);
  const selectedOwner = runtime.getTrailEcologyService?.()?.stateOwner;
  if (!population && selectedOwner && selectedOwner !== runtime &&
    normaliseIdentifier(critter.populationId ?? critter.populationEntryId)) return null;
  const victimLevel = population?.populationLevel ?? critter;
  const trailEcologies = new Set();
  for (const candidate of runtime.populations?.values?.() ?? []) {
    const state = getPopulationTrailEcologyService(candidate?.sharedState, runtime)?.getExistingState();
    if (state && areInteractionFloorsCompatible(victimLevel, candidate.populationLevel ?? state)) {
      trailEcologies.add(state);
    }
  }
  if (!selectedOwner || selectedOwner === runtime) {
    const legacyState = runtime.trailEcology;
    if (legacyState && typeof legacyState === 'object' && areInteractionFloorsCompatible(victimLevel, legacyState)) {
      trailEcologies.add(legacyState);
    }
  }
  if (trailEcologies.size === 0) return null;

  const deathRecord =
    resolveConfirmedDeathRecord(
      confirmation,
      critter
    );

  const lifecycle =
    normaliseNonNegativeIntegerOrNull(
      deathRecord?.lifecycle ??
      confirmation?.lifecycle ??
      critter.lifecycle
    );

  if (
    lifecycle ===
      null
  ) {
    return null;
  }

  const disturbanceKey =
    createTrailDisturbedDeathKey({
      sceneId,
      critterId,
      lifecycle
    });

  if (
    trailDisturbedDeathKeys.has(
      disturbanceKey
    )
  ) {
    return null;
  }

  const disturbancePoint =
    resolveConfirmedSquashDisturbancePoint({
      deathRecord,
      confirmation,
      critter
    });

  if (!disturbancePoint) {
    return null;
  }

  const preset =
    resolveCritterPreset(
      critter,
      runtime
    );

  const summary =
    applyTrailDisturbanceToStates(
      trailEcologies,
      {
        x:
          disturbancePoint.x,

        y:
          disturbancePoint.y,

        ...resolveConfirmedSquashTrailDisturbanceOptions(
          preset
        ),

        reason:
          "squash",

        source:
          critterId,

        currentTime:
          resolveTrailDisturbanceTimestamp(
            confirmation,
            deathRecord
          ),

        metadata: {
          sceneId,
          critterId,
          lifecycle,

          tokenId:
            normaliseIdentifier(
              confirmation?.tokenId ??
              deathRecord?.tokenId
            ),

          variantId:
            normaliseIdentifier(
              confirmation?.variantId ??
              deathRecord?.variantId ??
              preset?.id
            )
        }
      }
    );

  if (
    summary?.changed ===
      true
  ) {
    trailDisturbedDeathKeys.add(
      disturbanceKey
    );
  }

  return summary;
}

/** Apply the event once per eligible live state and combine the summaries. */
function applyTrailDisturbanceToStates(states, options) {
  const summaries = Array.from(states, state => applyTrailDisturbanceAtPoint(state, options));
  if (summaries.length === 1) return summaries[0];
  const nearest = summaries.reduce((best, summary) => summary.nearestDistancePx !== null &&
    (best.nearestDistancePx === null || summary.nearestDistancePx < best.nearestDistancePx) ? summary : best);
  return Object.freeze({
    changed: summaries.some(summary => summary.changed),
    affectedTrailCount: summaries.reduce((total, summary) => total + summary.affectedTrailCount, 0),
    affectedTrailIds: Object.freeze(summaries.flatMap(summary => summary.affectedTrailIds)),
    totalStrengthLoss: summaries.reduce((total, summary) => total + summary.totalStrengthLoss, 0),
    nearestTrailId: nearest.nearestTrailId,
    nearestDistancePx: nearest.nearestDistancePx,
    influenceAdded: summaries.some(summary => summary.influenceAdded),
    revision: Math.max(...summaries.map(summary => summary.revision))
  });
}

/**
 * Resolve the death record object from every supported confirmation shape.
 *
 * @param {object} confirmation - Confirmed death payload.
 * @param {object} critter - Local critter state.
 * @returns {object|null} Death record or null.
 */
export function resolveConfirmedDeathRecord(
  confirmation,
  critter
) {
  if (
    critter?.deathRecord &&
    typeof critter.deathRecord ===
      "object"
  ) {
    return critter.deathRecord;
  }

  if (
    confirmation?.deathRecord &&
    typeof confirmation.deathRecord ===
      "object"
  ) {
    return confirmation.deathRecord;
  }

  return confirmation &&
    typeof confirmation ===
      "object"
    ? confirmation
    : null;
}

/**
 * Resolve the disturbance point for a confirmed fatal squash.
 *
 * Authoritative death coordinates are preferred because they represent the
 * frozen corpse pose. The local critter position is retained as a defensive
 * fallback after applyDeathRecordToCritter() has updated the sprite state.
 *
 * @param {object} options - Point values.
 * @returns {{x:number,y:number}|null} Disturbance point or null.
 */
export function resolveConfirmedSquashDisturbancePoint({
  deathRecord,
  confirmation,
  critter
}) {
  const x =
    normaliseFiniteNumberOrNull(
      deathRecord?.deathX ??
      confirmation?.deathX ??
      confirmation?.collisionX ??
      critter?.x
    );

  const y =
    normaliseFiniteNumberOrNull(
      deathRecord?.deathY ??
      confirmation?.deathY ??
      confirmation?.collisionY ??
      critter?.y
    );

  if (
    x ===
      null ||
    y ===
      null
  ) {
    return null;
  }

  return {
    x,
    y
  };
}

/**
 * Resolve optional preset-level trail disturbance tuning.
 *
 * Generic trailEcology.js owns the fallback defaults. This helper only forwards
 * preset values when they exist, allowing later ant or preset tuning without
 * changing this interaction bridge again.
 *
 * @param {object|null} preset - Active critter preset.
 * @returns {object} Disturbance tuning options.
 */
export function resolveConfirmedSquashTrailDisturbanceOptions(
  preset
) {
  return {
    radiusPx:
      resolveFirstPositiveNumber(
        preset,
        [
          "squashTrailDisturbanceRadiusPx",
          "trailDisturbanceRadiusPx",
          "disturbanceRadiusPx"
        ]
      ),

    strengthLoss:
      resolveFirstNonNegativeNumber(
        preset,
        [
          "squashTrailDisturbanceStrengthLoss",
          "trailDisturbanceStrengthLoss",
          "disturbanceStrengthLoss"
        ]
      ),

    influenceRadiusPx:
      resolveFirstPositiveNumber(
        preset,
        [
          "squashTrailDisturbanceInfluenceRadiusPx",
          "trailDisturbanceInfluenceRadiusPx",
          "disturbanceInfluenceRadiusPx"
        ]
      ),

    influenceMagnitude:
      resolveFirstNonNegativeNumber(
        preset,
        [
          "squashTrailDisturbanceInfluenceMagnitude",
          "trailDisturbanceInfluenceMagnitude",
          "disturbanceInfluenceMagnitude"
        ]
      ),

    influenceDurationMs:
      resolveFirstNonNegativeNumber(
        preset,
        [
          "squashTrailDisturbanceInfluenceDurationMs",
          "trailDisturbanceInfluenceDurationMs",
          "disturbanceInfluenceDurationMs"
        ]
      ),

    addNegativeInfluence:
      resolveFirstOptionalBoolean(
        preset,
        [
          "squashTrailDisturbanceAddsInfluence",
          "trailDisturbanceAddsInfluence",
          "disturbanceAddsInfluence"
        ],
        true
      )
  };
}

/**
 * Resolve a timestamp for the trail disturbance.
 *
 * @param {object} confirmation - Confirmed death payload.
 * @param {object|null} deathRecord - Applied death record.
 * @returns {number} Timestamp.
 */
export function resolveTrailDisturbanceTimestamp(
  confirmation,
  deathRecord
) {
  const candidates = [
    confirmation?.confirmedAt,
    confirmation?.createdAt,
    deathRecord?.confirmedAt,
    deathRecord?.createdAt,
    deathRecord?.deathAt,
    deathRecord?.squashedAt
  ];

  for (
    const candidate of
    candidates
  ) {
    const numericValue =
      Number(
        candidate
      );

    if (
      Number.isFinite(
        numericValue
      ) &&
      numericValue >=
        0
    ) {
      return numericValue;
    }
  }

  return Date.now();
}

/**
 * Create a stable confirmed-death trail-disturbance key.
 *
 * @param {object} values - Key values.
 * @returns {string} Disturbed death key.
 */
export function createTrailDisturbedDeathKey({
  sceneId,
  critterId,
  lifecycle
}) {
  return [
    sceneId,
    critterId,
    lifecycle
  ].join(
    ":"
  );
}

/**
 * Resolve the first positive numeric property from a source object.
 *
 * @param {object|null} source - Candidate source object.
 * @param {string[]} propertyNames - Property names in priority order.
 * @returns {number|null} Positive finite number or null.
 */
export function resolveFirstPositiveNumber(
  source,
  propertyNames
) {
  for (
    const propertyName of
    propertyNames
  ) {
    const numericValue =
      Number(
        source?.[propertyName]
      );

    if (
      Number.isFinite(
        numericValue
      ) &&
      numericValue >
        0
    ) {
      return numericValue;
    }
  }

  return null;
}

/**
 * Resolve the first non-negative numeric property from a source object.
 *
 * @param {object|null} source - Candidate source object.
 * @param {string[]} propertyNames - Property names in priority order.
 * @returns {number|null} Non-negative finite number or null.
 */
export function resolveFirstNonNegativeNumber(
  source,
  propertyNames
) {
  for (
    const propertyName of
    propertyNames
  ) {
    const numericValue =
      Number(
        source?.[propertyName]
      );

    if (
      Number.isFinite(
        numericValue
      ) &&
      numericValue >=
        0
    ) {
      return numericValue;
    }
  }

  return null;
}

/**
 * Resolve the first Boolean property from a source object.
 *
 * @param {object|null} source - Candidate source object.
 * @param {string[]} propertyNames - Property names in priority order.
 * @param {boolean} fallback - Fallback when no Boolean is found.
 * @returns {boolean} Resolved Boolean.
 */
export function resolveFirstOptionalBoolean(
  source,
  propertyNames,
  fallback
) {
  for (
    const propertyName of
    propertyNames
  ) {
    if (
      typeof source?.[propertyName] ===
        "boolean"
    ) {
      return source[propertyName];
    }
  }

  return fallback ===
    true;
}


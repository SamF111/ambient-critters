// scripts/critters/species/bats/batPredation.js

// Purpose: Apply bat prey preferences and consumption rules to shared predation helpers.

import {
  markCritterFed
} from "../../../critterState/critterMotivation.js";

import {
  collectPredationRuntimeCritters,
  consumePredationPrey,
  createPredationPreyDensitySnapshot,
  createPredationPreyRouteDestination,
  findMutablePredationCritterById,
  findPredationPrey,
  hasPredatorCaughtPrey,
  isPredationPreyCandidate,
  resolvePredationPreyTypeIds,
  restoreConsumedPredationPrey,
  resolveReachablePredationTarget
} from "../../predation/predationBehaviour.js";

const DEFAULT_BAT_PREY_TYPE_IDS =
  Object.freeze([
    "butterfly"
  ]);

const BAT_CONSUMED_UNTIL_FIELD_NAMES =
  Object.freeze([
    "batConsumedUntil",
    "predationConsumedUntil"
  ]);

export function shouldBatHuntPrey({
  critter,
  preset,
  currentTime
}) {
  if (
    resolveBatPreyTypeIds(
      preset
    ).length <=
      0 ||
    isBatFedFromFeeding(
      critter,
      currentTime
    )
  ) {
    return false;
  }

  const decisions =
    critter?.motivationDecisions;

  if (
    decisions?.enabled ===
      true
  ) {
    return decisions.shouldHunt ===
      true;
  }

  return true;
}

export function isBatPreyTargetKind(
  targetKind,
  preset
) {
  return resolveBatPreyTypeIds(
    preset
  ).includes(
    targetKind
  );
}

export function resolveBatPreyTypeIds(
  preset
) {
  return resolvePredationPreyTypeIds(
    preset,
    {
      fallbackTypeIds:
        DEFAULT_BAT_PREY_TYPE_IDS
    }
  );
}

export function isBatFedFromFeeding(
  critter,
  currentTime
) {
  const decisionSatiatedUntil =
    Number(
      critter?.motivationDecisions?.satiatedUntil
    );

  if (
    critter?.motivationDecisions?.satiatedByTimer ===
      true
  ) {
    return Number.isFinite(
      decisionSatiatedUntil
    )
      ? currentTime <
        decisionSatiatedUntil
      : true;
  }

  const satiatedUntil =
    Number(
      critter?.motivation?.satiatedUntil
    );

  return (
    Number.isFinite(
      satiatedUntil
    ) &&
    currentTime <
      satiatedUntil
  );
}

export function findBatPrey({
  critter,
  preset,
  context,
  currentTime,
  searchRadiusPx = null
}) {
  const preyTypeIds =
    resolveBatPreyTypeIds(
      preset
    );

  writeBatPreyDensityState(
    critter,
    createPredationPreyDensitySnapshot({
      predator:
        critter,
      preset,
      context,
      currentTime,
      preyTypeIds,
      fallbackTypeIds:
        DEFAULT_BAT_PREY_TYPE_IDS,
      consumedUntilFieldNames:
        getBatConsumedUntilFieldNames()
    })
  );

  return findPredationPrey({
    predator:
      critter,
    preset,
    context,
    currentTime,
    searchRadiusPx:
      searchRadiusPx ??
      resolveBatPreySearchRadiusPx(
        preset
      ),
    preyTypeIds,
    fallbackTypeIds:
      DEFAULT_BAT_PREY_TYPE_IDS,
    consumedUntilFieldNames:
      getBatConsumedUntilFieldNames()
  });
}

export function shouldUseAdjacentPreyHungerOverride({
  critter,
  preset,
  currentTime
}) {
  if (
    resolveBatPreyTypeIds(
      preset
    ).length <=
      0 ||
    isBatFedFromFeeding(
      critter,
      currentTime
    )
  ) {
    return false;
  }

  const decisions =
    critter?.motivationDecisions;

  if (
    decisions?.enabled !==
      true ||
    decisions.shouldHunt ===
      true ||
    decisions.satiatedByTimer ===
      true ||
    decisions.afraid ===
      true ||
    decisions.exhausted ===
      true
  ) {
    return false;
  }

  const hungerRatio =
    Number(
      decisions.hungerRatio
    );

  const huntThreshold =
    Number(
      decisions.thresholds?.huntHunger
    );

  return (
    !Number.isFinite(
      hungerRatio
    ) ||
    !Number.isFinite(
      huntThreshold
    ) ||
    hungerRatio <
      huntThreshold
  );
}

export function consumeBatPrey({
  bat,
  prey,
  preset,
  currentTime
}) {
  const consumedDurationMs =
    resolveNonNegativeNumber(
      preset.preyConsumedHiddenDurationMs,
      18000
    );

  consumePredationPrey({
    predator:
      bat,
    prey,
    currentTime,
    consumedDurationMs,
    consumedByIdField:
      "batConsumedById",
    consumedByTypeField:
      "batConsumedByTypeId",
    consumedUntilField:
      "batConsumedUntil"
  });

  applyBatConsumedPreySpeciesState({
    prey,
    consumedDurationMs,
    currentTime
  });

  try {
    markCritterFed(
      bat,
      {
        currentTime,
        configuration:
          preset.motivation,
        satiatedDurationMs:
          resolveNonNegativeNumber(
            preset.fedSatiatedDurationMs,
            60000
          )
      }
    );
  } catch (_error) {
    // Feeding is a generic optional scaffold; hunting still succeeds without it.
  }
}

export function hasBatCaughtPrey({
  prey,
  predator,
  movementResult,
  eatRadiusPx
}) {
  return hasPredatorCaughtPrey({
    prey,
    predator,
    movementResult,
    eatRadiusPx
  });
}

export function restoreConsumedBatPrey(
  context,
  currentTime
) {
  restoreConsumedPredationPrey({
    context,
    currentTime,
    consumedByIdField:
      "batConsumedById",
    consumedByTypeField:
      "batConsumedByTypeId",
    consumedUntilField:
      "batConsumedUntil",
    onRestore:
      clearRestoredBatConsumedPreySpeciesState
  });
}

export function isBatPreyCandidate(
  candidate,
  currentTime,
  preyTypeIds,
  predator
) {
  return isPredationPreyCandidate({
    candidate,
    predator,
    currentTime,
    preyTypeIds,
    consumedUntilFieldNames:
      getBatConsumedUntilFieldNames()
  });
}

export function collectRuntimeCritters(
  context
) {
  return collectPredationRuntimeCritters(
    context
  );
}

export function findMutableCritterById(
  context,
  critterId
) {
  return findMutablePredationCritterById(
    context,
    critterId
  );
}

export function createBatPreyRouteDestination(
  prey
) {
  return createPredationPreyRouteDestination(
    prey
  );
}

function resolveBatPreySearchRadiusPx(
  preset
) {
  const huntRadiusPx =
    resolveNonNegativeNumber(
      preset.preyHuntRadiusPx,
      520
    );

  return Math.max(
    huntRadiusPx,
    resolveNonNegativeNumber(
      preset.preyForageRadiusPx,
      huntRadiusPx
    )
  );
}

function writeBatPreyDensityState(
  critter,
  densitySnapshot
) {
  critter.lastBatPreyDensity =
    densitySnapshot;

  critter.lastPredationPreyDensity =
    densitySnapshot;
}

function getBatConsumedUntilFieldNames() {
  return BAT_CONSUMED_UNTIL_FIELD_NAMES;
}

function applyBatConsumedPreySpeciesState({
  prey,
  consumedDurationMs,
  currentTime
}) {
  if (
    prey?.typeId !==
      "cockroach"
  ) {
    return;
  }

  prey.cockroachHarbourageHideState =
    "hidden";

  prey.cockroachHarbourageHideRemainingMs =
    consumedDurationMs;

  prey.cockroachHarbourageHiddenDurationMs =
    consumedDurationMs;

  prey.cockroachHarbourageHideFadeDurationMs =
    0;

  prey.cockroachHarbourageHideStartedAt =
    currentTime;

  prey.cockroachHarbourageHideAlphaBeforeFade =
    0;

  prey.cockroachLoiterMode =
    "pause";

  prey.cockroachLoiterRemainingMs =
    Math.max(
      resolveNonNegativeNumber(
        prey.cockroachLoiterRemainingMs,
        0
      ),
      consumedDurationMs
    );
}

function clearRestoredBatConsumedPreySpeciesState(
  prey
) {
  if (
    prey?.typeId !==
      "cockroach"
  ) {
    return;
  }

  prey.cockroachHarbourageHideState =
    "visible";

  prey.cockroachHarbourageHideRemainingMs =
    0;

  prey.cockroachHarbourageHiddenDurationMs =
    0;

  prey.cockroachHarbourageHideFadeDurationMs =
    0;

  prey.cockroachHarbourageHideAlphaBeforeFade =
    null;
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

// Keep density diagnostics and the existing nearest-prey contract, but permit
// another reachable prey when routing to that first choice fails.
export function findBatReachablePreyTarget({critter,preset,context,currentTime,resolveTarget}) {
  const preferredPrey=findBatPrey({critter,preset,context,currentTime});
  return resolveReachablePredationTarget({predator:critter,preset,context,currentTime,preferredPrey,
    resolveTarget,searchRadiusPx:resolveBatPreySearchRadiusPx(preset),
    preyTypeIds:resolveBatPreyTypeIds(preset),consumedUntilFieldNames:getBatConsumedUntilFieldNames()});
}

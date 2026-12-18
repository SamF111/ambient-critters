// Purpose: Resolve, consume and restore ordinary or web-captured prey.

import {
  resolvePositiveNumber,
  distanceBetween,
  resolveNonNegativeNumber
} from "./spiderBehaviourValues.js";

import {
  findMutablePredationCritterById,
  isPredationPreyCandidate,
  findPredationPrey,
  consumePredationPrey,
  restoreConsumedPredationPrey
} from "../../predation/predationBehaviour.js";

import {
  SPIDER_CONSUMED_UNTIL_FIELD_NAMES
} from "./spiderBehaviourConstants.js";

import {
  markCritterFed
} from "../../../critterState/critterMotivation.js";

/** Decide once per two seconds while declining a new hunt, never once per frame.
 * An accepted hunt continues until its target is lost; captured prey bypasses this.
 */
export function shouldSpiderStartHunt({critter, context, preset, prey, currentTime}) {
  const configured = context.population?.configuration?.spiderHunting ??
    context.population?.populationEntry?.spiderHunting ??
    context.frame?.population?.configuration?.spiderHunting ??
    context.frame?.population?.populationEntry?.spiderHunting ??
    preset.spiderHunting ?? 1;
  const strength = typeof configured === "number" && Number.isFinite(configured)
    ? Math.max(0, Math.min(1, configured)) : 1;
  if (!prey || strength === 0) return false;
  if (strength === 1 || (prey.id != null && prey.id === critter.spiderPreyTargetId)) return true;
  if (currentTime < (critter.spiderHuntDecisionAt ?? 0)) return false;
  critter.spiderHuntDecisionAt = currentTime + 2000;
  return critter.random() < strength;
}

export function resolveCapturedSpiderPreyEatRadiusPx(
  preset
) {
  return Math.max(
    resolvePositiveNumber(
      preset?.preyEatRadiusPx,
      1
    ),
    resolvePositiveNumber(
      preset?.webCapturedPreyEatRadiusPx,
      preset?.preyEatRadiusPx
    )
  );
}

export function resolveSpiderPreyEatRadiusPx({
  prey,
  preset
}) {
  return prey?.webCaptured ===
    true
    ? resolveCapturedSpiderPreyEatRadiusPx(
        preset
      )
    : resolvePositiveNumber(
        preset?.preyEatRadiusPx,
        1
      );
}

export function resolveCapturedSpiderPreyHuntRadiusPx(
  preset
) {
  return resolvePositiveNumber(
    preset?.webCapturedPreyHuntRadiusPx,
    resolvePositiveNumber(
      preset?.preyHuntRadiusPx,
      280
    )
  );
}

export function resolveCapturedSpiderPreyTarget({
  webCaptureService,
  resolveCritter = null,
  critter,
  maximumDistancePx =
    null,
  wallSegments =
    [],
  destinationTolerancePx =
    0
}) {
  const prey =
    webCaptureService
      ?.findNearestCapturedPrey({
        resolveCritter,
        predator:
          critter,
        preferredWebId:
          critter.spiderWaitingWebId ??
          critter.spiderWebTargetWebId ??
          critter.lastSpiderWebPreference?.webId ??
          null,
        maximumDistancePx,
        wallSegments,
        destinationTolerancePx
      }) ??
    null;

  if (!prey) {
    return null;
  }

  const maximumDistance =
    Number(
      maximumDistancePx
    );

  const hasMaximumDistance =
    maximumDistancePx !==
      null &&
    maximumDistancePx !==
      undefined;

  if (
    hasMaximumDistance &&
    Number.isFinite(
      maximumDistance
    ) &&
    maximumDistance >=
      0 &&
    distanceBetween(
      critter,
      prey
    ) >
      maximumDistance
  ) {
    return null;
  }

  return prey;
}

export function resolveSpiderPreyTarget({
  critter,
  preset,
  context,
  currentTime,
  preyTypeIds,
  targetId,
  searchRadiusPx
}) {
  const existingTarget =
    findMutablePredationCritterById(
      context,
      targetId
    );

  if (
    isPredationPreyCandidate({
      predator: critter,
      candidate:
        existingTarget,
      currentTime,
      preyTypeIds,
      consumedUntilFieldNames:
        SPIDER_CONSUMED_UNTIL_FIELD_NAMES
    }) &&
    distanceBetween(
      critter,
      existingTarget
    ) <=
      resolveNonNegativeNumber(
        searchRadiusPx,
        0
      )
  ) {
    return existingTarget;
  }

  return findPredationPrey({
    predator:
      critter,
    preset,
    context,
    currentTime,
    searchRadiusPx,
    preyTypeIds,
    consumedUntilFieldNames:
      SPIDER_CONSUMED_UNTIL_FIELD_NAMES
  });
}

export function consumeSpiderPrey({
  critter,
  prey,
  preset,
  currentTime,
  webCaptureService =
    null
}) {
  webCaptureService
    ?.consumeCapturedPrey({
      predator:
        critter,
      prey,
      currentTime
    });

  consumePredationPrey({
    predator:
      critter,
    prey,
    currentTime,
    consumedDurationMs:
      preset.preyConsumedHiddenDurationMs,
    consumedByIdField:
      "spiderConsumedById",
    consumedByTypeField:
      "spiderConsumedByTypeId",
    consumedUntilField:
      "spiderConsumedUntil"
  });

  markCritterFed(
    critter,
    {
      configuration:
        preset.motivation,
      currentTime,
      satiatedDurationMs:
        preset.fedSatiatedDurationMs
    }
  );

  critter.spiderPreyTargetId =
    null;

  critter.lastSpiderPredation =
    Object.freeze({
      preyId:
        prey.id ??
        null,
      preyTypeId:
        prey.typeId ??
        null
    });
}

export function restoreConsumedSpiderPrey({
  context,
  currentTime
}) {
  restoreConsumedPredationPrey({
    context,
    currentTime,
    consumedByIdField:
      "spiderConsumedById",
    consumedByTypeField:
      "spiderConsumedByTypeId",
    consumedUntilField:
      "spiderConsumedUntil"
  });
}

export function isSpiderSatiated(
  critter,
  currentTime
) {
  const satiatedUntil =
    Number(
      critter?.motivation?.satiatedUntil
    );

  return Number.isFinite(
    satiatedUntil
  ) &&
    currentTime <
      satiatedUntil;
}

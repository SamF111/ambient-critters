// scripts/interactions/squashing/squashingSocketHandlers.js

import {
  reportDiagnostic
} from "../../diagnostics/diagnosticReporter.js";

import {
  applyConfirmedCritterRespawn
} from "../../critterState/critterRespawn.js";

import {
  clearLocalCritterSquashPendingState
} from "./squashingPendingState.js";

import {
  clearContactLatchesForCritter
} from "./squashingContactLatches.js";

import {
  applyActiveDeathsToCurrentPopulation,
  applyAuthoritativeDeathToLocalCritter,
  applyDurabilityToCurrentPopulation,
  findLocallyRenderedCritter
} from "./squashingRenderedCritters.js";

import {
  clearActiveCritterContactsForScene
} from "./squashingRuntimeAccess.js";

import {
  applyTrailDisturbanceForConfirmedSquash
} from "./squashingTrailDisturbance.js";

import {
  normaliseIdentifier,
  normaliseNonNegativeIntegerOrNull
} from "./squashingValueUtils.js";

/**
 * Apply one accepted squish interaction to a matching local critter.
 *
 * The socket layer has already validated authority and stored any changed
 * progress record in runtime state. This handler updates the lightweight
 * rendered state and clears the local pending marker.
 *
 * Fatal interactions are also delivered through SQUASH_CONFIRMED_HOOK, which
 * remains responsible for applying the death record and frozen death pose.
 *
 * @param {object} confirmation - Confirmed interaction payload.
 */
export function handleSquishHitConfirmed(
  confirmation
) {
  const sceneId =
    normaliseIdentifier(
      confirmation?.sceneId
    );

  const critterId =
    normaliseIdentifier(
      confirmation?.critterId
    );

  const lifecycle =
    normaliseNonNegativeIntegerOrNull(
      confirmation?.lifecycle
    );

  if (
    !sceneId ||
    !critterId ||
    lifecycle ===
      null
  ) {
    return;
  }

  const critter =
    findLocallyRenderedCritter(
      sceneId,
      critterId
    );

  if (
    !critter ||
    Number(
      critter.lifecycle
    ) !==
      lifecycle
  ) {
    return;
  }

  clearLocalCritterSquashPendingState(
    critter
  );

  clearContactLatchesForCritter(
    sceneId,
    critterId
  );

  const progress =
    normaliseNonNegativeIntegerOrNull(
      confirmation?.progress
    );

  const damage =
    normaliseNonNegativeIntegerOrNull(
      confirmation?.appliedDamage
    );

  if (
    confirmation.progressChanged ===
      true &&
    progress !==
      null
  ) {
    critter.squishProgress =
      progress;
  }

  critter.lastSquishHitAt =
    Number.isFinite(
      Number(
        confirmation.confirmedAt
      )
    )
      ? Number(
          confirmation.confirmedAt
        )
      : Date.now();

  if (
    damage !==
      null
  ) {
    critter.lastSquishDamage =
      damage;

    critter.lastSquishImmune =
      confirmation.immune ===
        true ||
      damage ===
        0;
  } else {
    critter.lastSquishImmune =
      confirmation.immune ===
        true;
  }
}

/**
 * Apply one authoritative death confirmation to a matching local critter.
 *
 * The sprite remains in the population. Its lifecycle, position, frame,
 * opacity, and motion-suppression flags are updated from the authoritative
 * death record.
 *
 * @param {object} confirmation - Confirmed death record and revision data.
 */
export function handleSquashConfirmed(
  confirmation
) {
  const sceneId = normaliseIdentifier(
    confirmation?.sceneId
  );

  const critterId = normaliseIdentifier(
    confirmation?.critterId
  );

  if (!sceneId || !critterId) return;

  const applied =
    applyAuthoritativeDeathToLocalCritter(
      sceneId,
      critterId,
      confirmation
    );

  if (
    applied ===
      true
  ) {
    applyTrailDisturbanceForConfirmedSquash({
      sceneId,
      critterId,
      confirmation,
      critter:
        findLocallyRenderedCritter(
          sceneId,
          critterId
        )
    });
  }
}

/**
 * Apply every active death record from a complete authoritative Scene state.
 *
 * SquashingRuntimeStateService retains lifecycle and respawn-seed Maps for
 * renderer and respawn consumers. This handler applies only active deaths to
 * matching sprites already rendered on the current client.
 *
 * @param {object} sceneState - Authoritative local Scene lifecycle state.
 */
export function handleSquashingSceneState(
  sceneState
) {
  const sceneId = normaliseIdentifier(
    sceneState?.sceneId
  );

  const deathRecords =
    sceneState?.critterDeaths;

  const progressRecords =
    sceneState?.critterSquishProgress;

  if (
    !sceneId ||
    !(deathRecords instanceof Map)
  ) {
    return;
  }

  clearActiveCritterContactsForScene(
    sceneId
  );

  applyDurabilityToCurrentPopulation(
    sceneId,
    progressRecords
  );

  applyActiveDeathsToCurrentPopulation(
    sceneId,
    deathRecords
  );
}

/**
 * Delegate one authoritative respawn confirmation to critterRespawn.js.
 *
 * critterRespawn.js owns lifecycle validation and type-specific state regeneration.
 * This hook is intentionally thin so interaction handling does not duplicate respawn
 * seed, frame, movement, or species behaviour logic.
 *
 * applyConfirmedCritterRespawn() is idempotent, so this remains safe when
 * registerRespawnHooks() also receives the same confirmation hook.
 *
 * @param {object} confirmation - Authoritative respawn record.
 */
export function handleCritterRespawnConfirmed(
  confirmation
) {
  try {
    applyConfirmedCritterRespawn(
      confirmation
    );
  } catch (error) {
    reportDiagnostic({
      code:
        "squashing.respawn-confirmation-apply-failed",
      severity:
        "error",
      message:
        "Confirmed critter respawn could not be applied.",
      context: {
        sceneId:
          confirmation?.sceneId ?? null,
        critterId:
          confirmation?.critterId ?? null,
        lifecycle:
          confirmation?.lifecycle ?? null,
        revision:
          confirmation?.revision ?? null
      },
      nextAction:
        "Request authoritative Scene state or reload the Scene if the respawned critter remains out of sync.",
      error
    });
  }

  const sceneId = normaliseIdentifier(
    confirmation?.sceneId
  );

  const critterId = normaliseIdentifier(
    confirmation?.critterId
  );

  if (!sceneId || !critterId) return;

  const critter = findLocallyRenderedCritter(
    sceneId,
    critterId
  );

  if (
    !critter ||
    Number(critter.lifecycle) !==
      Number(confirmation.lifecycle)
  ) {
    return;
  }

  clearContactLatchesForCritter(
    sceneId,
    critterId
  );

  critter.motionSuppressed = false;
  critter.behaviourSuppressed = false;
  clearLocalCritterSquashPendingState(
    critter
  );
  critter.squishProgress = 0;
  critter.lastSquishHitAt = null;
  critter.lastSquishDamage = 0;
  critter.lastSquishImmune = false;
}

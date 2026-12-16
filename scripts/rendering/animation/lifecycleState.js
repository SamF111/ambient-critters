// scripts/rendering/animation/lifecycleState.js
import {isClientDensitySuppressed} from "./clientPopulationPolicy.js";

import {
  reportDiagnostic
} from "../../diagnostics/diagnosticReporter.js";

import {
  CRITTER_LIFECYCLE_STATES,
  isDeathRecordCurrentForCritter,
  updateCritterDeathState
} from "../../critterState/critterLifecycle.js";

import {
  clamp,
  hasFiniteStoredNumber,
  normaliseLifecycleNumber
} from "./numberUtils.js";

import {
  isUsableCritter
} from "./validation.js";

/**
 * Refresh local lifecycle state for the complete rendered population.
 *
 * Current death records become DEAD_HOLD or FADING. Once fadeUntil has passed,
 * the critter remains FADING at zero alpha until respawn.js applies a confirmed
 * replacement lifecycle. Living critters have local suppression cleared so the
 * behaviour and spritesheet systems can process them normally.
 *
 * @param {object} runtime - Ambient Critters runtime.
 * @param {number} currentTime - Current timestamp.
 */
export function refreshCritterLifecycleStates(runtime, currentTime) {
  for (const critter of runtime.critters) {
    if (!isUsableCritter(critter)) continue;

    const deathRecord = critter.deathRecord;

    if (
      deathRecord &&
      isDeathRecordCurrentForCritter(critter, deathRecord)
    ) {
      initialiseDeathStartAlpha(critter);

      try {
        updateCritterDeathState(critter, currentTime);
      } catch (error) {
        reportDiagnostic({
          code:
            "rendering.lifecycle.death-state-refresh-failed",
          severity:
            "warn",
          message:
            `Death lifecycle state could not be refreshed for "${String(critter.id)}".`,
          context: {
            critterId:
              critter?.id ?? null,
            sceneId:
              critter?.sceneId ?? null,
            lifecycle:
              critter?.lifecycle ?? null
          },
          nextAction:
            "Check the local death record; the renderer will use a safe dead fallback for this frame.",
          error
        });

        applySafeDeadFallback(critter);
      }

      critter.motionSuppressed = true;
      critter.behaviourSuppressed = true;
      critter.offscreenElapsedMs = 0;
      critter.deathExpired = isDeathFadeExpired(
        deathRecord,
        currentTime
      );
      continue;
    }

    if (deathRecord) {
      handleNonCurrentDeathRecord(critter, deathRecord);
      continue;
    }

    setCritterAliveState(critter);
  }
}

/**
 * Determine whether a critter may receive living movement and animation.
 *
 * @param {object} critter - Mutable local critter state.
 * @returns {boolean} True only for an unsuppressed ALIVE lifecycle.
 */
export function isCritterAliveForSimulation(critter) {
  return (
    critter.lifecycleState === CRITTER_LIFECYCLE_STATES.ALIVE &&
    !isClientDensitySuppressed(critter) &&
    !critter.deathRecord &&
    critter.motionSuppressed !== true &&
    critter.behaviourSuppressed !== true
  );
}

/**
 * Resolve one critter's normal restored opacity.
 *
 * This is deliberately not the same as the live render alpha. baseAlpha is the
 * ordinary fully visible value used for death fade starts.
 *
 * @param {object} critter - Mutable local critter state.
 * @returns {number} Alpha between zero and one.
 */
export function resolveBaseCritterAlpha(critter) {
  const candidates = [
    critter.baseAlpha,
    critter.initialAlpha,
    critter.opacity,
    1
  ];

  for (const candidate of candidates) {
    const numericValue = Number(candidate);

    if (Number.isFinite(numericValue)) {
      return clamp(numericValue, 0, 1, 1);
    }
  }

  return 1;
}

/**
 * Prevent a non-current death record from affecting a newer critter lifecycle.
 * Future lifecycle records are hidden until synchronisation catches up.
 *
 * @param {object} critter - Mutable local critter state.
 * @param {object} deathRecord - Non-current death record.
 */
function handleNonCurrentDeathRecord(critter, deathRecord) {
  const critterLifecycle = normaliseLifecycleNumber(critter.lifecycle);
  const deathLifecycle = normaliseLifecycleNumber(deathRecord.lifecycle);

  if (deathLifecycle < critterLifecycle) {
    critter.deathRecord = null;
    setCritterAliveState(critter);
    return;
  }

  critter.lifecycleState = CRITTER_LIFECYCLE_STATES.DEAD_HOLD;
  critter.motionSuppressed = true;
  critter.behaviourSuppressed = true;
  critter.deathFadeAlpha = 0;
  critter.deathExpired = false;
  critter.offscreenElapsedMs = 0;
}

/**
 * Restore generic living state after a confirmed respawn.
 *
 * @param {object} critter - Mutable local critter state.
 */
function setCritterAliveState(critter) {
  critter.lifecycleState = CRITTER_LIFECYCLE_STATES.ALIVE;
  critter.deathFadeAlpha = 1;
  critter.deathExpired = false;
  critter.motionSuppressed = false;
  critter.behaviourSuppressed = false;
  critter.deathStartAlpha = null;
}

/**
 * Use a fully transparent dead state when malformed lifecycle data cannot be
 * processed safely.
 *
 * @param {object} critter - Mutable local critter state.
 */
function applySafeDeadFallback(critter) {
  critter.lifecycleState = CRITTER_LIFECYCLE_STATES.FADING;
  critter.deathFadeAlpha = 0;
  critter.deathExpired = true;
  critter.motionSuppressed = true;
  critter.behaviourSuppressed = true;
}

/**
 * Capture the normal fully visible alpha at the start of one death lifecycle.
 *
 * A null deathStartAlpha means no value has been captured. It must not be
 * converted through Number(null), which would incorrectly produce zero and
 * make the dead critter immediately invisible during its hold period.
 *
 * @param {object} critter - Mutable local critter state.
 */
function initialiseDeathStartAlpha(
  critter
) {
  if (
    hasFiniteStoredNumber(
      critter.deathStartAlpha
    )
  ) {
    return;
  }

  critter.deathStartAlpha =
    resolveBaseCritterAlpha(
      critter
    );
}

/**
 * Determine whether one death has passed fadeUntil.
 *
 * @param {object} deathRecord - Active death record.
 * @param {number} currentTime - Current timestamp.
 * @returns {boolean} True once the fade is complete.
 */
function isDeathFadeExpired(deathRecord, currentTime) {
  const fadeUntil = Number(deathRecord?.fadeUntil);

  return (
    Number.isFinite(fadeUntil) &&
    currentTime >= fadeUntil
  );
}

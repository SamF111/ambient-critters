// scripts/critters/species/cockroaches/cockroachHarbourageBehaviour.js

/**
 * Local cockroach harbourage hiding, fade-out, hidden, and fade-in behaviour.
 */

import {
  COCKROACH_HARBOURAGE_HIDE_STATES,
  DEFAULT_HARBOURAGE_REEMERGE_JITTER_PX,
  clamp,
  getBooleanConfigurationValue,
  getNonNegativeConfigurationNumber,
  getPositiveConfigurationNumber,
  getRandomFunction,
  isCockroachAvoiding,
  normaliseNonNegativeNumber,
  normaliseNumericRange,
  normaliseOptionalString,
  normaliseRotation,
  resolveCockroachHarbourage,
  resolveFiniteNumber,
  resolveRecentThreatAgeMs,
  sampleRange
} from "./cockroachUtilities.js";

import {
  isHarbourageReturnSuppressedByRecentThreat
} from "./cockroachEnvironment.js";

import {
  writeCockroachMovementDebugState
} from "./cockroachDebugDiagnostics.js";

import {
  COCKROACH_ANIMATION_FRAME_MODES,
  COCKROACH_CONFIG,
  COCKROACH_VISUAL_STATES
} from "./cockroachDefinition.js";

/**
 * Update local harbourage hiding state before ordinary behaviour runs.
 *
 * This local state machine lets cockroaches fade into nearby
 * harbourage, stay hidden for a short random interval, and fade back in near
 * the same harbourage point. It never creates death records, statistics, chat
 * messages, Foundry document updates, or authoritative respawn records.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @param {object} updateContext - Normalised behaviour context.
 * @returns {Readonly<object>|null} Active hiding result or null.
 */
export function updateCockroachHarbourageHidingState(
  critter,
  updateContext
) {
  decayCockroachHarbourageHideCooldown(
    critter,
    updateContext
  );

  const state =
    normaliseHarbourageHideState(
      critter.cockroachHarbourageHideState
    );

  if (
    state ===
      COCKROACH_HARBOURAGE_HIDE_STATES.FADE_OUT
  ) {
    return updateCockroachHarbourageFadeOut(
      critter,
      updateContext
    );
  }

  if (
    state ===
      COCKROACH_HARBOURAGE_HIDE_STATES.HIDDEN
  ) {
    return updateCockroachHarbourageHidden(
      critter,
      updateContext
    );
  }

  if (
    state ===
      COCKROACH_HARBOURAGE_HIDE_STATES.FADE_IN
  ) {
    return updateCockroachHarbourageFadeIn(
      critter,
      updateContext
    );
  }

  return maybeStartCockroachHarbourageHide(
    critter,
    updateContext
  );
}

/**
 * Decay the visible-state cooldown between harbourage hiding cycles.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @param {object} updateContext - Normalised behaviour context.
 */
export function decayCockroachHarbourageHideCooldown(
  critter,
  updateContext
) {
  critter.cockroachHarbourageHideCooldownMs =
    Math.max(
      0,
      normaliseNonNegativeNumber(
        critter.cockroachHarbourageHideCooldownMs,
        0
      ) -
        updateContext.deltaMS
    );
}

/**
 * Maybe begin a local harbourage hiding cycle.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @param {object} updateContext - Normalised behaviour context.
 * @returns {Readonly<object>|null} Active hiding result or null.
 */
export function maybeStartCockroachHarbourageHide(
  critter,
  updateContext
) {
  const panicEligibility =
    resolveCockroachPanicHarbourageHideEligibility(
      critter,
      updateContext
    );

  writeCockroachPanicHarbourageHideDebugState(
    critter,
    updateContext,
    panicEligibility
  );

  if (
    panicEligibility.eligible ===
      true
  ) {
    return maybeStartCockroachPanicHarbourageHide({
      critter,
      updateContext,
      eligibility:
        panicEligibility
    });
  }

  const eligibility =
    resolveCockroachHarbourageHideEligibility(
      critter,
      updateContext
    );

  writeCockroachHarbourageHideDebugState(
    critter,
    updateContext,
    eligibility
  );

  if (
    eligibility.eligible !==
      true
  ) {
    restoreCockroachVisibleHarbourageHideState(
      critter
    );

    return null;
  }

  const chancePerSecond =
    getNonNegativeConfigurationNumber(
      updateContext.preset,
      "harbourageHideChancePerSecond",
      COCKROACH_CONFIG.harbourageHideChancePerSecond ??
        0
    );

  if (
    chancePerSecond <=
      0
  ) {
    writeCockroachHarbourageHideDebugState(
      critter,
      updateContext,
      {
        ...eligibility,
        eligible:
          false,
        reason:
          "zero-hide-chance"
      }
    );

    return null;
  }

  const probability =
    1 -
    Math.exp(
      -chancePerSecond *
        (
          updateContext.deltaMS /
          1000
        )
    );

  const random =
    getRandomFunction(
      critter.random
    );

  if (
    random() >=
      probability
  ) {
    writeCockroachHarbourageHideDebugState(
      critter,
      updateContext,
      {
        ...eligibility,
        probability,
        reason:
          "hide-roll-failed"
      }
    );

    return null;
  }

  beginCockroachHarbourageFadeOut({
    critter,
    updateContext,
    eligibility,
    probability
  });

  return updateCockroachHarbourageFadeOut(
    critter,
    updateContext
  );
}

/**
 * Maybe begin a panic harbourage hiding cycle.
 *
 * Panic hiding is separate from calm ambient hiding. It only fires when a
 * currently fleeing cockroach has just collided with its own harbourage wall.
 * It deliberately does not make arbitrary wall hits disappear.
 *
 * @param {object} options - Panic hide options.
 * @param {object} options.critter - Mutable cockroach runtime state.
 * @param {object} options.updateContext - Normalised behaviour context.
 * @param {object} options.eligibility - Panic eligibility snapshot.
 * @returns {Readonly<object>|null} Active hiding result or null.
 */
export function maybeStartCockroachPanicHarbourageHide({
  critter,
  updateContext,
  eligibility
}) {
  const probability =
    resolveCockroachPanicHarbourageHideChance(
      updateContext.preset
    );

  if (
    probability <=
      0
  ) {
    writeCockroachPanicHarbourageHideDebugState(
      critter,
      updateContext,
      {
        ...eligibility,
        eligible:
          false,
        probability,
        reason:
          "panic-hide-chance-zero"
      }
    );

    return null;
  }

  const random =
    getRandomFunction(
      critter.random
    );

  if (
    random() >=
      probability
  ) {
    writeCockroachPanicHarbourageHideDebugState(
      critter,
      updateContext,
      {
        ...eligibility,
        eligible:
          false,
        probability,
        reason:
          "panic-hide-roll-failed"
      }
    );

    return null;
  }

  critter.cockroachAvoidanceRemainingMs =
    0;

  critter.cockroachAvoidanceIntensity =
    0;

  critter.cockroachSkitterSpeedMultiplier =
    1;

  beginCockroachHarbourageFadeOut({
    critter,
    updateContext,
    eligibility,
    probability
  });

  return updateCockroachHarbourageFadeOut(
    critter,
    updateContext
  );
}

/**
 * Begin fading one cockroach into its harbourage.
 *
 * @param {object} options - Fade-out options.
 */
export function beginCockroachHarbourageFadeOut({
  critter,
  updateContext,
  eligibility,
  probability
}) {
  const fadeDurationMs =
    getNonNegativeConfigurationNumber(
      updateContext.preset,
      "harbourageHideFadeOutDurationMs",
      COCKROACH_CONFIG.harbourageHideFadeOutDurationMs ??
        500
    );

  const hiddenDurationMs =
    sampleRange(
      getHarbourageHiddenDurationRangeMs(
        updateContext.preset
      ),
      critter.random
    );

  critter.cockroachHarbourageHideState =
    COCKROACH_HARBOURAGE_HIDE_STATES.FADE_OUT;

  critter.cockroachHarbourageHideRemainingMs =
    Math.max(
      fadeDurationMs,
      0
    );

  critter.cockroachHarbourageHideFadeDurationMs =
    Math.max(
      fadeDurationMs,
      0
    );

  critter.cockroachHarbourageHiddenDurationMs =
    hiddenDurationMs;

  critter.cockroachHarbourageHideStartedAt =
    updateContext.currentTime;

  critter.cockroachHarbourageHideAlphaBeforeFade =
    resolveCockroachCurrentAlpha(
      critter
    );

  critter.cockroachHarbourageReturnRemainingMs =
    0;

  critter.cockroachLoiterMode =
    "pause";

  critter.cockroachLoiterRemainingMs =
    Math.max(
      normaliseNonNegativeNumber(
        critter.cockroachLoiterRemainingMs,
        0
      ),
      fadeDurationMs
    );

  applyCockroachHarbourageHeldVisualState(
    critter,
    updateContext
  );

  writeCockroachHarbourageHideDebugState(
    critter,
    updateContext,
    {
      ...eligibility,
      probability,
      state:
        COCKROACH_HARBOURAGE_HIDE_STATES.FADE_OUT,
      reason:
        eligibility?.trigger ===
          "panic-harbourage-contact"
          ? "panic-hide-started"
          : "hide-started"
    }
  );
}

/**
 * Advance fade-out into harbourage.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @param {object} updateContext - Normalised behaviour context.
 * @returns {Readonly<object>} Suppressed movement result.
 */
export function updateCockroachHarbourageFadeOut(
  critter,
  updateContext
) {
  const fadeDurationMs =
    Math.max(
      normaliseNonNegativeNumber(
        critter.cockroachHarbourageHideFadeDurationMs,
        0
      ),
      0
    );

  const remainingMs =
    Math.max(
      0,
      normaliseNonNegativeNumber(
        critter.cockroachHarbourageHideRemainingMs,
        0
      ) -
        updateContext.deltaMS
    );

  critter.cockroachHarbourageHideRemainingMs =
    remainingMs;

  const alphaBeforeFade =
    clamp(
      critter.cockroachHarbourageHideAlphaBeforeFade,
      0,
      1,
      resolveCockroachCurrentAlpha(
        critter
      )
    );

  const progress =
    fadeDurationMs <=
      0
      ? 1
      : 1 -
        clamp(
          remainingMs /
            fadeDurationMs,
          0,
          1,
          0
        );

  setCockroachVisualAlpha(
    critter,
    alphaBeforeFade *
      (
        1 -
        progress
      )
  );

  if (
    remainingMs <=
      0
  ) {
    beginCockroachHarbourageHidden(
      critter,
      updateContext
    );
  } else {
    writeCockroachHarbourageHideDebugState(
      critter,
      updateContext,
      {
        state:
          COCKROACH_HARBOURAGE_HIDE_STATES.FADE_OUT,
        active:
          true,
        eligible:
          false,
        reason:
          "fade-out",
        distancePx:
          resolveCockroachHarbourageDistancePx(
            critter
          )
      }
    );
  }

  return applyCockroachHarbourageHiddenMovementSuppression(
    critter,
    updateContext,
    "fade-out"
  );
}

/**
 * Begin fully hidden harbourage state.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @param {object} updateContext - Normalised behaviour context.
 */
export function beginCockroachHarbourageHidden(
  critter,
  updateContext
) {
  critter.cockroachHarbourageHideState =
    COCKROACH_HARBOURAGE_HIDE_STATES.HIDDEN;

  critter.cockroachHarbourageHideRemainingMs =
    Math.max(
      normaliseNonNegativeNumber(
        critter.cockroachHarbourageHiddenDurationMs,
        0
      ),
      0
    );

  setCockroachVisualAlpha(
    critter,
    0
  );

  applyCockroachHarbourageHeldVisualState(
    critter,
    updateContext
  );

  writeCockroachHarbourageHideDebugState(
    critter,
    updateContext,
    {
      state:
        COCKROACH_HARBOURAGE_HIDE_STATES.HIDDEN,
      active:
        true,
      eligible:
        false,
      reason:
        "hidden-started",
      distancePx:
        resolveCockroachHarbourageDistancePx(
          critter
        )
    }
  );
}

/**
 * Advance fully hidden harbourage state.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @param {object} updateContext - Normalised behaviour context.
 * @returns {Readonly<object>} Suppressed movement result.
 */
export function updateCockroachHarbourageHidden(
  critter,
  updateContext
) {
  const remainingMs =
    Math.max(
      0,
      normaliseNonNegativeNumber(
        critter.cockroachHarbourageHideRemainingMs,
        0
      ) -
        updateContext.deltaMS
    );

  critter.cockroachHarbourageHideRemainingMs =
    remainingMs;

  setCockroachVisualAlpha(
    critter,
    0
  );

  if (
    remainingMs <=
      0
  ) {
    placeCockroachNearHarbourageForReemergence(
      critter,
      updateContext
    );

    beginCockroachHarbourageFadeIn(
      critter,
      updateContext
    );
  } else {
    writeCockroachHarbourageHideDebugState(
      critter,
      updateContext,
      {
        state:
          COCKROACH_HARBOURAGE_HIDE_STATES.HIDDEN,
        active:
          true,
        eligible:
          false,
        reason:
          "hidden",
        distancePx:
          resolveCockroachHarbourageDistancePx(
            critter
          )
      }
    );
  }

  return applyCockroachHarbourageHiddenMovementSuppression(
    critter,
    updateContext,
    "hidden"
  );
}

/**
 * Begin fade-in from harbourage.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @param {object} updateContext - Normalised behaviour context.
 */
export function beginCockroachHarbourageFadeIn(
  critter,
  updateContext
) {
  const fadeDurationMs =
    getNonNegativeConfigurationNumber(
      updateContext.preset,
      "harbourageReemergeFadeInDurationMs",
      COCKROACH_CONFIG.harbourageReemergeFadeInDurationMs ??
        500
    );

  critter.cockroachHarbourageHideState =
    COCKROACH_HARBOURAGE_HIDE_STATES.FADE_IN;

  critter.cockroachHarbourageHideRemainingMs =
    Math.max(
      fadeDurationMs,
      0
    );

  critter.cockroachHarbourageHideFadeDurationMs =
    Math.max(
      fadeDurationMs,
      0
    );

  setCockroachVisualAlpha(
    critter,
    0
  );

  writeCockroachHarbourageHideDebugState(
    critter,
    updateContext,
    {
      state:
        COCKROACH_HARBOURAGE_HIDE_STATES.FADE_IN,
      active:
        true,
      eligible:
        false,
      reason:
        "fade-in-started",
      distancePx:
        resolveCockroachHarbourageDistancePx(
          critter
        )
    }
  );
}

/**
 * Advance fade-in from harbourage.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @param {object} updateContext - Normalised behaviour context.
 * @returns {Readonly<object>|null} Suppressed result while active, otherwise null.
 */
export function updateCockroachHarbourageFadeIn(
  critter,
  updateContext
) {
  const fadeDurationMs =
    Math.max(
      normaliseNonNegativeNumber(
        critter.cockroachHarbourageHideFadeDurationMs,
        0
      ),
      0
    );

  const remainingMs =
    Math.max(
      0,
      normaliseNonNegativeNumber(
        critter.cockroachHarbourageHideRemainingMs,
        0
      ) -
        updateContext.deltaMS
    );

  critter.cockroachHarbourageHideRemainingMs =
    remainingMs;

  const progress =
    fadeDurationMs <=
      0
      ? 1
      : 1 -
        clamp(
          remainingMs /
            fadeDurationMs,
          0,
          1,
          0
        );

  setCockroachVisualAlpha(
    critter,
    resolveCockroachRestoredAlpha(
      critter
    ) *
      progress
  );

  if (
    remainingMs <=
      0
  ) {
    finishCockroachHarbourageFadeIn(
      critter,
      updateContext
    );

    return null;
  }

  writeCockroachHarbourageHideDebugState(
    critter,
    updateContext,
    {
      state:
        COCKROACH_HARBOURAGE_HIDE_STATES.FADE_IN,
      active:
        true,
      eligible:
        false,
      reason:
        "fade-in",
      distancePx:
        resolveCockroachHarbourageDistancePx(
          critter
        )
    }
  );

  return applyCockroachHarbourageHiddenMovementSuppression(
    critter,
    updateContext,
    "fade-in"
  );
}

/**
 * Finish fade-in and return to ordinary visible cockroach behaviour.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @param {object} updateContext - Normalised behaviour context.
 */
export function finishCockroachHarbourageFadeIn(
  critter,
  updateContext
) {
  critter.cockroachHarbourageHideState =
    COCKROACH_HARBOURAGE_HIDE_STATES.VISIBLE;

  critter.cockroachHarbourageHideRemainingMs =
    0;

  critter.cockroachHarbourageHideFadeDurationMs =
    0;

  critter.cockroachHarbourageHiddenDurationMs =
    0;

  critter.cockroachHarbourageHideCooldownMs =
    sampleRange(
      getHarbourageHideCooldownRangeMs(
        updateContext.preset
      ),
      critter.random
    );

  restoreCockroachVisibleHarbourageHideState(
    critter
  );

  critter.cockroachLoiterMode =
    "pause";

  critter.cockroachLoiterRemainingMs =
    Math.max(
      normaliseNonNegativeNumber(
        critter.cockroachLoiterRemainingMs,
        0
      ),
      updateContext.deltaMS
    );

  applyCockroachVisibleIdleVisualState(
    critter,
    updateContext
  );

  writeCockroachHarbourageHideDebugState(
    critter,
    updateContext,
    {
      state:
        COCKROACH_HARBOURAGE_HIDE_STATES.VISIBLE,
      active:
        false,
      eligible:
        false,
      reason:
        "fade-in-complete",
      distancePx:
        resolveCockroachHarbourageDistancePx(
          critter
        )
    }
  );
}

/**
 * Suppress movement and squashing while a cockroach is fading or hidden.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @param {object} updateContext - Normalised behaviour context.
 * @param {string} reason - Suppression reason.
 * @returns {Readonly<object>} Suppressed result.
 */
export function applyCockroachHarbourageHiddenMovementSuppression(
  critter,
  updateContext,
  reason
) {
  critter.paused =
    true;

  critter.pauseRemainingMs =
    Math.max(
      normaliseNonNegativeNumber(
        critter.pauseRemainingMs,
        0
      ),
      Math.max(
        updateContext.deltaMS,
        1
      )
    );

  critter.steeringRate =
    0;

  critter.steeringRemainingMs =
    0;

  critter.squashable =
    false;

  applyCockroachHarbourageHeldVisualState(
    critter,
    updateContext
  );

  writeCockroachMovementDebugState(
    critter,
    updateContext,
    `harbourage-${reason}`
  );

  return Object.freeze({
    moved:
      false,

    paused:
      true,

    active:
      true,

    harbourageHidden:
      true,

    harbourageHideState:
      critter.cockroachHarbourageHideState
  });
}

/**
 * Hold the neutral frame while the cockroach is fading or hidden in
 * harbourage.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @param {object} updateContext - Normalised behaviour context.
 */
function applyCockroachHarbourageHeldVisualState(
  critter,
  updateContext
) {
  applyCockroachHeldVisualState({
    critter,
    updateContext,
    visualState:
      COCKROACH_VISUAL_STATES.HIDING
  });
}

/**
 * Hold the neutral frame after a cockroach re-emerges.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @param {object} updateContext - Normalised behaviour context.
 */
function applyCockroachVisibleIdleVisualState(
  critter,
  updateContext
) {
  applyCockroachHeldVisualState({
    critter,
    updateContext,
    visualState:
      COCKROACH_VISUAL_STATES.IDLE
  });
}

/**
 * Apply a held-frame visual state.
 *
 * @param {object} options - Visual-state options.
 * @param {object} options.critter - Mutable cockroach runtime state.
 * @param {object} options.updateContext - Normalised behaviour context.
 * @param {string} options.visualState - Visual-state label.
 */
function applyCockroachHeldVisualState({
  critter,
  updateContext,
  visualState
}) {
  const heldFrameIndex =
    resolveCockroachIdleFrameIndex(
      updateContext.preset
    );

  critter.cockroachIdleTwitchActive =
    false;

  critter.cockroachIdleTwitchDueAtMs =
    null;

  critter.cockroachIdleTwitchUntilMs =
    null;

  critter.animationFrameMode =
    COCKROACH_ANIMATION_FRAME_MODES.HOLD;

  critter.animationHeldFrameIndex =
    heldFrameIndex;

  critter.animationFrame =
    heldFrameIndex;

  critter.currentFrame =
    heldFrameIndex;

  critter.displayedFrameIndex =
    heldFrameIndex;

  critter.animationElapsedMs =
    0;

  critter.cockroachVisualState =
    visualState;

  critter.cockroachLastMovementDistancePx =
    0;
}

/**
 * Resolve the configured idle frame.
 *
 * @param {object} preset - Active cockroach preset.
 * @returns {number} Safe frame index.
 */
function resolveCockroachIdleFrameIndex(
  preset
) {
  return normaliseFrameIndex(
    preset?.idleFrameIndex ??
      COCKROACH_CONFIG.idleFrameIndex ??
      0,
    preset?.frameCount ??
      COCKROACH_CONFIG.frameCount
  );
}

/**
 * Resolve a safe frame index.
 *
 * @param {unknown} value - Candidate frame index.
 * @param {unknown} frameCount - Candidate frame count.
 * @returns {number} Safe frame index.
 */
function normaliseFrameIndex(
  value,
  frameCount
) {
  const numericFrameCount =
    Number(
      frameCount
    );

  const numericValue =
    Number(
      value
    );

  if (
    Number.isInteger(
      numericFrameCount
    ) &&
    numericFrameCount >
      0 &&
    Number.isInteger(
      numericValue
    ) &&
    numericValue >=
      0 &&
    numericValue <
      numericFrameCount
  ) {
    return numericValue;
  }

  return 0;
}

/**
 * Restore ordinary visible alpha and squashability after hiding.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 */
export function restoreCockroachVisibleHarbourageHideState(
  critter
) {
  if (
    normaliseHarbourageHideState(
      critter.cockroachHarbourageHideState
    ) !==
      COCKROACH_HARBOURAGE_HIDE_STATES.VISIBLE
  ) {
    return;
  }

  setCockroachVisualAlpha(
    critter,
    resolveCockroachRestoredAlpha(
      critter
    )
  );

  critter.squashable =
    critter.critterType
      ?.configuration
      ?.squashable !==
    false;
}

/**
 * Resolve whether a fleeing cockroach may hide in its own harbourage now.
 *
 * This is deliberately stricter than calm hiding. A cockroach must already be
 * avoiding a token and must have just collided with its own harbourage wall.
 * Ordinary wall collisions and old wall contacts are rejected.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @param {object} updateContext - Normalised behaviour context.
 * @returns {Readonly<object>} Panic eligibility result.
 */
export function resolveCockroachPanicHarbourageHideEligibility(
  critter,
  updateContext
) {
  const enabled =
    getBooleanConfigurationValue(
      updateContext.preset,
      "harbouragePanicHideEnabled",
      COCKROACH_CONFIG.harbouragePanicHideEnabled ??
        true
    );

  const wallContactMemoryMs =
    getNonNegativeConfigurationNumber(
      updateContext.preset,
      "harbouragePanicHideWallContactMemoryMs",
      COCKROACH_CONFIG.harbouragePanicHideWallContactMemoryMs ??
        250
    );

  const harbourage =
    resolveCockroachHarbourage(
      critter
    );

  const state =
    normaliseHarbourageHideState(
      critter.cockroachHarbourageHideState
    );

  const wallContact =
    resolveCockroachPanicWallContact({
      critter,
      updateContext,
      harbourage,
      wallContactMemoryMs
    });

  const baseResult = {
    trigger:
      "panic-harbourage-contact",

    state,

    active:
      false,

    enabled,

    eligible:
      false,

    hasHarbourage:
      Boolean(
        harbourage
      ),

    harbourage,

    harbourageWallId:
      harbourage?.wallId ??
      null,

    wallContactMemoryMs,

    wallContactAgeMs:
      wallContact.ageMs,

    wallId:
      wallContact.wallId,

    wallX:
      wallContact.x,

    wallY:
      wallContact.y,

    wallTangentX:
      wallContact.tangentX,

    wallTangentY:
      wallContact.tangentY,

    sameHarbourage:
      wallContact.sameHarbourage,

    recentWallContact:
      wallContact.recent,

    avoiding:
      isCockroachAvoiding(
        critter
      ),

    lifecycleSuppressed:
      isCockroachLifecycleSuppressedForHarbourageHiding(
        critter
      )
  };

  if (
    enabled !==
      true
  ) {
    return Object.freeze({
      ...baseResult,
      reason:
        "panic-hide-disabled"
    });
  }

  if (
    !harbourage
  ) {
    return Object.freeze({
      ...baseResult,
      reason:
        "panic-hide-missing-harbourage"
    });
  }

  if (
    state !==
      COCKROACH_HARBOURAGE_HIDE_STATES.VISIBLE
  ) {
    return Object.freeze({
      ...baseResult,
      active:
        true,
      reason:
        "panic-hide-already-hiding"
    });
  }

  if (
    baseResult.lifecycleSuppressed ===
      true
  ) {
    return Object.freeze({
      ...baseResult,
      reason:
        "panic-hide-suppressed-lifecycle"
    });
  }

  if (
    baseResult.avoiding !==
      true
  ) {
    return Object.freeze({
      ...baseResult,
      reason:
        "panic-hide-not-avoiding"
    });
  }

  if (
    wallContact.recent !==
      true
  ) {
    return Object.freeze({
      ...baseResult,
      reason:
        wallContact.reason
    });
  }

  if (
    wallContact.sameHarbourage !==
      true
  ) {
    return Object.freeze({
      ...baseResult,
      reason:
        "panic-hide-not-harbourage-wall"
    });
  }

  return Object.freeze({
    ...baseResult,
    eligible:
      true,
    reason:
      "panic-harbourage-contact"
  });
}

/**
 * Resolve the most recent panic wall contact for harbourage hiding.
 *
 * @param {object} options - Contact options.
 * @returns {Readonly<object>} Wall contact snapshot.
 */
function resolveCockroachPanicWallContact({
  critter,
  updateContext,
  harbourage,
  wallContactMemoryMs
}) {
  const lastWallBlockAt =
    Number(
      critter.cockroachLastWallBlockAt
    );

  const ageMs =
    Number.isFinite(
      lastWallBlockAt
    )
      ? Math.max(
          0,
          updateContext.currentTime -
            lastWallBlockAt
        )
      : null;

  const wallId =
    normaliseOptionalString(
      critter.cockroachLastBlockedWallId
    );

  const harbourageWallId =
    normaliseOptionalString(
      harbourage?.wallId
    );

  const wallIdsMatch =
    Boolean(
      wallId &&
      harbourageWallId &&
      wallId ===
        harbourageWallId
    );

  const sameHarbourage =
    critter.cockroachLastBlockedWallWasHarbourage ===
      true ||
    wallIdsMatch;

  const hasRecentContact =
    ageMs !==
      null &&
    ageMs <=
      wallContactMemoryMs;

  let reason =
    "panic-hide-no-wall-contact";

  if (
    ageMs !==
      null &&
    hasRecentContact !==
      true
  ) {
    reason =
      "panic-hide-wall-contact-too-old";
  }

  if (
    hasRecentContact ===
      true &&
    sameHarbourage !==
      true
  ) {
    reason =
      "panic-hide-not-harbourage-wall";
  }

  if (
    hasRecentContact ===
      true &&
    sameHarbourage ===
      true
  ) {
    reason =
      "panic-harbourage-contact";
  }

  return Object.freeze({
    recent:
      hasRecentContact,

    reason,

    ageMs,

    wallId,

    harbourageWallId,

    wallIdsMatch,

    sameHarbourage,

    x:
      Number.isFinite(
        Number(
          critter.cockroachLastBlockedWallX
        )
      )
        ? Number(
            critter.cockroachLastBlockedWallX
          )
        : null,

    y:
      Number.isFinite(
        Number(
          critter.cockroachLastBlockedWallY
        )
      )
        ? Number(
            critter.cockroachLastBlockedWallY
          )
        : null,

    tangentX:
      Number.isFinite(
        Number(
          critter.cockroachLastBlockedWallTangentX
        )
      )
        ? Number(
            critter.cockroachLastBlockedWallTangentX
          )
        : null,

    tangentY:
      Number.isFinite(
        Number(
          critter.cockroachLastBlockedWallTangentY
        )
      )
        ? Number(
            critter.cockroachLastBlockedWallTangentY
          )
        : null
  });
}

/**
 * Resolve the panic harbourage hiding chance.
 *
 * This is a direct probability per qualifying harbourage collision, not a
 * per-second rate. The default is one so fleeing into the source wall is a
 * reliable escape response.
 *
 * @param {object} preset - Active preset.
 * @returns {number} Probability between zero and one.
 */
function resolveCockroachPanicHarbourageHideChance(
  preset
) {
  return clamp(
    getNonNegativeConfigurationNumber(
      preset,
      "harbouragePanicHideChance",
      COCKROACH_CONFIG.harbouragePanicHideChance ??
        1
    ),
    0,
    1,
    1
  );
}

/**
 * Determine whether a cockroach lifecycle state prevents harbourage hiding.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @returns {boolean} True when hiding should not start.
 */
function isCockroachLifecycleSuppressedForHarbourageHiding(
  critter
) {
  return Boolean(
    critter.deathRecord ||
    critter.motionSuppressed ===
      true ||
    critter.behaviourSuppressed ===
      true
  );
}

/**
 * Resolve whether a visible cockroach may start hiding now.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @param {object} updateContext - Normalised behaviour context.
 * @returns {Readonly<object>} Eligibility result.
 */
export function resolveCockroachHarbourageHideEligibility(
  critter,
  updateContext
) {
  const enabled =
    getBooleanConfigurationValue(
      updateContext.preset,
      "harbourageHideEnabled",
      COCKROACH_CONFIG.harbourageHideEnabled ??
        false
    );

  const contactDistancePx =
    getPositiveConfigurationNumber(
      updateContext.preset,
      "harbourageHideContactDistancePx",
      COCKROACH_CONFIG.harbourageHideContactDistancePx ??
        18
    );

  const harbourage =
    resolveCockroachHarbourage(
      critter
    );

  const distancePx =
    harbourage
      ? Math.hypot(
          harbourage.x -
            critter.x,
          harbourage.y -
            critter.y
        )
      : null;

  const baseResult = {
    state:
      normaliseHarbourageHideState(
        critter.cockroachHarbourageHideState
      ),

    active:
      false,

    enabled,

    hasHarbourage:
      Boolean(
        harbourage
      ),

    harbourage,

    distancePx,

    contactDistancePx,

    cooldownMs:
      normaliseNonNegativeNumber(
        critter.cockroachHarbourageHideCooldownMs,
        0
      ),

    recentThreatAgeMs:
      resolveRecentThreatAgeMs(
        critter,
        updateContext
      )
  };

  if (
    enabled !==
      true
  ) {
    return Object.freeze({
      ...baseResult,
      eligible:
        false,
      reason:
        "disabled"
    });
  }

  if (
    !harbourage
  ) {
    return Object.freeze({
      ...baseResult,
      eligible:
        false,
      reason:
        "missing-harbourage"
    });
  }

  if (
    baseResult.state !==
      COCKROACH_HARBOURAGE_HIDE_STATES.VISIBLE
  ) {
    return Object.freeze({
      ...baseResult,
      active:
        true,
      eligible:
        false,
      reason:
        "already-hiding"
    });
  }

  if (
    isCockroachAvoiding(
      critter
    ) ||
    isHarbourageReturnSuppressedByRecentThreat(
      critter,
      updateContext
    )
  ) {
    return Object.freeze({
      ...baseResult,
      eligible:
        false,
      reason:
        "suppressed-by-recent-threat"
    });
  }

  if (
    baseResult.cooldownMs >
      0
  ) {
    return Object.freeze({
      ...baseResult,
      eligible:
        false,
      reason:
        "cooldown"
    });
  }

  if (
    critter.deathRecord ||
    critter.motionSuppressed ===
      true ||
    critter.behaviourSuppressed ===
      true
  ) {
    return Object.freeze({
      ...baseResult,
      eligible:
        false,
      reason:
        "suppressed-lifecycle"
    });
  }

  if (
    Number(distancePx) >
      contactDistancePx
  ) {
    return Object.freeze({
      ...baseResult,
      eligible:
        false,
      reason:
        "outside-contact-distance"
    });
  }

  return Object.freeze({
    ...baseResult,
    eligible:
      true,
    reason:
      "eligible"
  });
}

/**
 * Re-place a hidden cockroach near the same harbourage point before fade-in.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @param {object} updateContext - Normalised behaviour context.
 */
export function placeCockroachNearHarbourageForReemergence(
  critter,
  updateContext
) {
  const harbourage =
    resolveCockroachHarbourage(
      critter
    );

  if (!harbourage) {
    return;
  }

  const random =
    getRandomFunction(
      critter.random
    );

  const contactDistancePx =
    getPositiveConfigurationNumber(
      updateContext.preset,
      "harbourageHideContactDistancePx",
      COCKROACH_CONFIG.harbourageHideContactDistancePx ??
        18
    );

  const jitterRadiusPx =
    Math.max(
      DEFAULT_HARBOURAGE_REEMERGE_JITTER_PX,
      contactDistancePx *
        0.5
    );

  const angle =
    random() *
    Math.PI *
    2;

  const distance =
    random() *
    jitterRadiusPx;

  const point =
    clampPointToSceneRect({
      x:
        harbourage.x +
        Math.cos(
          angle
        ) *
          distance,
      y:
        harbourage.y +
        Math.sin(
          angle
        ) *
          distance,
      sceneRect:
        updateContext.sceneRect
    });

  critter.x =
    point.x;

  critter.y =
    point.y;

  critter.rotation =
    normaliseRotation(
      angle
    );
}

/**
 * Clamp a candidate point to the active Scene rectangle.
 *
 * @param {object} options - Point and Scene values.
 * @returns {{x:number,y:number}} Clamped point.
 */
export function clampPointToSceneRect({
  x,
  y,
  sceneRect
}) {
  const left =
    resolveFiniteNumber(
      sceneRect?.x,
      0
    );

  const top =
    resolveFiniteNumber(
      sceneRect?.y,
      0
    );

  const width =
    Math.max(
      0,
      resolveFiniteNumber(
        sceneRect?.width,
        0
      )
    );

  const height =
    Math.max(
      0,
      resolveFiniteNumber(
        sceneRect?.height,
        0
      )
    );

  return {
    x:
      clamp(
        x,
        left,
        left +
          width,
        left
      ),

    y:
      clamp(
        y,
        top,
        top +
          height,
        top
      )
  };
}

/**
 * Resolve the current distance from the cockroach to its harbourage point.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @returns {number|null} Distance in pixels or null.
 */
export function resolveCockroachHarbourageDistancePx(
  critter
) {
  const harbourage =
    resolveCockroachHarbourage(
      critter
    );

  if (!harbourage) {
    return null;
  }

  return Math.hypot(
    harbourage.x -
      critter.x,
    harbourage.y -
      critter.y
  );
}

/**
 * Resolve hidden duration range for harbourage hiding.
 *
 * @param {object} preset - Active preset.
 * @returns {readonly number[]} Two-entry millisecond range.
 */
export function getHarbourageHiddenDurationRangeMs(
  preset
) {
  return normaliseNumericRange(
    preset?.harbourageHiddenDurationRangeMs,
    COCKROACH_CONFIG.harbourageHiddenDurationRangeMs ??
      [
        3000,
        15000
      ],
    "harbourageHiddenDurationRangeMs"
  );
}

/**
 * Resolve hide cooldown range for harbourage hiding.
 *
 * @param {object} preset - Active preset.
 * @returns {readonly number[]} Two-entry millisecond range.
 */
export function getHarbourageHideCooldownRangeMs(
  preset
) {
  return normaliseNumericRange(
    preset?.harbourageHideCooldownRangeMs,
    COCKROACH_CONFIG.harbourageHideCooldownRangeMs ??
      [
        10000,
        30000
      ],
    "harbourageHideCooldownRangeMs"
  );
}

/**
 * Write local debug information for panic harbourage hiding.
 *
 * These fields are separate from the calm harbourage hiding fields so debugging
 * can distinguish ordinary ambient hiding from panic harbourage escape.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @param {object} updateContext - Normalised behaviour context.
 * @param {object} details - Debug details.
 */
export function writeCockroachPanicHarbourageHideDebugState(
  critter,
  updateContext,
  details = {}
) {
  critter.cockroachDebugPanicHideEligible =
    details.eligible ===
      true;

  critter.cockroachDebugPanicHideReason =
    details.reason ??
    "none";

  critter.cockroachDebugPanicHideEnabled =
    details.enabled ===
      true;

  critter.cockroachDebugPanicHideAvoiding =
    details.avoiding ===
      true;

  critter.cockroachDebugPanicHideHasHarbourage =
    details.hasHarbourage ===
      true;

  critter.cockroachDebugPanicHideWallId =
    details.wallId ??
    null;

  critter.cockroachDebugPanicHideHarbourageWallId =
    details.harbourageWallId ??
    null;

  critter.cockroachDebugPanicHideSameHarbourage =
    details.sameHarbourage ===
      true;

  critter.cockroachDebugPanicHideWallContactAgeMs =
    Number.isFinite(
      Number(
        details.wallContactAgeMs
      )
    )
      ? Number(
          details.wallContactAgeMs
        )
      : null;

  critter.cockroachDebugPanicHideWallContactMemoryMs =
    Number.isFinite(
      Number(
        details.wallContactMemoryMs
      )
    )
      ? Number(
          details.wallContactMemoryMs
        )
      : null;

  critter.cockroachDebugPanicHideProbability =
    Number.isFinite(
      Number(
        details.probability
      )
    )
      ? Number(
          details.probability
        )
      : null;

  critter.cockroachDebugPanicHideLastUpdatedAt =
    updateContext.currentTime;
}

/**
 * Write local debug information for the harbourage hiding state machine.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @param {object} updateContext - Normalised behaviour context.
 * @param {object} details - Debug details.
 */
export function writeCockroachHarbourageHideDebugState(
  critter,
  updateContext,
  details = {}
) {
  critter.cockroachDebugHarbourageHideState =
    details.state ??
    normaliseHarbourageHideState(
      critter.cockroachHarbourageHideState
    );

  critter.cockroachDebugHarbourageHideReason =
    details.reason ??
    "none";

  critter.cockroachDebugHarbourageHideRemainingMs =
    normaliseNonNegativeNumber(
      critter.cockroachHarbourageHideRemainingMs,
      0
    );

  critter.cockroachDebugHarbourageHideCooldownMs =
    normaliseNonNegativeNumber(
      critter.cockroachHarbourageHideCooldownMs,
      0
    );

  critter.cockroachDebugHarbourageHideDistancePx =
    Number.isFinite(
      Number(
        details.distancePx
      )
    )
      ? Number(
          details.distancePx
        )
      : null;

  critter.cockroachDebugHarbourageHideEligible =
    details.eligible ===
      true;

  critter.cockroachDebugHarbourageHideActive =
    details.active ===
      true ||
    isActiveHarbourageHideState(
      critter.cockroachHarbourageHideState
    );

  critter.cockroachDebugHarbourageHideProbability =
    Number.isFinite(
      Number(
        details.probability
      )
    )
      ? Number(
          details.probability
        )
      : null;

  critter.cockroachDebugHarbourageHideContactDistancePx =
    Number.isFinite(
      Number(
        details.contactDistancePx
      )
    )
      ? Number(
          details.contactDistancePx
        )
      : null;

  critter.cockroachDebugHarbourageHideRecentThreatAgeMs =
    Number.isFinite(
      Number(
        details.recentThreatAgeMs
      )
    )
      ? Number(
          details.recentThreatAgeMs
        )
      : null;

  critter.cockroachDebugHarbourageHideLastUpdatedAt =
    updateContext.currentTime;
}

/**
 * Resolve the current render alpha stored on a cockroach.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @returns {number} Alpha between zero and one.
 */
export function resolveCockroachCurrentAlpha(
  critter
) {
  const candidates = [
    critter.alpha,
    critter.renderAlpha,
    critter.visualAlpha,
    critter.baseAlpha,
    critter.opacity,
    1
  ];

  for (const candidate of candidates) {
    const numericValue =
      Number(
        candidate
      );

    if (
      Number.isFinite(
        numericValue
      )
    ) {
      return clamp(
        numericValue,
        0,
        1,
        1
      );
    }
  }

  return 1;
}

/**
 * Resolve the alpha restored after a hiding cycle.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @returns {number} Alpha between zero and one.
 */
export function resolveCockroachRestoredAlpha(
  critter
) {
  const candidates = [
    critter.baseAlpha,
    critter.opacity,
    critter.cockroachHarbourageHideAlphaBeforeFade,
    1
  ];

  for (const candidate of candidates) {
    const numericValue =
      Number(
        candidate
      );

    if (
      Number.isFinite(
        numericValue
      )
    ) {
      return clamp(
        numericValue,
        0,
        1,
        1
      );
    }
  }

  return 1;
}

/**
 * Apply one local visual alpha value to all render-alpha aliases.
 *
 * @param {object} critter - Mutable cockroach runtime state.
 * @param {number} alpha - Candidate alpha.
 */
export function setCockroachVisualAlpha(
  critter,
  alpha
) {
  const validAlpha =
    clamp(
      alpha,
      0,
      1,
      1
    );

  critter.alpha =
    validAlpha;

  critter.renderAlpha =
    validAlpha;

  critter.visualAlpha =
    validAlpha;
}

/**
 * Determine whether a harbourage hide state suppresses ordinary movement.
 *
 * @param {unknown} value - Candidate state.
 * @returns {boolean} True when active.
 */
export function isActiveHarbourageHideState(
  value
) {
  const state =
    normaliseHarbourageHideState(
      value
    );

  return state ===
    COCKROACH_HARBOURAGE_HIDE_STATES.FADE_OUT ||
    state ===
      COCKROACH_HARBOURAGE_HIDE_STATES.HIDDEN ||
    state ===
      COCKROACH_HARBOURAGE_HIDE_STATES.FADE_IN;
}

/**
 * Determine whether a harbourage hide state string is supported.
 *
 * @param {unknown} value - Candidate state.
 * @returns {boolean} True when valid.
 */
export function isValidHarbourageHideState(
  value
) {
  return Object.values(
    COCKROACH_HARBOURAGE_HIDE_STATES
  ).includes(
    value
  );
}

/**
 * Normalise one harbourage hide state.
 *
 * @param {unknown} value - Candidate state.
 * @returns {string} Supported state.
 */
export function normaliseHarbourageHideState(
  value
) {
  return isValidHarbourageHideState(
    value
  )
    ? value
    : COCKROACH_HARBOURAGE_HIDE_STATES.VISIBLE;
}

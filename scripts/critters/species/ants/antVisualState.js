// scripts/critters/species/ants/antVisualState.js

import {
  clamp,
  smoothstep
} from "./antUtilities.js";

/**
 * Set the critter alpha and every known render-facing alpha field together.
 *
 * The renderer should normally read critter.alpha, and the live PIXI sprite
 * should mirror that value. This helper also stores renderAlpha and visualAlpha
 * as harmless defensive aliases so future renderer refactors do not accidentally
 * ignore a trail endpoint fade.
 *
 * This function deliberately does not modify baseAlpha. baseAlpha is the
 * ordinary restored opacity and must not be overwritten by temporary sink,
 * re-emergence, trail-exit, or trail-re-entry fades.
 *
 * @param {object} critter - Mutable living ant state.
 * @param {number} alpha - Target alpha.
 */
export function setCritterAlpha(
  critter,
  alpha
) {
  if (
    !critter ||
    typeof critter !==
      "object"
  ) {
    return;
  }

  const safeAlpha =
    normaliseAlpha(
      alpha,
      1
    );

  critter.alpha =
    safeAlpha;

  critter.renderAlpha =
    safeAlpha;

  critter.visualAlpha =
    safeAlpha;

  if (
    isUsableSprite(
      critter.sprite
    )
  ) {
    critter.sprite.alpha =
      safeAlpha;
  }
}

/**
 * Set sprite visibility safely and mirror it onto the critter state.
 *
 * Keeping a state-side spriteVisible flag is defensive. The renderer may ignore
 * it, but it gives behaviour code and diagnostics a consistent way to see what
 * the visual layer was last asked to do.
 *
 * @param {object} critter - Mutable living ant state.
 * @param {boolean} visible - Visibility state.
 */
export function setCritterSpriteVisible(
  critter,
  visible
) {
  if (
    !critter ||
    typeof critter !==
      "object"
  ) {
    return;
  }

  const safeVisible =
    visible ===
    true;

  critter.spriteVisible =
    safeVisible;

  if (
    isUsableSprite(
      critter.sprite
    )
  ) {
    critter.sprite.visible =
      safeVisible;
  }
}

/**
 * Resolve current visible alpha.
 *
 * The current temporary alpha should win over ordinary base alpha. This matters
 * during trail endpoint fades, where alpha is intentionally animated without
 * changing the ant's normal restored opacity.
 *
 * @param {object} critter - Mutable living ant state.
 * @returns {number} Alpha value.
 */
export function resolveVisibleAlpha(
  critter
) {
  if (
    !critter ||
    typeof critter !==
      "object"
  ) {
    return 1;
  }

  const candidates = [
    critter.alpha,
    critter.renderAlpha,
    critter.visualAlpha,
    critter.sprite?.alpha,
    critter.baseAlpha
  ];

  for (
    const candidate of
    candidates
  ) {
    if (
      Number.isFinite(
        candidate
      )
    ) {
      return normaliseAlpha(
        candidate,
        1
      );
    }
  }

  return 1;
}

/**
 * Resolve an ant's ordinary base alpha.
 *
 * Temporary fade alpha must not become the base alpha. During trail endpoint
 * fade, critter.alpha falls towards zero. If baseAlpha is missing, prefer the
 * cached re-emergence target that was captured before the fade began, then
 * fall back to the live sprite alpha only if it is meaningfully visible.
 *
 * @param {object} critter - Mutable living ant state.
 * @returns {number} Base alpha.
 */
export function resolveBaseAlpha(
  critter
) {
  if (
    !critter ||
    typeof critter !==
      "object"
  ) {
    return 1;
  }

  const candidates = [
    critter.baseAlpha,
    critter.trailEndpointReemergeTargetAlpha,
    critter.sprite?.alpha,
    critter.alpha,
    critter.renderAlpha,
    critter.visualAlpha
  ];

  for (
    const candidate of
    candidates
  ) {
    if (
      Number.isFinite(
        candidate
      ) &&
      candidate > 0
    ) {
      return normaliseAlpha(
        candidate,
        1
      );
    }
  }

  return 1;
}

/**
 * Begin a generic trail endpoint fade-out.
 *
 * This supports the visible "walk off screen" illusion for off-scene trail
 * sinks and sources. The calling behaviour remains responsible for deciding
 * when the endpoint has been reached and what re-entry position should be used.
 *
 * @param {object} critter - Mutable living ant state.
 * @param {object} [options={}] - Fade options.
 * @param {number} [options.durationMs=500] - Fade duration.
 * @param {number} [options.targetAlpha=0] - Final alpha.
 * @returns {boolean} True when fade state was started.
 */
export function beginTrailEndpointFadeOut(
  critter,
  options = {}
) {
  if (
    !critter ||
    typeof critter !==
      "object"
  ) {
    return false;
  }

  critter.trailEndpointVisualMode =
    "fade-out";

  critter.trailEndpointFadeOutActive =
    true;

  critter.trailEndpointFadeInActive =
    false;

  critter.trailEndpointProximityFadeActive =
    false;

  critter.trailEndpointFadeElapsedMs =
    0;

  critter.trailEndpointFadeDurationMs =
    resolvePositiveDurationMs(
      options.durationMs,
      500
    );

  critter.trailEndpointFadeStartAlpha =
    resolveVisibleAlpha(
      critter
    );

  critter.trailEndpointFadeTargetAlpha =
    normaliseAlpha(
      options.targetAlpha,
      0
    );

  critter.trailEndpointReemergeTargetAlpha =
    resolveBaseAlpha(
      critter
    );

  setCritterSpriteVisible(
    critter,
    true
  );

  return true;
}

/**
 * Begin a generic trail endpoint fade-in.
 *
 * This is intended for reappearing from a trail source after an off-scene sink
 * has been consumed.
 *
 * @param {object} critter - Mutable living ant state.
 * @param {object} [options={}] - Fade options.
 * @param {number} [options.durationMs=650] - Fade duration.
 * @param {number} [options.startAlpha=0] - Starting alpha.
 * @param {number|null} [options.targetAlpha=null] - Final alpha.
 * @returns {boolean} True when fade state was started.
 */
export function beginTrailEndpointFadeIn(
  critter,
  options = {}
) {
  if (
    !critter ||
    typeof critter !==
      "object"
  ) {
    return false;
  }

  const targetAlpha =
    options.targetAlpha ===
      null ||
    options.targetAlpha ===
      undefined
      ? resolveBaseAlpha(
          critter
        )
      : normaliseAlpha(
          options.targetAlpha,
          1
        );

  critter.trailEndpointVisualMode =
    "fade-in";

  critter.trailEndpointFadeInActive =
    true;

  critter.trailEndpointFadeOutActive =
    false;

  critter.trailEndpointProximityFadeActive =
    false;

  critter.trailEndpointFadeElapsedMs =
    0;

  critter.trailEndpointFadeDurationMs =
    resolvePositiveDurationMs(
      options.durationMs,
      650
    );

  critter.trailEndpointFadeStartAlpha =
    normaliseAlpha(
      options.startAlpha,
      0
    );

  critter.trailEndpointFadeTargetAlpha =
    targetAlpha;

  critter.trailEndpointReemergeTargetAlpha =
    targetAlpha;

  setCritterSpriteVisible(
    critter,
    true
  );

  critter.viewportVisible =
    true;

  setCritterAlpha(
    critter,
    critter.trailEndpointFadeStartAlpha
  );

  return true;
}

/**
 * Apply a proximity fade while an ant approaches an off-scene trail endpoint.
 *
 * Unlike beginTrailEndpointFadeOut(...), this is not a time-based animation.
 * It is a direct fade amount derived from endpoint distance. It intentionally
 * uses the current base alpha as the upper bound so it remains compatible with
 * any future non-full-opacity critter variants.
 *
 * @param {object} critter - Mutable living ant state.
 * @param {number} progress - Visible progress from 0 to 1.
 * @returns {boolean} True when alpha was updated.
 */
export function applyTrailEndpointProximityFade(
  critter,
  progress
) {
  if (
    !critter ||
    typeof critter !==
      "object"
  ) {
    return false;
  }

  if (
    critter.trailEndpointFadeInActive ===
      true ||
    critter.trailEndpointFadeOutActive ===
      true
  ) {
    return false;
  }

  const baseAlpha =
    resolveBaseAlpha(
      critter
    );

  const fadeProgress =
    normaliseAlpha(
      progress,
      1
    );

  critter.trailEndpointVisualMode =
    "proximity-fade";

  critter.trailEndpointProximityFadeActive =
    true;

  critter.trailEndpointReemergeTargetAlpha =
    baseAlpha;

  setCritterSpriteVisible(
    critter,
    true
  );

  setCritterAlpha(
    critter,
    baseAlpha *
      fadeProgress
  );

  return true;
}

/**
 * Clear a proximity fade and restore ordinary alpha.
 *
 * Time-based trail endpoint fade-in/fade-out states are left untouched. This
 * allows antTrails.js to stop a proximity fade when the ant moves away from an
 * off-scene endpoint without interrupting a deliberate re-entry fade.
 *
 * @param {object} critter - Mutable living ant state.
 * @param {object} [options={}] - Clear options.
 * @param {boolean} [options.restoreAlpha=true] - Restore base alpha.
 * @returns {boolean} True when state changed.
 */
export function clearTrailEndpointProximityFade(
  critter,
  options = {}
) {
  if (
    !critter ||
    typeof critter !==
      "object" ||
    critter.trailEndpointProximityFadeActive !==
      true
  ) {
    return false;
  }

  critter.trailEndpointProximityFadeActive =
    false;

  if (
    critter.trailEndpointVisualMode ===
      "proximity-fade"
  ) {
    critter.trailEndpointVisualMode =
      null;
  }

  if (
    options.restoreAlpha !==
      false &&
    critter.trailEndpointFadeInActive !==
      true &&
    critter.trailEndpointFadeOutActive !==
      true
  ) {
    setCritterAlpha(
      critter,
      resolveBaseAlpha(
        critter
      )
    );
  }

  return true;
}

/**
 * Update any active time-based trail endpoint fade.
 *
 * @param {object} critter - Mutable living ant state.
 * @param {number} deltaMS - Elapsed time in milliseconds.
 * @returns {object} Fade result.
 */
export function updateTrailEndpointFade(
  critter,
  deltaMS
) {
  if (
    !critter ||
    typeof critter !==
      "object" ||
    (
      critter.trailEndpointFadeInActive !==
        true &&
      critter.trailEndpointFadeOutActive !==
        true
    )
  ) {
    return {
      active:
        false,

      completed:
        false,

      mode:
        null,

      alpha:
        resolveVisibleAlpha(
          critter
        )
    };
  }

  const durationMs =
    resolvePositiveDurationMs(
      critter.trailEndpointFadeDurationMs,
      1
    );

  critter.trailEndpointFadeElapsedMs =
    Math.min(
      durationMs,
      normaliseNonNegativeNumber(
        critter.trailEndpointFadeElapsedMs,
        0
      ) +
        normaliseNonNegativeNumber(
          deltaMS,
          0
        )
    );

  const rawProgress =
    durationMs > 0
      ? critter.trailEndpointFadeElapsedMs /
        durationMs
      : 1;

  const progress =
    smoothstep(
      clamp(
        rawProgress,
        0,
        1
      )
    );

  const startAlpha =
    normaliseAlpha(
      critter.trailEndpointFadeStartAlpha,
      resolveVisibleAlpha(
        critter
      )
    );

  const targetAlpha =
    normaliseAlpha(
      critter.trailEndpointFadeTargetAlpha,
      resolveBaseAlpha(
        critter
      )
    );

  const alpha =
    startAlpha +
    (
      targetAlpha -
      startAlpha
    ) *
      progress;

  setCritterSpriteVisible(
    critter,
    true
  );

  setCritterAlpha(
    critter,
    alpha
  );

  if (
    rawProgress <
      1
  ) {
    return {
      active:
        true,

      completed:
        false,

      mode:
        critter.trailEndpointVisualMode ??
        null,

      alpha
    };
  }

  const completedMode =
    critter.trailEndpointVisualMode ??
    null;

  const completedAlpha =
    targetAlpha;

  critter.trailEndpointFadeInActive =
    false;

  critter.trailEndpointFadeOutActive =
    false;

  critter.trailEndpointFadeElapsedMs =
    0;

  critter.trailEndpointFadeDurationMs =
    0;

  critter.trailEndpointFadeStartAlpha =
    null;

  critter.trailEndpointFadeTargetAlpha =
    null;

  critter.trailEndpointVisualMode =
    null;

  setCritterAlpha(
    critter,
    completedAlpha
  );

  return {
    active:
      false,

    completed:
      true,

    mode:
      completedMode,

    alpha:
      completedAlpha
  };
}

/**
 * Clear all trail endpoint visual state.
 *
 * @param {object} critter - Mutable living ant state.
 * @param {object} [options={}] - Clear options.
 * @param {boolean} [options.preserveAlpha=false] - Do not restore alpha.
 */
export function clearTrailEndpointVisualState(
  critter,
  options = {}
) {
  if (
    !critter ||
    typeof critter !==
      "object"
  ) {
    return;
  }

  critter.trailEndpointVisualMode =
    null;

  critter.trailEndpointProximityFadeActive =
    false;

  critter.trailEndpointFadeInActive =
    false;

  critter.trailEndpointFadeOutActive =
    false;

  critter.trailEndpointFadeElapsedMs =
    0;

  critter.trailEndpointFadeDurationMs =
    0;

  critter.trailEndpointFadeStartAlpha =
    null;

  critter.trailEndpointFadeTargetAlpha =
    null;

  if (
    options.preserveAlpha !==
      true
  ) {
    setCritterAlpha(
      critter,
      resolveBaseAlpha(
        critter
      )
    );
  }
}

/**
 * Determine whether any trail endpoint visual state is currently active.
 *
 * @param {object} critter - Mutable living ant state.
 * @returns {boolean} True when trail endpoint visual state is active.
 */
export function isTrailEndpointVisualActive(
  critter
) {
  return Boolean(
    critter &&
    typeof critter ===
      "object" &&
    (
      critter.trailEndpointProximityFadeActive ===
        true ||
      critter.trailEndpointFadeInActive ===
        true ||
      critter.trailEndpointFadeOutActive ===
        true
    )
  );
}

/**
 * Determine whether a PIXI sprite-like object can be safely written.
 *
 * @param {object|null} sprite - Candidate sprite.
 * @returns {boolean} True when the sprite can be updated.
 */
function isUsableSprite(
  sprite
) {
  return (
    sprite &&
    typeof sprite ===
      "object" &&
    sprite.destroyed !==
      true
  );
}

/**
 * Normalise an alpha value into the renderer-safe range 0 to 1.
 *
 * The project clamp helper is used only after the value is confirmed finite.
 * Passing NaN directly into a generic clamp can preserve NaN, which would then
 * make sprite alpha updates fail silently or render unpredictably.
 *
 * @param {unknown} value - Candidate alpha.
 * @param {number} fallback - Fallback alpha.
 * @returns {number} Safe alpha.
 */
function normaliseAlpha(
  value,
  fallback
) {
  const numericValue =
    Number(
      value
    );

  if (
    Number.isFinite(
      numericValue
    )
  ) {
    return clamp(
      numericValue,
      0,
      1
    );
  }

  const numericFallback =
    Number(
      fallback
    );

  if (
    Number.isFinite(
      numericFallback
    )
  ) {
    return clamp(
      numericFallback,
      0,
      1
    );
  }

  return 1;
}

/**
 * Resolve a positive duration in milliseconds.
 *
 * @param {unknown} value - Candidate duration.
 * @param {number} fallback - Fallback duration.
 * @returns {number} Positive duration.
 */
function resolvePositiveDurationMs(
  value,
  fallback
) {
  const numericValue =
    Number(
      value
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

  const numericFallback =
    Number(
      fallback
    );

  return Number.isFinite(
    numericFallback
  ) &&
    numericFallback >
      0
    ? numericFallback
    : 1;
}

/**
 * Resolve a non-negative finite number.
 *
 * @param {unknown} value - Candidate value.
 * @param {number} fallback - Fallback value.
 * @returns {number} Non-negative number.
 */
function normaliseNonNegativeNumber(
  value,
  fallback
) {
  const numericValue =
    Number(
      value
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

  return Number.isFinite(
    fallback
  ) &&
    fallback >=
      0
    ? fallback
    : 0;
}

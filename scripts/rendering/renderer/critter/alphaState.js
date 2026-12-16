// scripts/rendering/renderer/critter/alphaState.js

/**
 * Purpose
 *
 * This renderer helper resolves the alpha values stored on mutable critter
 * state. It exists so state finalisation and sprite application can share the
 * same opacity contract without importing each other's broader PIXI concerns.
 */

import {
  CRITTER_LIFECYCLE_STATES
} from "../../../critterState/critterLifecycle.js";

import {
  clamp
} from "../support/rendererNumberUtils.js";

import {
  resolveCritterOpacityMultiplier
} from "./appearanceEffects.js";

/**
 * Return the final initial sprite alpha for one lifecycle.
 *
 * @param {object} critter - Mutable local critter state.
 * @returns {number} Alpha between zero and one.
 */
export function resolveCritterRenderAlpha(
  critter,
  options = {}
) {
  if (isCritterRenderSuppressed(critter)) {
    return 0;
  }

  if (
    !critter.deathRecord &&
    critter.lifecycleState ===
      CRITTER_LIFECYCLE_STATES.ALIVE
  ) {
    return clamp(
      resolveCurrentCritterAlpha(
        critter
      ) *
        resolveCritterTimeSensitivityAlphaMultiplier(
          critter
        ) *
        resolveCritterOpacityMultiplier(
          critter
        ) *
        resolveCritterInitialRevealMultiplier(
          critter,
          options?.currentTime
        ),
      0,
      1,
      0
    );
  }

  const baseAlpha =
    resolveBaseCritterAlpha(
      critter
    );

  const deathStartAlpha =
    Number.isFinite(
      Number(
        critter.deathStartAlpha
      )
    )
      ? Number(
          critter.deathStartAlpha
        )
      : baseAlpha;

  const fadeAlpha =
    clamp(
      critter.deathFadeAlpha,
      0,
      1,
      0
    );

  return clamp(
    deathStartAlpha *
      fadeAlpha *
      resolveCritterOpacityMultiplier(
        critter
      ),
    0,
    1,
    0
  );
}

/**
 * Resolve the render-only initial reveal multiplier for one living critter.
 *
 * @param {object|null} critter - Mutable local critter state.
 * @param {number|null} [currentTime=null] - Current timestamp.
 * @returns {number} Multiplier from 0 to 1.
 */
export function resolveCritterInitialRevealMultiplier(
  critter,
  currentTime = null
) {
  const startedAt =
    Number(
      critter?.initialRevealStartedAt
    );

  if (
    !Number.isFinite(
      startedAt
    )
  ) {
    return 1;
  }

  const delayMs =
    Math.max(
      0,
      Number(
        critter?.initialRevealDelayMs
      ) || 0
    );

  const durationMs =
    Math.max(
      0,
      Number(
        critter?.initialRevealDurationMs
      ) || 0
    );

  const now =
    Number.isFinite(
      Number(
        currentTime
      )
    )
      ? Number(
          currentTime
        )
      : Date.now();

  const elapsedMs =
    now -
    startedAt -
    delayMs;

  if (
    elapsedMs <=
      0
  ) {
    return 0;
  }

  if (
    durationMs <=
      0
  ) {
    return 1;
  }

  return clamp(
    elapsedMs /
      durationMs,
    0,
    1,
    1
  );
}

/**
 * Resolve one critter's normal living opacity.
 *
 * @param {object} critter - Mutable local critter state.
 * @returns {number} Alpha between zero and one.
 */
export function resolveBaseCritterAlpha(
  critter
) {
  const candidates = [
    critter.baseAlpha,
    critter.initialAlpha,
    critter.opacity,
    critter.sprite?.alpha,
    critter.alpha,
    1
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
 * Resolve the render-only activity fade multiplier.
 *
 * @param {object|null} critter - Mutable local critter state.
 * @returns {number} Multiplier from 0 to 1.
 */
function resolveCritterTimeSensitivityAlphaMultiplier(
  critter
) {
  const multiplier =
    Number(
      critter?.timeSensitivityAlphaMultiplier
    );

  if (
    !Number.isFinite(
      multiplier
    )
  ) {
    return 1;
  }

  return clamp(
    multiplier,
    0,
    1,
    1
  );
}

function isCritterRenderSuppressed(
  critter
) {
  return Boolean(
    critter?.hidden === true ||
    critter?.visible === false ||
    critter?.renderable === false
  );
}

/**
 * Resolve the current render alpha for a living critter.
 *
 * This intentionally differs from resolveBaseCritterAlpha(). baseAlpha is the
 * ordinary restored opacity, while alpha/renderAlpha/visualAlpha may be a
 * temporary state-driven value used by species behaviour.
 *
 * @param {object} critter - Mutable local critter state.
 * @returns {number} Current render alpha between zero and one.
 */
function resolveCurrentCritterAlpha(
  critter
) {
  const candidates = [
    critter.alpha,
    critter.renderAlpha,
    critter.visualAlpha,
    critter.sprite?.alpha,
    critter.baseAlpha,
    1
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

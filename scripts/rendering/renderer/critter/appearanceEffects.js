// scripts/rendering/renderer/critter/appearanceEffects.js

/**
 * Purpose
 *
 * This helper owns critter-level visual effects that are neither movement nor
 * lifecycle state. It keeps population appearance controls out of species
 * behaviour and applies them defensively across Foundry/PIXI versions.
 */

import "../support/rendererNumberUtils.js";

const AMBIENT_CRITTERS_DARKNESS_FILTER_MARKER =
  "__ambientCrittersDarknessFilter";

import { reportDiagnostic } from "../../../diagnostics/diagnosticReporter.js";

const spriteFilterState = new WeakMap();

const spriteAppearanceState =
  new WeakMap();

import {
  resolveCritterUnderwaterDarkness,
  resolveCritterWaterTintColor,
  resolveCritterWaterTintStrength
} from "./appearanceValues.js";

export {resolveCritterOpacityMultiplier} from "./appearanceValues.js";

/**
 * Apply critter appearance effects to a PIXI-like sprite.
 *
 * @param {object|null} critter - Mutable critter state.
 * @param {object|null} sprite - PIXI-like sprite.
 * @returns {object|null} The sprite, or null when unavailable.
 */
export function applyCritterAppearanceEffects(
  critter,
  sprite = critter?.sprite ?? null
) {
  if (
    !sprite ||
    typeof sprite !==
      "object" ||
    sprite.destroyed ===
      true
  ) {
    return null;
  }

  // Strengths stay live so enabling an effect takes place on this render.
  // With both disabled, colour parsing and effect setup cannot affect output.
  const darkness = resolveCritterUnderwaterDarkness(critter);
  const tintStrength = resolveCritterWaterTintStrength(critter);
  if (darkness <= 0 && tintStrength <= 0) {
    clearManagedDarknessFilter(sprite);
    restoreManagedTint(sprite);
    return sprite;
  }
  applyUnderwaterAppearance({
    sprite, darkness, tintStrength,
    tintColor: resolveCritterWaterTintColor(critter)
  });

  return sprite;
}

/**
 * Apply or clear the underwater appearance effect.
 *
 * @param {object} options - Effect values.
 * @param {object} options.sprite - PIXI-like sprite.
 * @param {number} options.darkness - Darkness strength.
 * @param {number} options.tintColor - Packed RGB tint.
 * @param {number} options.tintStrength - Tint strength.
 */
function applyUnderwaterAppearance({
  sprite,
  darkness,
  tintColor,
  tintStrength
}) {
  // The public entry point already resolves both strengths into [0, 1]
  // and handles the disabled case before reaching this private helper.
  const darknessAmount = darkness;
  const tintAmount = tintStrength;

  const previous = spriteFilterState.get(sprite);
  if (previous?.darkness === darknessAmount && previous.tintColor === tintColor &&
      previous.tintStrength === tintAmount && sprite.filters?.includes(previous.filter)) return;

  const filter =
    createUnderwaterFilter({
      existingFilter: previous?.filter,
      darkness:
        darknessAmount,
      tintColor,
      tintStrength:
        tintAmount
    });

  if (filter) {
    spriteFilterState.set(sprite, {filter, darkness: darknessAmount, tintColor, tintStrength: tintAmount});
    restoreManagedTint(
      sprite
    );

    setManagedDarknessFilter(
      sprite,
      filter
    );

    return;
  }

  clearManagedDarknessFilter(
    sprite
  );

  applyManagedTint(
    sprite,
    {
      darkness:
        darknessAmount,
      tintColor,
      tintStrength:
        tintAmount
    }
  );
}

/**
 * Create a PIXI ColorMatrixFilter configured for underwater appearance.
 *
 * @param {object} options - Filter values.
 * @param {number} options.darkness - Darkness strength.
 * @param {number} options.tintColor - Packed RGB tint.
 * @param {number} options.tintStrength - Tint strength.
 * @returns {object|null} Filter instance or null.
 */
function createUnderwaterFilter({
  existingFilter = null,
  darkness,
  tintColor,
  tintStrength
}) {
  const Constructor =
    resolvePixiColorMatrixFilterConstructor(
      globalThis.PIXI
    );

  if (
    typeof Constructor !==
      "function"
  ) {
    return null;
  }

  const filter =
    existingFilter ?? new Constructor();

  filter[
    AMBIENT_CRITTERS_DARKNESS_FILTER_MARKER
  ] =
    true;

  const red =
    1 -
    darkness *
      0.58;

  const green =
    1 -
    darkness *
      0.5;

  const blue =
    1 -
    darkness *
      0.35;

  const tintRed =
    resolveTintChannel(
      tintColor,
      16
    ) /
    255;

  const tintGreen =
    resolveTintChannel(
      tintColor,
      8
    ) /
    255;

  const tintBlue =
    resolveTintChannel(
      tintColor,
      0
    ) /
    255;

  const passthrough =
    1 -
    tintStrength;

  filter.matrix =
    [
      red * passthrough, 0, 0, 0, tintRed * tintStrength,
      0, green * passthrough, 0, 0, tintGreen * tintStrength,
      0, 0, blue * passthrough, 0, tintBlue * tintStrength,
      0, 0, 0, 1, 0
    ];

  return filter;
}

/**
 * Resolve the PIXI colour-matrix filter without touching deprecated aliases
 * when a current constructor is available.
 *
 * @param {object|null} pixi - PIXI namespace.
 * @returns {Function|null} Filter constructor or null.
 */
function resolvePixiColorMatrixFilterConstructor(
  pixi
) {
  const directConstructor =
    pixi?.ColorMatrixFilter;

  if (
    typeof directConstructor ===
      "function"
  ) {
    return directConstructor;
  }

  const legacyConstructor =
    pixi
      ?.filters
      ?.ColorMatrixFilter;

  return typeof legacyConstructor ===
    "function"
    ? legacyConstructor
    : null;
}

/**
 * Replace the module-owned darkness filter without disturbing other filters.
 *
 * @param {object} sprite - PIXI-like sprite.
 * @param {object} filter - Module-owned filter.
 */
function setManagedDarknessFilter(
  sprite,
  filter
) {
  if (sprite.filters?.includes(filter)) return;
  const filters =
    Array.isArray(
      sprite.filters
    )
      ? sprite.filters.filter(
          (
            candidate
          ) =>
            !candidate?.[
              AMBIENT_CRITTERS_DARKNESS_FILTER_MARKER
            ]
        )
      : [];

  sprite.filters =
    [
      ...filters,
      filter
    ];
}

/**
 * Clear the module-owned darkness filter.
 *
 * @param {object} sprite - PIXI-like sprite.
 */
function clearManagedDarknessFilter(sprite) {
  const owned = spriteFilterState.get(sprite)?.filter;
  const currentFilters = sprite.filters;
  if (!owned && (!Array.isArray(currentFilters) || currentFilters.length === 0)) return;
  const filters = Array.isArray(currentFilters) ? currentFilters : [];
  if (!owned && !filters.some(filter => filter?.[AMBIENT_CRITTERS_DARKNESS_FILTER_MARKER])) return;
  const removed = new Set(filters.filter(filter => filter?.[AMBIENT_CRITTERS_DARKNESS_FILTER_MARKER]));
  if (owned) removed.add(owned);
  if (removed.size === 0) return;
  const retained = filters.filter(filter => !removed.has(filter));
  sprite.filters = retained.length ? retained : null;
  spriteFilterState.delete(sprite);
  for (const filter of removed) {
    try { filter.destroy?.(); }
    catch (error) {
      reportDiagnostic({code: "rendering.appearance-filter-disposal-failed", severity: "warn",
        message: "An owned appearance filter could not be released.",
        context: {spriteName: sprite.name ?? null},
        nextAction: "Inspect the filter implementation if this recurs during Scene cleanup.", error});
    }
  }
}

/** Release only this module's appearance resources before destroying a sprite. */
export function releaseCritterAppearanceEffects(sprite) {
  if (!sprite) return;
  clearManagedDarknessFilter(sprite);
  restoreManagedTint(sprite);
  spriteAppearanceState.delete(sprite);
}

/**
 * Apply a fallback tint when ColorMatrixFilter is unavailable.
 *
 * @param {object} sprite - PIXI-like sprite.
 * @param {object} options - Tint values.
 * @param {number} options.darkness - Darkness strength.
 * @param {number} options.tintColor - Packed RGB tint.
 * @param {number} options.tintStrength - Tint strength.
 */
function applyManagedTint(
  sprite,
  {
    darkness,
    tintColor,
    tintStrength
  }
) {
  const state =
    getSpriteAppearanceState(
      sprite
    );

  const baseTint =
    state.baseTint;

  const red =
    resolveUnderwaterTintChannel({
      base:
        resolveTintChannel(
          baseTint,
          16
        ),
      tint:
        resolveTintChannel(
          tintColor,
          16
        ),
      darkness,
      tintStrength,
      darknessMultiplier:
        0.58
    });

  const green =
    resolveUnderwaterTintChannel({
      base:
        resolveTintChannel(
          baseTint,
          8
        ),
      tint:
        resolveTintChannel(
          tintColor,
          8
        ),
      darkness,
      tintStrength,
      darknessMultiplier:
        0.5
    });

  const blue =
    resolveUnderwaterTintChannel({
      base:
        resolveTintChannel(
          baseTint,
          0
        ),
      tint:
        resolveTintChannel(
          tintColor,
          0
        ),
      darkness,
      tintStrength,
      darknessMultiplier:
        0.35
    });

  sprite.tint =
    (
      clampColourChannel(
        red
      ) <<
        16
    ) |
    (
      clampColourChannel(
        green
      ) <<
        8
    ) |
    clampColourChannel(
      blue
    );
}

/**
 * Restore the tint captured before this module applied its fallback effect.
 *
 * @param {object} sprite - PIXI-like sprite.
 */
function restoreManagedTint(
  sprite
) {
  const state =
    spriteAppearanceState.get(
      sprite
    );

  if (
    !state ||
    state.tintManaged !==
      true
  ) {
    return;
  }

  sprite.tint =
    state.baseTint;

  state.tintManaged =
    false;
}

/**
 * Return mutable appearance state for one sprite.
 *
 * @param {object} sprite - PIXI-like sprite.
 * @returns {object} Mutable appearance state.
 */
function getSpriteAppearanceState(
  sprite
) {
  let state =
    spriteAppearanceState.get(
      sprite
    );

  if (!state) {
    state =
      {
        baseTint:
          resolveSpriteTint(
            sprite
          ),
        tintManaged:
          true
      };

    spriteAppearanceState.set(
      sprite,
      state
    );
  }

  state.tintManaged =
    true;

  return state;
}

/**
 * Resolve a sprite's current tint, defaulting to white.
 *
 * @param {object} sprite - PIXI-like sprite.
 * @returns {number} RGB tint.
 */
function resolveSpriteTint(
  sprite
) {
  const tint =
    Number(
      sprite?.tint
    );

  return Number.isFinite(
    tint
  )
    ? tint &
        0xffffff
    : 0xffffff;
}

/**
 * Resolve one RGB channel from a packed tint.
 *
 * @param {number} tint - Packed tint.
 * @param {number} shift - Channel shift.
 * @returns {number} Channel value.
 */
function resolveTintChannel(
  tint,
  shift
) {
  return (
    tint >>
      shift
  ) &
    0xff;
}

/**
 * Resolve one fallback tint channel with darkness and water tint applied.
 *
 * @param {object} options - Channel values.
 * @param {number} options.base - Base channel.
 * @param {number} options.tint - Tint channel.
 * @param {number} options.darkness - Darkness strength.
 * @param {number} options.tintStrength - Tint strength.
 * @param {number} options.darknessMultiplier - Channel darkness multiplier.
 * @returns {number} Blended channel.
 */
function resolveUnderwaterTintChannel({
  base,
  tint,
  darkness,
  tintStrength,
  darknessMultiplier
}) {
  const darkened =
    base *
    (
      1 -
      darkness *
        darknessMultiplier
    );

  return Math.round(
    darkened *
      (
        1 -
        tintStrength
      ) +
      tint *
        tintStrength
  );
}

/**
 * Clamp one RGB channel.
 *
 * @param {number} value - Candidate channel.
 * @returns {number} Integer channel.
 */
function clampColourChannel(
  value
) {
  return Math.max(
    0,
    Math.min(
      255,
      Number.isFinite(
        value
      )
        ? value
        : 0
    )
  );
}

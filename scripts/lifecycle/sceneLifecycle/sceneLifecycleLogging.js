// scripts/lifecycle/sceneLifecycle/sceneLifecycleLogging.js

import {
  normaliseIdentifier
} from "./sceneLifecycleValues.js";

/**
 * Format active population entries for lifecycle diagnostics.
 *
 * @param {readonly object[]} entries - Enabled population entries.
 * @returns {string} Human-readable entry list.
 */
export function formatPopulationEntriesForLog(
  entries
) {
  if (
    !Array.isArray(
      entries
    ) ||
    entries.length ===
      0
  ) {
    return "no populations";
  }

  return entries
    .map(
      (entry) =>
        `"${entry.id ?? entry.populationId ?? entry.presetId}" (${entry.preset?.label ?? entry.presetId}, ${entry.intensity})`
    )
    .join(
      ", "
    );
}

/**
 * Format the density-scaling Scene area for lifecycle diagnostics.
 *
 * @param {object|null} populationContext - Scene-size population context.
 * @returns {string} Human-readable Scene area.
 */
export function formatPopulationSceneAreaForLog(
  populationContext
) {
  const sceneAreaPx =
    Number(
      populationContext?.sceneAreaPx
    );

  if (
    !Number.isFinite(
      sceneAreaPx
    ) ||
    sceneAreaPx <=
      0
  ) {
    return "unknown";
  }

  const sceneAreaMegapixels =
    sceneAreaPx /
    1000000;

  return `${sceneAreaMegapixels.toFixed(2)} MPx`;
}

/**
 * Format the currently resolved population level for startup diagnostics.
 *
 * The renderer owns the actual population level. This log helper reads the
 * runtime-owned descriptor instead of rereading Scene flags, so the message
 * shows what the rendered critters actually received.
 *
 * @param {object|null} runtime - Ambient Critters runtime.
 * @returns {string} Human-readable level summary.
 */
export function formatRuntimePopulationLevelForLog(
  runtime
) {
  const level =
    runtime?.populationLevel ??
    runtime?.levelAwareness?.populationLevel ??
    runtime?.levelAwareness ??
    null;

  const provider =
    normaliseIdentifier(
      level?.levelProvider ??
      level?.provider ??
      runtime?.levelAwareness?.provider
    ) ??
    "base";

  const label =
    normaliseIdentifier(
      level?.levelLabel ??
      runtime?.levelAwareness?.levelLabel
    ) ??
    "Base Level";

  const band =
    normaliseElevationBandForLog(
      level?.elevationBand ??
      runtime?.levelAwareness?.elevationBand
    );

  return `critter level "${label}" using provider "${provider}" at elevation ${formatElevationBandForLog(
    band
  )}`;
}

/**
 * Normalise a log-only elevation band.
 *
 * @param {unknown} value - Candidate elevation band.
 * @returns {{bottom:number,top:number}} Finite point or band.
 */
function normaliseElevationBandForLog(
  value
) {
  const bottom =
    Number(
      value?.bottom
    );

  const top =
    Number(
      value?.top
    );

  const safeBottom =
    Number.isFinite(
      bottom
    )
      ? bottom
      : 0;

  const safeTop =
    Number.isFinite(
      top
    )
      ? top
      : safeBottom;

  return {
    bottom:
      safeBottom,

    top:
      safeTop
  };
}

/**
 * Format one log-only elevation band.
 *
 * @param {{bottom:number,top:number}} band - Elevation band.
 * @returns {string} Formatted band.
 */
function formatElevationBandForLog(
  band
) {
  if (
    band.bottom ===
    band.top
  ) {
    return String(
      band.bottom
    );
  }

  return `${band.bottom}-${band.top}`;
}

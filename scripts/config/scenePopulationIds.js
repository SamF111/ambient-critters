// scripts/config/scenePopulationIds.js

/**
 * Purpose
 *
 * This module owns stable Scene population ID generation. Runtime config and
 * Scene Config UI both use it so generated IDs stay consistent across saved
 * flag normalisation and rendered form editing.
 */

/**
 * Derive the internal population id from the current preset and row index.
 *
 * @param {object} options - Id values.
 * @returns {string} Population id.
 */
export function normalisePopulationIdValue({
  presetId,
  index
}) {
  return createPopulationIdFromPreset({
    presetId,
    index
  });
}

/**
 * Create or repair a population id so it is unique in one population list.
 *
 * @param {object} options - Id values.
 * @param {Function|null} [options.fallbackIdFactory] - Exhaustion fallback.
 * @returns {string|null} Unique id, or null when exhausted with no fallback.
 */
export function createUniquePopulationId({
  preferredId,
  presetId,
  index,
  usedIds,
  fallbackIdFactory =
    createTimestampFallbackPopulationId
}) {
  const preferred =
    String(
      preferredId ?? ""
    ).trim();

  if (
    preferred.length >
      0 &&
    !usedIds.has(
      preferred
    )
  ) {
    return preferred;
  }

  const defaultId =
    createPopulationIdFromPreset({
      presetId,
      index
    });

  if (
    !usedIds.has(
      defaultId
    )
  ) {
    return defaultId;
  }

  const baseId =
    createPopulationIdBase(
      preferred ||
      defaultId ||
      presetId ||
      "population"
    );

  for (
    let suffix = 2;
    suffix < 10000;
    suffix += 1
  ) {
    const candidate =
      `${baseId}-${suffix}`;

    if (
      !usedIds.has(
        candidate
      )
    ) {
      return candidate;
    }
  }

  return typeof fallbackIdFactory ===
    "function"
    ? fallbackIdFactory({
        baseId,
        defaultId,
        preferred,
        presetId,
        index,
        usedIds
      })
    : null;
}

/**
 * Create a stable default id for a newly added population.
 *
 * @param {object} options - Id values.
 * @returns {string} Default population id.
 */
export function createPopulationIdFromPreset({
  presetId,
  index
}) {
  const safePresetId =
    createPopulationIdBase(
      presetId
    );

  return `${safePresetId}-${index + 1}`;
}

/**
 * @param {unknown} value - Candidate id base.
 * @returns {string} Safe generated id base.
 */
export function createPopulationIdBase(
  value
) {
  return String(
    value ||
    "population"
  )
    .trim()
    .replace(
      /[^a-zA-Z0-9_-]+/g,
      "-"
    )
    .replace(
      /^-+|-+$/g,
      ""
    ) ||
    "population";
}

/**
 * Create the permissive rendered-form fallback when suffix space is exhausted.
 *
 * @param {object} options - Exhausted id values.
 * @returns {string} Timestamp-suffixed fallback id.
 */
function createTimestampFallbackPopulationId({
  baseId
}) {
  return `${baseId}-${Date.now()}`;
}

// scripts/critters/critterTerrainRules.js

const WATER_EXCLUDED_CRITTER_TYPE_IDS =
  new Set([
    "ant",
    "cockroach",
    "spider"
  ]);

const REGION_TERRAIN_SENSITIVE_CRITTER_TYPE_IDS =
  new Set([
    ...WATER_EXCLUDED_CRITTER_TYPE_IDS,
    "bird"
  ]);

/**
 * Determine whether a critter configuration has built-in protected-terrain
 * behaviour that depends on Region metadata.
 *
 * @param {object|null} configuration - Population or scene configuration.
 * @returns {boolean} True when Region terrain edits can affect the critter.
 */
export function isRegionTerrainSensitiveCritterConfiguration(
  configuration
) {
  const typeId =
    resolveConfiguredCritterTypeId(
      configuration
    );

  return Boolean(
    typeId &&
    REGION_TERRAIN_SENSITIVE_CRITTER_TYPE_IDS.has(
      typeId
    )
  );
}

/**
 * Determine whether a critter configuration is never allowed on protected
 * water terrain.
 *
 * @param {object|null} configuration - Population or scene configuration.
 * @returns {boolean} True when protected water is a built-in exclusion.
 */
export function isWaterExcludedCritterConfiguration(
  configuration
) {
  const typeId =
    resolveConfiguredCritterTypeId(
      configuration
    );

  return Boolean(
    typeId &&
    WATER_EXCLUDED_CRITTER_TYPE_IDS.has(
      typeId
    )
  );
}

/**
 * Resolve a critter type ID from either a resolved runtime configuration or a
 * stored Scene population entry.
 *
 * Stored entries usually contain presetId rather than typeId, so built-in
 * preset naming is used as a conservative fallback.
 *
 * @param {object|null} configuration - Population or scene configuration.
 * @returns {string|null} Lowercase critter type ID or null.
 */
export function resolveConfiguredCritterTypeId(
  configuration
) {
  if (
    !configuration ||
    typeof configuration !==
      "object" ||
    Array.isArray(
      configuration
    )
  ) {
    return null;
  }

  const directTypeId =
    firstNormalisedIdentifier([
      configuration.typeId,
      configuration.critterTypeId,
      configuration.critterType?.typeId,
      configuration.preset?.typeId,
      configuration.population?.typeId,
      configuration.population?.critterTypeId,
      configuration.population?.critterType?.typeId,
      configuration.population?.preset?.typeId,
      configuration.populationEntry?.typeId,
      configuration.populationEntry?.critterTypeId,
      configuration.configuration?.typeId,
      configuration.configuration?.critterTypeId,
      configuration.configuration?.preset?.typeId
    ]);

  if (directTypeId) {
    return directTypeId;
  }

  return inferBuiltInTypeIdFromIdentifier(
    firstNormalisedIdentifier([
      configuration.presetId,
      configuration.preset?.id,
      configuration.population?.presetId,
      configuration.population?.preset?.id,
      configuration.populationEntry?.presetId,
      configuration.populationEntry?.preset?.id,
      configuration.configuration?.presetId,
      configuration.configuration?.preset?.id,
      configuration.populationId,
      configuration.population?.populationId,
      configuration.populationEntry?.populationId,
      configuration.id
    ])
  );
}

/**
 * Resolve the first non-empty identifier in a list.
 *
 * @param {readonly unknown[]} values - Candidate values.
 * @returns {string|null} Lowercase identifier or null.
 */
function firstNormalisedIdentifier(
  values
) {
  for (const value of values) {
    const identifier =
      normaliseIdentifier(
        value
      );

    if (identifier) {
      return identifier;
    }
  }

  return null;
}

/**
 * Infer a built-in critter type from an internally generated preset or
 * population identifier.
 *
 * @param {string|null} identifier - Candidate preset or population ID.
 * @returns {string|null} Built-in type ID or null.
 */
function inferBuiltInTypeIdFromIdentifier(
  identifier
) {
  if (!identifier) {
    return null;
  }

  for (const typeId of REGION_TERRAIN_SENSITIVE_CRITTER_TYPE_IDS) {
    if (
      identifier ===
        typeId ||
      identifier.startsWith(
        `${typeId}-`
      )
    ) {
      return typeId;
    }
  }

  return null;
}

/**
 * Normalise one identifier candidate.
 *
 * @param {unknown} value - Candidate value.
 * @returns {string|null} Lowercase trimmed identifier or null.
 */
function normaliseIdentifier(
  value
) {
  if (
    typeof value !==
      "string"
  ) {
    return null;
  }

  const trimmedValue =
    value.trim();

  return trimmedValue.length >
    0
    ? trimmedValue.toLowerCase()
    : null;
}

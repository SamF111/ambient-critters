// scripts/simulation/trails/proceduralTrailConfiguration.js
// Purpose: Validate public generation inputs and resolve deterministic seeds and population-aware trail counts.

import {
  MODULE_ID
} from "../../module/moduleConstants.js";

import {
  reportDiagnostic
} from "../../diagnostics/diagnosticReporter.js";

import {
  createCritterSeed,
  createSeededRandom
} from "../../util/seededRandom.js";

import {
  resolvePositiveInteger
} from "./proceduralTrailValues.js";

import {
  DEFAULT_TRAIL_COUNT
} from "./proceduralTrailDefaults.js";

/**
 * Determine whether a value uses the direct wall-aware generation API.
 *
 * @param {unknown} value - Candidate options object.
 * @returns {boolean} True when the direct generation shape is present.
 */
export function isDirectTrailGenerationOptions(
  value
) {
  return Boolean(
    value &&
    typeof value ===
      "object" &&
    !Array.isArray(
      value
    ) &&
    Object.prototype.hasOwnProperty.call(
      value,
      "bounds"
    ) &&
    Object.prototype.hasOwnProperty.call(
      value,
      "count"
    ) &&
    Object.prototype.hasOwnProperty.call(
      value,
      "sampleCount"
    ) &&
    Object.prototype.hasOwnProperty.call(
      value,
      "wallSegments"
    )
  );
}

/**
 * Determine whether a value uses the preset-aware trail-generation API.
 *
 * @param {unknown} value - Candidate options object.
 * @returns {boolean} True when the preset-aware shape is present.
 */
export function isPresetTrailGenerationOptions(
  value
) {
  return Boolean(
    value &&
    typeof value ===
      "object" &&
    !Array.isArray(
      value
    ) &&
    Object.prototype.hasOwnProperty.call(
      value,
      "runtime"
    ) &&
    Object.prototype.hasOwnProperty.call(
      value,
      "preset"
    ) &&
    (
      Object.prototype.hasOwnProperty.call(
        value,
        "sceneRect"
      ) ||
      Object.prototype.hasOwnProperty.call(
        value,
        "bounds"
      )
    ) &&
    Object.prototype.hasOwnProperty.call(
      value,
      "population"
    )
  );
}

/**
 * Create the stable deterministic random source for one trail network.
 *
 * This reproduces the previous renderer-owned seed exactly.
 *
 * @param {object} runtime - Active Ambient Critters runtime.
 * @param {object} preset - Active immutable preset.
 * @returns {Function} Seeded random-number function.
 */
export function createDeterministicTrailRandom(
  runtime,
  preset
) {
  const seed =
    createCritterSeed(
      runtime.sceneId,
      `${preset.id}-trails`,
      0
    );

  return createSeededRandom(
    seed
  );
}

/**
 * Validate the minimal runtime data needed for deterministic trail generation.
 *
 * No Scene document is retained or inspected. Only runtime.sceneId is used as
 * a stable seed component.
 *
 * @param {unknown} runtime - Candidate runtime.
 */
export function validateTrailGenerationRuntime(
  runtime
) {
  if (
    !runtime ||
    typeof runtime !==
      "object"
  ) {
    throw new TypeError(
      `${MODULE_ID} | A valid runtime is required to generate deterministic trails.`
    );
  }

  if (
    runtime.sceneId !==
      null &&
    runtime.sceneId !==
      undefined &&
    (
      typeof runtime.sceneId !==
        "string" ||
      runtime.sceneId.trim().length ===
        0
    )
  ) {
    throw new TypeError(
      `${MODULE_ID} | runtime.sceneId must be a non-empty string or null.`
    );
  }
}

/**
 * Report invalid bounds supplied to procedural trail generation.
 *
 * @param {object} context - Diagnostic context.
 */
export function reportInvalidTrailBounds(
  context
) {
  reportDiagnostic({
    code:
      "simulation.trails.invalid-bounds",
    severity:
      "warn",
    message:
      "Procedural trails could not be generated because the supplied bounds are invalid.",
    context,
    nextAction:
      "Check the scene rectangle or direct trail-generation bounds; Ambient Critters will skip procedural trail creation for this request."
  });
}

/**
 * Validate values consumed by procedural trail generation.
 *
 * The preset may belong to any registered CritterType. This validation checks
 * only the trail configuration used by this module and never assumes an ant
 * type ID.
 *
 * @param {object} preset - Candidate critter preset.
 */
export function validateTrailPreset(
  preset
) {
  if (
    !preset ||
    typeof preset !==
      "object"
  ) {
    throw new TypeError(
      `${MODULE_ID} | A valid critter preset is required to generate procedural trails.`
    );
  }

  if (
    typeof preset.id !==
      "string" ||
    preset.id.trim().length ===
      0
  ) {
    throw new TypeError(
      `${MODULE_ID} | A trail-generating preset requires a non-empty id.`
    );
  }

  if (
    preset.trailCount !==
      undefined &&
    (
      !Number.isInteger(
        Number(
          preset.trailCount
        )
      ) ||
      Number(
        preset.trailCount
      ) <= 0
    )
  ) {
    throw new TypeError(
      `${MODULE_ID} | preset.trailCount must be a positive integer when provided.`
    );
  }

  if (
    preset.trailSampleCount !==
      undefined &&
    (
      !Number.isInteger(
        Number(
          preset.trailSampleCount
        )
      ) ||
      Number(
        preset.trailSampleCount
      ) < 2
    )
  ) {
    throw new TypeError(
      `${MODULE_ID} | preset.trailSampleCount must be an integer of at least 2 when provided.`
    );
  }

  validateOptionalNonNegativeNumber(
    preset.trailMarginPx,
    "preset.trailMarginPx"
  );

  validateOptionalNonNegativeNumber(
    preset.trailCurveVariationPx,
    "preset.trailCurveVariationPx"
  );

  if (
    preset.trailMaximumAttempts !==
      undefined &&
    (
      !Number.isInteger(
        Number(
          preset.trailMaximumAttempts
        )
      ) ||
      Number(
        preset.trailMaximumAttempts
      ) <= 0
    )
  ) {
    throw new TypeError(
      `${MODULE_ID} | preset.trailMaximumAttempts must be a positive integer when provided.`
    );
  }

  validateOptionalNonNegativeNumber(
    preset.trailOffSceneEndpointMarginPx,
    "preset.trailOffSceneEndpointMarginPx"
  );

  validateOptionalBoolean(
    preset.trailOffSceneEndpoints,
    "preset.trailOffSceneEndpoints"
  );

  validateOptionalNonNegativeNumber(
    preset.trailInitialStrength,
    "preset.trailInitialStrength"
  );

  validateOptionalNonNegativeNumber(
    preset.trailDecayPerSecond,
    "preset.trailDecayPerSecond"
  );

  validateOptionalNonNegativeNumber(
    preset.trailMaximumAgeMs,
    "preset.trailMaximumAgeMs"
  );

  const populationPerTrail =
    normaliseOptionalPositiveInteger(
      preset.trailPopulationPerTrail,
      "preset.trailPopulationPerTrail"
    );

  const maximumTrailCount =
    normaliseOptionalPositiveInteger(
      preset.maximumTrailCount,
      "preset.maximumTrailCount"
    );

  const baseTrailCount =
    resolvePositiveInteger(
      preset.trailCount,
      DEFAULT_TRAIL_COUNT
    );

  if (
    maximumTrailCount !==
      null &&
    maximumTrailCount <
      baseTrailCount
  ) {
    throw new RangeError(
      `${MODULE_ID} | preset.maximumTrailCount cannot be lower than the base trail count ${baseTrailCount}.`
    );
  }

  void populationPerTrail;
}

/**
 * Validate an optional non-negative numeric value.
 *
 * @param {unknown} value - Candidate value.
 * @param {string} label - Human-readable field label.
 */
function validateOptionalNonNegativeNumber(
  value,
  label
) {
  if (
    value === undefined ||
    value === null
  ) {
    return;
  }

  const numericValue =
    Number(
      value
    );

  if (
    !Number.isFinite(
      numericValue
    ) ||
    numericValue < 0
  ) {
    throw new TypeError(
      `${MODULE_ID} | ${label} must be a non-negative finite number when provided.`
    );
  }
}

/**
 * Validate an optional boolean value.
 *
 * @param {unknown} value - Candidate value.
 * @param {string} label - Human-readable field label.
 */
function validateOptionalBoolean(
  value,
  label
) {
  if (
    value === undefined ||
    value === null
  ) {
    return;
  }

  if (
    typeof value !==
      "boolean"
  ) {
    throw new TypeError(
      `${MODULE_ID} | ${label} must be true or false when provided.`
    );
  }
}

/**
 * Resolve the trail count from generic preset configuration.
 *
 * trailCount is the base count. When both population and
 * trailPopulationPerTrail are available, later trails are appended as needed.
 * maximumTrailCount may cap the scaled result.
 *
 * There is deliberately no built-in assumption about how many ants or other
 * critters should occupy one trail.
 *
 * @param {object} preset - Valid trail-generating preset.
 * @param {number|null} population - Actual resolved population or null.
 * @returns {number} Positive trail count.
 */
export function resolvePopulationAwareTrailCount(
  preset,
  population
) {
  const baseTrailCount =
    resolvePositiveInteger(
      preset.trailCount,
      DEFAULT_TRAIL_COUNT
    );

  const populationPerTrail =
    normaliseOptionalPositiveInteger(
      preset.trailPopulationPerTrail,
      "preset.trailPopulationPerTrail"
    );

  let trailCount =
    baseTrailCount;

  if (
    population !==
      null &&
    populationPerTrail !==
      null
  ) {
    trailCount =
      Math.max(
        baseTrailCount,
        Math.ceil(
          population /
          populationPerTrail
        )
      );
  }

  const maximumTrailCount =
    normaliseOptionalPositiveInteger(
      preset.maximumTrailCount,
      "preset.maximumTrailCount"
    );

  if (
    maximumTrailCount !==
      null
  ) {
    trailCount =
      Math.min(
        trailCount,
        maximumTrailCount
      );
  }

  return Math.max(
    1,
    trailCount
  );
}

/**
 * Normalise an optional actual population.
 *
 * @param {unknown} value - Candidate population.
 * @returns {number|null} Non-negative integer or null.
 */
export function normaliseOptionalPopulation(
  value
) {
  if (
    value ===
      null ||
    value ===
      undefined
  ) {
    return null;
  }

  const numericValue =
    Number(
      value
    );

  if (
    !Number.isInteger(
      numericValue
    ) ||
    numericValue <
      0
  ) {
    throw new TypeError(
      `${MODULE_ID} | Trail population must be a non-negative integer when provided.`
    );
  }

  return numericValue;
}

/**
 * Normalise one optional positive integer.
 *
 * @param {unknown} value - Candidate value.
 * @param {string} label - Human-readable field label.
 * @returns {number|null} Positive integer or null.
 */
function normaliseOptionalPositiveInteger(
  value,
  label
) {
  if (
    value ===
      null ||
    value ===
      undefined
  ) {
    return null;
  }

  const numericValue =
    Number(
      value
    );

  if (
    !Number.isInteger(
      numericValue
    ) ||
    numericValue <=
      0
  ) {
    throw new TypeError(
      `${MODULE_ID} | ${label} must be a positive integer when provided.`
    );
  }

  return numericValue;
}

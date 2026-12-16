// scripts/critters/base/critterType/critterTypeSharedPopulationState.js

import {
  MODULE_TITLE
} from "../../../module/moduleConstants.js";

import {
  clonePlainValue,
  deepFreeze,
  isPlainObject
} from "./critterTypeValueUtils.js";
/**
 * Create a fresh empty shared-population state.
 *
 * A new object is returned for each call even though its contents are frozen.
 * This keeps diagnostics clear and prevents future callers from relying on
 * object identity for empty shared state.
 *
 * @returns {Readonly<object>} Empty shared-population state.
 */
export function createEmptySharedPopulationState() {
  return deepFreeze({
    trails: [],
    movement: {},
    metadata: {}
  });
}

/**
 * Normalise one CritterType shared-population state return value.
 *
 * Nullish values become an empty shared-state object. Plain objects may provide
 * trails, movement, and metadata fields. Additional fields are cloned and
 * preserved as type-owned shared data so future critters can stage new shared
 * systems without changing the base class on every pass.
 *
 * @param {unknown} value - Candidate shared-population state.
 * @param {string} contextLabel - Human-readable error context.
 * @returns {Readonly<object>} Normalised shared-population state.
 */
export function normaliseSharedPopulationState(
  value,
  contextLabel
) {
  if (
    value ===
      null ||
    value ===
      undefined
  ) {
    return createEmptySharedPopulationState();
  }

  if (!isPlainObject(value)) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel} must be nullish or a plain object.`
    );
  }

  const result =
    clonePlainValue(
      value,
      contextLabel
    );

  const trails =
    result.trails ??
    [];

  result.trails =
    cloneSharedStateArray(
      trails,
      `${contextLabel}.trails`
    );

  if (
    result.movement ===
      undefined ||
    result.movement ===
      null
  ) {
    result.movement = {};
  }

  if (!isPlainObject(result.movement)) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel}.movement must be a plain object when supplied.`
    );
  }

  if (
    result.metadata ===
      undefined ||
    result.metadata ===
      null
  ) {
    result.metadata = {};
  }

  if (!isPlainObject(result.metadata)) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel}.metadata must be a plain object when supplied.`
    );
  }

  return deepFreeze(
    result
  );
}

/**
 * Clone and validate a shared-state array.
 *
 * Array entries may be plain objects, arrays, strings, numbers, booleans, null,
 * or undefined. Functions, classes, Foundry documents, PIXI objects, Maps, Sets,
 * and other non-plain runtime objects are rejected by clonePlainValue().
 *
 * @param {unknown} value - Candidate array.
 * @param {string} contextLabel - Human-readable error context.
 * @returns {unknown[]} Cloned array.
 */
function cloneSharedStateArray(
  value,
  contextLabel
) {
  if (
    value ===
      null ||
    value ===
      undefined
  ) {
    return [];
  }

  if (!Array.isArray(value)) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel} must be an array when supplied.`
    );
  }

  return clonePlainValue(
    value,
    contextLabel
  );
}

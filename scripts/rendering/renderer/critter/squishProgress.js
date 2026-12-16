// scripts/rendering/renderer/critter/squishProgress.js

/**
 * Purpose
 *
 * This renderer helper resolves lifecycle-bound squish progress for mutable
 * critter render state. It exists so creation, finalisation, and respawn
 * rollback can share the same durability-progress validation without importing
 * broader renderer state-finalisation code.
 */

import {
  MODULE_TITLE
} from "../../../module/moduleConstants.js";

import {
  normaliseNonNegativeInteger
} from "../support/rendererNumberUtils.js";

/**
 * Resolve current lifecycle-bound durability progress for one stable slot.
 *
 * Missing records, stale lifecycle records, and immune critters without a
 * record resolve to zero. Invalid current-lifecycle records throw because they
 * indicate corrupt synchronised state.
 *
 * @param {object} options - Durability resolution values.
 * @param {object|null} options.progressRecord - Current local progress record.
 * @param {number} options.lifecycle - Current local lifecycle.
 * @param {object} options.critterType - Registered CritterType.
 * @param {object} options.preset - Active immutable preset.
 * @param {string} options.critterId - Stable critter identifier.
 * @returns {number} Valid current squish progress.
 */
export function resolveCurrentSquishProgress({
  progressRecord,
  lifecycle,
  critterType,
  preset,
  critterId
}) {
  if (
    !progressRecord ||
    Number(
      progressRecord.lifecycle
    ) !==
      lifecycle
  ) {
    return 0;
  }

  return normaliseSquishProgress({
    value:
      progressRecord.progress,

    threshold:
      critterType.getSquishThreshold(
        preset
      ),

    contextLabel:
      `Critter "${critterId}" synchronised squish progress`
  });
}

/**
 * Normalise lifecycle-bound squish progress.
 *
 * Progress may equal the threshold while a fatal confirmation and its death
 * record are being applied, but it may never exceed the preset threshold.
 *
 * @param {object} options - Progress validation values.
 * @param {unknown} options.value - Candidate progress.
 * @param {unknown} options.threshold - Positive preset threshold.
 * @param {string} options.contextLabel - Human-readable error context.
 * @returns {number} Valid non-negative progress.
 */
export function normaliseSquishProgress({
  value,
  threshold,
  contextLabel
}) {
  const progress =
    normaliseNonNegativeInteger(
      value,
      contextLabel
    );

  const validThreshold =
    Number(
      threshold
    );

  if (
    !Number.isInteger(
      validThreshold
    ) ||
    validThreshold <=
      0
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} requires a positive squish threshold.`
    );
  }

  if (
    progress >
    validThreshold
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel} cannot exceed threshold ${validThreshold}.`
    );
  }

  return progress;
}

// scripts/rendering/renderer/population/sharedPopulationStateNormalisation.js

/**
 * Purpose
 *
 * This renderer helper normalises CritterType shared-population state into the
 * generic renderer contract. It exists so shared state resolution can focus on
 * calling the active CritterType and recording cache metadata while this module
 * owns defensive shape repair for trails, movement, and metadata.
 */

import {
  normaliseOptionalIdentifier
} from "../support/rendererNumberUtils.js";

import {
  resolvePresetPopulationId
} from "../support/rendererValidation.js";

/**
 * Normalise shared population state returned by a CritterType.
 *
 * The base class returns a plain object. This helper remains defensive around
 * malformed values, but only structured shared-population objects are
 * interpreted as active shared state.
 *
 * @param {object} options - Normalisation values.
 * @returns {Readonly<object>} Normalised shared population state.
 */
export function normaliseSharedPopulationState({
  value,
  preset,
  critterType
}) {
  if (
    !value ||
    typeof value !==
      "object" ||
    Array.isArray(
      value
    )
  ) {
    return createEmptySharedPopulationState(
      preset,
      critterType
    );
  }

  const metadata =
    normaliseSharedPopulationMetadata({
      metadata:
        value.metadata,
      preset,
      critterType
    });

  return Object.freeze({
    trails:
      Object.freeze(
        normaliseSharedPopulationTrails(
          value.trails
        )
      ),

    movement:
      Object.freeze(
        normaliseOptionalPlainObject(
          value.movement
        )
      ),

    metadata
  });
}

/**
 * Create an empty shared-population state for types without shared movement.
 *
 * @param {object} preset - Active preset.
 * @param {object|null} [critterType=null] - Optional CritterType.
 * @returns {Readonly<object>} Empty shared state.
 */
export function createEmptySharedPopulationState(
  preset,
  critterType = null
) {
  return Object.freeze({
    trails:
      Object.freeze(
        []
      ),

    movement:
      Object.freeze({}),

    metadata:
      Object.freeze({
        typeId:
          critterType?.typeId ??
          preset?.typeId ??
          null,

        presetId:
          preset?.id ??
          null,

        populationId:
          resolvePresetPopulationId(
            preset
          )
      })
  });
}

/**
 * Normalise optional shared-population metadata.
 *
 * @param {object} options - Metadata values.
 * @returns {Readonly<object>} Normalised metadata.
 */
function normaliseSharedPopulationMetadata({
  metadata,
  preset,
  critterType
}) {
  const source =
    normaliseOptionalPlainObject(
      metadata
    );

  return Object.freeze({
    ...source,

    typeId:
      normaliseOptionalIdentifier(
        source.typeId
      ) ??
      critterType.typeId,

    presetId:
      normaliseOptionalIdentifier(
        source.presetId
      ) ??
      preset.id,

    populationId:
      normaliseOptionalIdentifier(
        source.populationId
      ) ??
      resolvePresetPopulationId(
        preset
      )
  });
}

/**
 * Return a shallow plain-object copy or an empty object.
 *
 * @param {unknown} value - Candidate object.
 * @returns {object} Plain object.
 */
function normaliseOptionalPlainObject(
  value
) {
  if (
    !value ||
    typeof value !==
      "object" ||
    Array.isArray(
      value
    )
  ) {
    return {};
  }

  return {
    ...value
  };
}

/**
 * Normalise the shared trail collection carried by shared population state.
 *
 * @param {unknown} trails - Candidate trails.
 * @returns {object[]} Shallow-copied trail collection.
 */
function normaliseSharedPopulationTrails(
  trails
) {
  if (
    !Array.isArray(
      trails
    )
  ) {
    return [];
  }

  return trails.filter(
    (trail) =>
      trail &&
      typeof trail ===
        "object" &&
      !Array.isArray(
        trail
      )
  );
}

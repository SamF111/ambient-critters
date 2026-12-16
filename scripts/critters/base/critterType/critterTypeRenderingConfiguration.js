// scripts/critters/base/critterType/critterTypeRenderingConfiguration.js

import {
  CRITTER_RENDER_DEPTH_BANDS,
  CRITTER_RENDER_LAYER_MODES,
  MODULE_TITLE
} from "../../../module/moduleConstants.js";

import {
  isPlainObject,
  normaliseFiniteNumber,
  normaliseOptionalIdentifierFromValues
} from "./critterTypeValueUtils.js";
/**
 * Normalise an optional render policy block on one type or preset.
 *
 * @param {object} options - Normalisation options.
 * @param {object} options.values - Mutable type configuration or preset.
 * @param {string} options.contextLabel - Error context.
 * @param {string} options.propertyName - Property to normalise.
 * @returns {object} The same values object.
 */
export function normaliseRenderingConfigurationContract({
  values,
  contextLabel,
  propertyName
}) {
  if (!isPlainObject(values)) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel} must be a plain object.`
    );
  }

  const rawRendering =
    values[
      propertyName
    ];

  if (
    rawRendering ===
      null ||
    rawRendering ===
      undefined
  ) {
    return values;
  }

  if (!isPlainObject(rawRendering)) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel}.${propertyName} must be a plain object.`
    );
  }

  const rendering = {};

  if (
    Object.prototype.hasOwnProperty.call(
      rawRendering,
      "layerMode"
    )
  ) {
    rendering.layerMode =
      normaliseOptionalIdentifierFromValues({
        value:
          rawRendering.layerMode,
        supportedValues:
          Object.values(
            CRITTER_RENDER_LAYER_MODES
          ),
        contextLabel:
          `${contextLabel}.${propertyName}.layerMode`
      });
  }

  if (
    Object.prototype.hasOwnProperty.call(
      rawRendering,
      "depthBand"
    )
  ) {
    rendering.depthBand =
      normaliseOptionalIdentifierFromValues({
        value:
          rawRendering.depthBand,
        supportedValues:
          Object.values(
            CRITTER_RENDER_DEPTH_BANDS
          ),
        contextLabel:
          `${contextLabel}.${propertyName}.depthBand`
      });
  }

  if (
    Object.prototype.hasOwnProperty.call(
      rawRendering,
      "zIndex"
    )
  ) {
    rendering.zIndex =
      normaliseFiniteNumber(
        rawRendering.zIndex,
        `${contextLabel}.${propertyName}.zIndex`
      );
  }

  if (
    Object.prototype.hasOwnProperty.call(
      rawRendering,
      "depthOffset"
    )
  ) {
    rendering.depthOffset =
      normaliseFiniteNumber(
        rawRendering.depthOffset,
        `${contextLabel}.${propertyName}.depthOffset`
      );
  }

  values[
    propertyName
  ] =
    rendering;

  return values;
}

/**
 * Validate an optional render policy block.
 *
 * @param {object} options - Validation options.
 * @returns {true} True when valid.
 */
export function validateRenderingConfigurationContract({
  values,
  contextLabel,
  propertyName,
  allowMissing = true
}) {
  const rendering =
    values?.[
      propertyName
    ];

  if (
    rendering ===
      null ||
    rendering ===
      undefined
  ) {
    if (allowMissing) {
      return true;
    }

    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel}.${propertyName} must be a plain object.`
    );
  }

  if (!isPlainObject(rendering)) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel}.${propertyName} must be a plain object.`
    );
  }

  if (
    rendering.layerMode !==
      undefined &&
    rendering.layerMode !==
      null &&
    !Object.values(
      CRITTER_RENDER_LAYER_MODES
    ).includes(
      rendering.layerMode
    )
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel}.${propertyName}.layerMode is not supported.`
    );
  }

  if (
    rendering.depthBand !==
      undefined &&
    rendering.depthBand !==
      null &&
    !Object.values(
      CRITTER_RENDER_DEPTH_BANDS
    ).includes(
      rendering.depthBand
    )
  ) {
    throw new Error(
      `${MODULE_TITLE} | ${contextLabel}.${propertyName}.depthBand is not supported.`
    );
  }

  if (
    rendering.zIndex !==
      undefined &&
    (
      typeof rendering.zIndex !==
        "number" ||
      !Number.isFinite(
        rendering.zIndex
      )
    )
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel}.${propertyName}.zIndex must be a finite number.`
    );
  }

  if (
    rendering.depthOffset !==
      undefined &&
    (
      typeof rendering.depthOffset !==
        "number" ||
      !Number.isFinite(
        rendering.depthOffset
      )
    )
  ) {
    throw new TypeError(
      `${MODULE_TITLE} | ${contextLabel}.${propertyName}.depthOffset must be a finite number.`
    );
  }

  return true;
}

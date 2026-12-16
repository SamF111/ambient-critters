// scripts/rendering/renderer/critter/scaleComposition.js

/**
 * Purpose
 *
 * This renderer helper composes type-authored species scale with Scene scale
 * and Foundry grid-size scale. Runtime scale resolution and respawn rollback
 * snapshots live in smaller helpers so this module can focus on composing the
 * final rendered scale written to mutable critter state.
 */

import {
  MODULE_TITLE
} from "../../../module/moduleConstants.js";

import {
  normaliseGridSizeScale,
  normalisePositiveScale,
  normaliseSceneScale,
  REFERENCE_GRID_SIZE_PX
} from "./scaleValues.js";

/**
 * Apply Scene and grid-size multipliers to one type-created critter scale.
 *
 * CritterType.createState() and CritterType.resetForRespawn() provide the
 * unscaled species value through critter.scale. The renderer preserves that
 * value separately before composing the final rendered scale:
 *
 *     critter.scale = critter.speciesScale * critter.sceneScale * critter.gridSizeScaleMultiplier
 *
 * The grid-size multiplier keeps sprite size visually consistent across maps
 * with different Foundry grid pixel sizes. A Scene with a 273 px grid therefore
 * renders critters larger than a Scene with a 100 px grid, matching the same
 * relative size in grid squares.
 *
 * Keeping the inputs separate prevents repeated population or respawn
 * finalisation from multiplying an already scaled value.
 *
 * @param {object} options - Scale composition values.
 * @param {object} options.critter - Mutable critter runtime state.
 * @param {number} options.sceneScale - Normalised Ambient Critters Scene multiplier.
 * @param {number} options.gridSizeScale - Normalised Foundry grid-size multiplier.
 * @param {string} options.contextLabel - Error context.
 */
export function applySceneScaleToCritterState({
  critter,
  sceneScale,
  gridSizeScale,
  contextLabel
}) {
  const speciesScale =
    normalisePositiveScale(
      critter.scale,
      `${contextLabel} species scale`
    );

  const validSceneScale =
    normaliseSceneScale(
      sceneScale
    );

  const validGridSizeScale =
    normaliseGridSizeScale(
      gridSizeScale
    );

  const renderedScale =
    speciesScale *
    validSceneScale *
    validGridSizeScale;

  if (
    !Number.isFinite(
      renderedScale
    ) ||
    renderedScale <=
      0
  ) {
    throw new RangeError(
      `${MODULE_TITLE} | ${contextLabel} rendered scale must be a positive finite number.`
    );
  }

  critter.speciesScale =
    speciesScale;

  critter.sceneScale =
    validSceneScale;

  critter.gridSizeScaleMultiplier =
    validGridSizeScale;

  critter.referenceGridSizePx =
    REFERENCE_GRID_SIZE_PX;

  critter.scale =
    renderedScale;
}

/**
 * Restore the unscaled species value before CritterType resets one slot.
 *
 * Existing critter.scale contains the composed rendered value. Reset logic
 * must start from the species value so a type that retains or adjusts the
 * current scale cannot accidentally compound the Scene multiplier.
 *
 * Legacy in-memory states without speciesScale fall back to dividing the
 * rendered scale by their recorded Scene multiplier.
 *
 * @param {object} critter - Mutable critter runtime state.
 */
export function prepareCritterScaleForTypeReset(
  critter
) {
  const existingSpeciesScale =
    Number(
      critter.speciesScale
    );

  if (
    Number.isFinite(
      existingSpeciesScale
    ) &&
    existingSpeciesScale >
      0
  ) {
    critter.scale =
      existingSpeciesScale;

    return;
  }

  const renderedScale =
    Number(
      critter.scale
    );

  const existingSceneScale =
    Number(
      critter.sceneScale
    );

  const existingGridSizeScale =
    normaliseGridSizeScale(
      critter.gridSizeScaleMultiplier ??
      critter.gridSizeScale ??
      1
    );

  if (
    Number.isFinite(
      renderedScale
    ) &&
    renderedScale >
      0 &&
    Number.isFinite(
      existingSceneScale
    ) &&
    existingSceneScale >
      0 &&
    Number.isFinite(
      existingGridSizeScale
    ) &&
    existingGridSizeScale >
      0
  ) {
    critter.scale =
      renderedScale /
      (
        existingSceneScale *
        existingGridSizeScale
      );
  }
}
